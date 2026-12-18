import type {
  ContentFormat,
  DiscoveryMode,
  MoodId,
  MoreLikeAnchor,
  MovieRecord,
  RecommendationRequest,
  RecommendedMovie,
  ReleasePeriod,
  RuntimePreference,
  ScoreTrace,
} from "../types/movie.ts";
import { extractMovieFeatureKeys } from "./feedbackSignals.ts";
export { extractMovieFeatureKeys } from "./feedbackSignals.ts";
import {
  COOLDOWN_CONFIG,
  DEFAULT_INTENT_WEIGHTS,
  ENGINE_FEATURE_FLAGS,
  MMR_CONFIG,
  NOVELTY_CONFIG,
  QUALITY_FLOORS,
  TASTE_CONFIG,
  type IntentWeights,
} from "./engineConfig.ts";
import { composeMovieExplanation } from "./explanations.ts";
import { isSameFranchise, pairwiseSimilarity } from "./similarity.ts";
import { isExplicitOrAdultMovie } from "./vibeMeter.ts";
import {
  GENRE_NAME_TO_ID,
  getMoodById,
  getOccasionById,
} from "./taxonomy.ts";

export interface EngineResult {
  recommendations: RecommendedMovie[];
  relaxationNotice: string | null;
  totalCandidates: number;
  rankingMs: number;
}

function matchesRuntime(
  movie: MovieRecord,
  pref: RuntimePreference,
  serverAppliedRuntime?: boolean
): boolean {
  if (pref === "any") return true;
  // Bug fix: TMDB /discover/movie does not return `runtime` in list results, even
  // when `with_runtime.lte/gte` was already enforced server-side. Trust server-filtered
  // TMDB candidates when `runtime === null` instead of falsely discarding them!
  if (movie.runtime === null) {
    return Boolean(serverAppliedRuntime && movie.source === "tmdb");
  }
  if (pref === "short") return movie.runtime <= 95;
  if (pref === "standard") return movie.runtime > 95 && movie.runtime <= 130;
  if (pref === "epic") return movie.runtime > 130;
  return true;
}

function matchesReleasePeriod(year: number, period: ReleasePeriod): boolean {
  if (period === "any") return true;
  if (period === "recent") return year >= 2020;
  if (period === "2010s") return year >= 2010 && year <= 2019;
  if (period === "2000s") return year >= 2000 && year <= 2009;
  if (period === "classic") return year < 2000;
  return true;
}

function matchesGenre(movie: MovieRecord, genreFilter: string): boolean {
  if (!genreFilter) return true;
  const targetId = GENRE_NAME_TO_ID[genreFilter.toLowerCase()];
  if (targetId && movie.genreIds.includes(targetId)) return true;
  return movie.genres.some((g) => g.toLowerCase() === genreFilter.toLowerCase());
}

function matchesFormat(movie: MovieRecord, format: ContentFormat | undefined): boolean {
  if (!format || format === "all") return true;
  const isAnimation = movie.genreIds.includes(16);
  if (format === "movies") return !isAnimation;
  if (format === "animation") return isAnimation;
  return true;
}

/**
 * Automatic "Same-Vibe Guard" for "More Like This":
 * Prevents opposite-tone genres (e.g. Horror, Action, War, Animation, Documentary)
 * from leaking into recommendations for a movie like (500) Days of Summer.
 */
function matchesAnchorVibe(movie: MovieRecord, anchor: MoreLikeAnchor): boolean {
  const anchorSet = new Set(anchor.genreIds);

  // Block jarring opposite genres unless the anchor movie itself belongs to them
  const guardedGenres = [
    27, // Horror
    28, // Action
    10752, // War
    16, // Animation
    99, // Documentary
  ];
  for (const gid of guardedGenres) {
    if (!anchorSet.has(gid) && movie.genreIds.includes(gid)) {
      return false;
    }
  }

  // Require at least 1 shared genre when the anchor has known genres
  if (anchor.genreIds.length > 0 && movie.genreIds.length > 0) {
    const hasSharedGenre = movie.genreIds.some((id) => anchorSet.has(id));
    if (!hasSharedGenre) return false;
  }

  return true;
}

function deterministicTieBreak(movieId: number, seed: number): number {
  if (seed <= 0) return 0;
  let x = (movieId ^ (seed * 2654435761)) >>> 0;
  x = ((x >>> 16) ^ x) * 0x45d9f3b;
  x = ((x >>> 16) ^ x) * 0x45d9f3b;
  x = (x >>> 16) ^ x;
  return ((x >>> 0) / 0xffffffff) * 0.02;
}

/**
 * Bayesian smoothed quality score in [0, 1].
 * Prevents small-sample vote flukes and raw vote counts from distorting quality.
 */
export function computeQualityScore(movie: MovieRecord): number {
  if (movie.rating === null) {
    // Offline curated catalog entries are pre-vetted quality titles.
    return 0.78;
  }
  const C = 6.7;
  const m = 150;
  const v = movie.voteCount ?? 0;
  const R = movie.rating;
  const bayesian = (v / (v + m)) * R + (m / (v + m)) * C;
  return Math.max(0, Math.min(1, (bayesian - 5.0) / 4.0));
}

function scoreMood(movie: MovieRecord, request: RecommendationRequest): number {
  if (request.moreLikeMovie) {
    const anchor: MoreLikeAnchor = request.moreLikeMovie;
    const shared = anchor.genreIds.filter((id) =>
      movie.genreIds.includes(id)
    ).length;
    const total = Math.max(1, anchor.genreIds.length);
    const sameLang = movie.language === anchor.language ? 0.12 : 0;
    const closeEra = Math.abs(movie.releaseYear - anchor.releaseYear) <= 10 ? 0.1 : 0;
    return Math.min(1, 0.25 + (shared / total) * 0.65 + sameLang + closeEra);
  }

  const moodOpt = getMoodById(request.mood);

  if (movie.moods && movie.moods.length > 0) {
    if (movie.moods[0] === request.mood) return 1.0;
    if (movie.moods.includes(request.mood)) return 0.84;
    return 0.25;
  }

  const primaryMatches = moodOpt.tmdbGenreIds.filter((id) =>
    movie.genreIds.includes(id)
  ).length;
  const secondaryMatches = moodOpt.secondaryGenreIds.filter((id) =>
    movie.genreIds.includes(id)
  ).length;
  const avoidMatches = (moodOpt.avoidGenreIds ?? []).filter((id) =>
    movie.genreIds.includes(id)
  ).length;

  let score = Math.min(1, primaryMatches * 0.62 + secondaryMatches * 0.24);
  if (movie.retrievalSource === "keywords") {
    score = Math.min(1, score + 0.15);
  }
  if (avoidMatches > 0) {
    score = Math.max(0, score - 0.45 * avoidMatches);
  }
  return score;
}

function scoreOccasion(movie: MovieRecord, request: RecommendationRequest): number {
  const occasion = getOccasionById(request.occasion);

  if (movie.occasions && movie.occasions.length > 0) {
    if (movie.occasions.includes(request.occasion)) return 1.0;
    return request.occasion === "family" ? 0.25 : 0.48;
  }

  const preferredHits = occasion.preferredGenreIds.filter((id) =>
    movie.genreIds.includes(id)
  ).length;
  const avoidHits = (occasion.avoidGenreIds ?? []).filter((id) =>
    movie.genreIds.includes(id)
  ).length;

  let score = Math.min(1, 0.45 + preferredHits * 0.25);

  // Softly penalise Horror during Family Movie Night unless user explicitly chose Horror
  if (avoidHits > 0 && !(request.occasion === "family" && request.mood === "horror")) {
    score = Math.max(0.1, score - 0.3 * avoidHits);
  }

  return score;
}

function scoreDiscovery(movie: MovieRecord, mode: DiscoveryMode): number {
  const quality = computeQualityScore(movie);

  if (movie.source === "curated" && movie.discoveryTier) {
    if (mode === "popular") {
      return movie.discoveryTier === "popular"
        ? 1.0
        : movie.discoveryTier === "balanced"
        ? 0.65
        : 0.3;
    }
    if (mode === "hidden-gems") {
      return movie.discoveryTier === "hidden-gems"
        ? 1.0
        : movie.discoveryTier === "balanced"
        ? 0.6
        : 0.2;
    }
    return movie.discoveryTier === "balanced"
      ? 0.95
      : movie.discoveryTier === "popular"
      ? 0.8
      : 0.78;
  }

  const pop = movie.popularity ?? 20;
  const votes = movie.voteCount ?? 200;

  if (mode === "popular") {
    const popNorm = Math.min(1, Math.log10(Math.max(1, pop)) / 2.5);
    const recognitionNorm = Math.min(1, Math.log10(Math.max(1, votes)) / 4.2);
    return quality * 0.5 + popNorm * 0.3 + recognitionNorm * 0.2;
  }

  if (mode === "hidden-gems") {
    if (movie.rating !== null && movie.rating < 6.6) return 0.1;
    const obscurityBonus =
      votes <= 1500 ? 1.0 : votes <= 4000 ? 0.65 : votes <= 9000 ? 0.35 : 0.12;
    return quality * 0.55 + obscurityBonus * 0.45;
  }

  const balancePop = pop >= 10 && pop <= 140 ? 0.9 : 0.68;
  return quality * 0.65 + balancePop * 0.35;
}

function scoreSoftFilters(
  movie: MovieRecord,
  request: RecommendationRequest
): number {
  let score = 0.75;

  if (request.releasePeriod !== "any") {
    score = matchesReleasePeriod(movie.releaseYear, request.releasePeriod)
      ? 1.0
      : 0.25;
  } else {
    score = movie.releaseYear >= 2015 ? 0.86 : movie.releaseYear >= 2000 ? 0.78 : 0.72;
  }

  if (request.genre) {
    score = score * 0.5 + (matchesGenre(movie, request.genre) ? 0.5 : 0.1);
  }

  return Math.min(1, Math.max(0, score));
}

/**
 * Layer 2 (Supportive Long-Term Taste Profile):
 * Evaluates time-decayed taste vector via bounded `0.5 + 0.5 * tanh(sum / scale)`.
 * Strictly gated by current session intent so historical taste never overrides tonight's mood.
 */
function scoreLongTermTaste(
  movie: MovieRecord,
  tasteMap: Map<string, number>,
  legacyInterests: RecommendationRequest["personalInterests"],
  mood?: MoodId
): { score: number; hasProfile: boolean; topFeature: string | null } {
  if (tasteMap.size > 0) {
    const movieKeys = extractMovieFeatureKeys(movie, mood);
    let sum = 0;
    let bestKey: string | null = null;
    let bestContrib = 0;

    for (const k of movieKeys) {
      const w = tasteMap.get(k);
      if (w !== undefined) {
        sum += w;
        if (w > bestContrib) {
          bestContrib = w;
          bestKey = k;
        }
      }
    }

    const normalized = 0.5 + 0.5 * Math.tanh(sum / TASTE_CONFIG.tanhScale);
    return {
      score: normalized,
      hasProfile: true,
      topFeature: bestContrib > 0.25 ? bestKey : null,
    };
  }

  // Backward compatibility with legacy v1 personalInterests
  if (
    legacyInterests &&
    (legacyInterests.likedGenreIds.length > 0 || legacyInterests.likedMoods.length > 0)
  ) {
    const genreHit = legacyInterests.likedGenreIds.find((id) =>
      movie.genreIds.includes(id)
    );
    const hits = legacyInterests.likedGenreIds.filter((id) =>
      movie.genreIds.includes(id)
    ).length;
    const moodHits = movie.moods
      ? legacyInterests.likedMoods.filter((m) => movie.moods?.includes(m)).length
      : 0;
    return {
      score: Math.min(1, 0.45 + hits * 0.18 + moodHits * 0.2),
      hasProfile: true,
      topFeature: genreHit ? `genre:${genreHit}` : null,
    };
  }

  return { score: 0.5, hasProfile: false, topFeature: null };
}

function computeSessionDriftPenalty(
  movie: MovieRecord,
  sessionNegSet: Set<string>,
  mood?: MoodId
): number {
  if (sessionNegSet.size === 0) return 0;
  const movieKeys = extractMovieFeatureKeys(movie, mood);
  let hits = 0;
  for (const k of movieKeys) {
    if (sessionNegSet.has(k)) hits++;
  }
  return Math.min(TASTE_CONFIG.maxSessionDriftPenalty, hits * 0.06);
}

/**
 * Catalogue novelty self-information (Vargas & Castells, 2011) normalized to [0, 1].
 */
function computeCatalogueNovelty(movie: MovieRecord): number {
  if (movie.voteCount === null) {
    return movie.discoveryTier === "hidden-gems" ? 0.85 : 0.35;
  }
  const vMax = 25000;
  const p = Math.max(1e-4, Math.min(1, movie.voteCount / vMax));
  const selfInfo = -Math.log2(p); // 0..13.28
  return Math.max(0, Math.min(1, selfInfo / 13.3));
}

interface ScoredCandidate {
  movie: MovieRecord;
  trace: ScoreTrace;
}

export function rankRecommendations(
  pool: MovieRecord[],
  request: RecommendationRequest,
  weights: IntentWeights = DEFAULT_INTENT_WEIGHTS
): EngineResult {
  const startedAt = performance.now();

  // 1. Deduplicate incoming candidate pool
  const uniqueMap = new Map<number, MovieRecord>();
  for (const movie of pool) {
    if (!uniqueMap.has(movie.id)) {
      uniqueMap.set(movie.id, movie);
    }
  }
  const uniquePool = Array.from(uniqueMap.values());

  // 2. Hard permanent exclusions (watched, rejected, More Like This anchor)
  const hardExclude = new Set<number>(request.excludeIds ?? []);
  if (request.moreLikeMovie) {
    hardExclude.add(request.moreLikeMovie.id);
  }

  const eligibleBase = uniquePool.filter((m) => !hardExclude.has(m.id));
  if (eligibleBase.length === 0) {
    return {
      recommendations: [],
      relaxationNotice: null,
      totalCandidates: 0,
      rankingMs: Math.round((performance.now() - startedAt) * 100) / 100,
    };
  }

  // Build Layer 3 exposure maps
  const exposureMap = new Map<
    number,
    { softHardCooldown: boolean; passivePenalty: number }
  >();
  for (const ep of request.exposurePenalties ?? []) {
    exposureMap.set(ep.movieId, {
      softHardCooldown: ep.softHardCooldown,
      passivePenalty: Math.min(
        COOLDOWN_CONFIG.passivePenaltyCap,
        Math.max(0, ep.passivePenalty)
      ),
    });
  }

  const shownSet = new Set<number>(request.previouslyShownIds ?? []);

  // 3. Apply hard optional filters, relaxing gradually ONLY if < 3 candidates remain
  interface FilterConfig {
    useAnchorVibe: boolean;
    useFormat: boolean;
    useGenre: boolean;
    useLanguage: boolean;
    useRuntime: boolean;
    useRelease: boolean;
    excludeShown: boolean;
    relaxedLabels: string[];
  }

  const serverFilters = request.serverAppliedFilters;
  const requestedFormat = request.moreLikeMovie ? undefined : request.format;

  const isFamilyNight = request.occasion === "family";
  const allowFamilyHorror = isFamilyNight && request.mood === "horror";

  const applyFilters = (cfg: FilterConfig): MovieRecord[] =>
    eligibleBase.filter((m) => {
      if (isFamilyNight && isExplicitOrAdultMovie(m)) return false;
      if (
        isFamilyNight &&
        !allowFamilyHorror &&
        (m.genreIds.includes(27) || m.genres.some((g) => g.toLowerCase() === "horror"))
      ) {
        return false;
      }
      if (cfg.excludeShown && shownSet.has(m.id)) return false;
      if (
        cfg.useAnchorVibe &&
        request.moreLikeMovie &&
        !matchesAnchorVibe(m, request.moreLikeMovie)
      ) {
        return false;
      }
      if (cfg.useFormat && !matchesFormat(m, requestedFormat)) return false;
      if (cfg.useGenre && request.genre && !matchesGenre(m, request.genre)) return false;
      if (cfg.useLanguage && request.language && m.language !== request.language) return false;
      if (
        cfg.useRuntime &&
        !matchesRuntime(m, request.runtime, serverFilters?.runtime)
      ) {
        return false;
      }
      if (
        cfg.useRelease &&
        !matchesReleasePeriod(m.releaseYear, request.releasePeriod)
      ) {
        return false;
      }
      return true;
    });

  const config: FilterConfig = {
    useAnchorVibe: Boolean(request.moreLikeMovie),
    useFormat: Boolean(requestedFormat && requestedFormat !== "all"),
    useGenre: Boolean(request.genre),
    useLanguage: Boolean(request.language),
    useRuntime: request.runtime !== "any",
    useRelease: request.releasePeriod !== "any",
    excludeShown: shownSet.size > 0,
    relaxedLabels: [],
  };

  let candidates = applyFilters(config);

  const relaxationSteps: Array<{
    active: () => boolean;
    relax: () => void;
    label: string;
  }> = [
    {
      active: () => config.useRelease,
      relax: () => {
        config.useRelease = false;
      },
      label: "release period",
    },
    {
      active: () => config.useRuntime,
      relax: () => {
        config.useRuntime = false;
      },
      label: "runtime",
    },
    {
      active: () => config.useLanguage,
      relax: () => {
        config.useLanguage = false;
      },
      label: "language",
    },
    {
      active: () => config.useGenre,
      relax: () => {
        config.useGenre = false;
      },
      label: "genre",
    },
    {
      active: () => config.excludeShown,
      relax: () => {
        config.excludeShown = false;
      },
      label: "previously shown picks",
    },
    {
      active: () => config.useFormat,
      relax: () => {
        config.useFormat = false;
      },
      label: "movie type",
    },
    {
      active: () => config.useAnchorVibe,
      relax: () => {
        config.useAnchorVibe = false;
      },
      label: "strict tone match",
    },
  ];

  for (const step of relaxationSteps) {
    if (candidates.length >= 3) break;
    if (!step.active()) continue;
    step.relax();
    config.relaxedLabels.push(step.label);
    candidates = applyFilters(config);
  }

  // Apply soft 48h passive cooldown ONLY when enough fresh candidates (>= 8) exist
  const nonCooldown = candidates.filter(
    (m) => !exposureMap.get(m.id)?.softHardCooldown
  );
  if (nonCooldown.length >= COOLDOWN_CONFIG.minPoolForSoftHardCooldown) {
    candidates = nonCooldown;
  }

  // 4. Score candidates across Layer 1 (Intent), Layer 2 (Supportive Taste), Layer 3 (Bounded Cooldown)
  const tasteMap = new Map<string, number>();
  if (ENGINE_FEATURE_FLAGS.ENABLE_TASTE_PROFILING) {
    for (const tf of request.tasteVector ?? []) {
      tasteMap.set(tf.key, tf.weight);
    }
  }
  const sessionNegSet = new Set<string>(request.sessionNegativeFeatures ?? []);
  const seed = request.seed ?? 0;

  const scored: ScoredCandidate[] = candidates.map((movie) => {
    const moodScore = scoreMood(movie, request);
    const qualityScore = computeQualityScore(movie);
    const occasionScore = scoreOccasion(movie, request);
    const discoveryScore = scoreDiscovery(movie, request.discoveryMode);
    const softFilterScore = scoreSoftFilters(movie, request);

    // Layer 1: Current Session Intent (Primary driver)
    const intentScore =
      moodScore * weights.mood +
      qualityScore * weights.quality +
      occasionScore * weights.occasion +
      discoveryScore * weights.discovery +
      softFilterScore * weights.softFilters;

    // Layer 2: Supportive Long-Term Taste (capped <= 0.15 AND gated by mood relevance)
    const tasteEval = ENGINE_FEATURE_FLAGS.ENABLE_TASTE_PROFILING
      ? scoreLongTermTaste(movie, tasteMap, request.personalInterests, request.mood)
      : { score: 0.5, hasProfile: false, topFeature: null };

    const tasteWeightApplied =
      tasteEval.hasProfile && moodScore >= TASTE_CONFIG.minMoodRelevanceGate
        ? TASTE_CONFIG.maxWeight
        : 0;

    const sessionDriftPenalty = computeSessionDriftPenalty(
      movie,
      sessionNegSet,
      request.mood
    );

    const relevanceScore = Math.max(
      0,
      Math.min(
        1,
        (1 - tasteWeightApplied) * intentScore +
          tasteWeightApplied * tasteEval.score -
          sessionDriftPenalty
      )
    );

    // Layer 3: Bounded half-life passive exposure penalty (strictly <= 0.40)
    const passivePenalty = exposureMap.get(movie.id)?.passivePenalty ?? 0;

    // Quality- and relevance-gated novelty bonus (strictly 0 if quality or mood is weak!)
    const noveltyGate =
      qualityScore >= NOVELTY_CONFIG.minQualityGate &&
      moodScore >= NOVELTY_CONFIG.minMoodGate;
    const rawNoveltyWeight =
      request.discoveryMode === "hidden-gems"
        ? NOVELTY_CONFIG.hiddenGemsBonus
        : request.discoveryMode === "balanced"
        ? NOVELTY_CONFIG.balancedBonus
        : NOVELTY_CONFIG.popularBonus;
    const clampedBias =
      typeof request.noveltyBias === "number" && Number.isFinite(request.noveltyBias)
        ? Math.max(-0.06, Math.min(0.06, request.noveltyBias))
        : 0;
    const effectiveNoveltyWeight = Math.max(
      0,
      Math.min(0.14, rawNoveltyWeight + clampedBias)
    );
    const noveltyBonus = noveltyGate
      ? effectiveNoveltyWeight * computeCatalogueNovelty(movie)
      : 0;

    const finalScore = Math.max(
      0,
      Math.min(
        1,
        relevanceScore * (1 - passivePenalty) +
          noveltyBonus +
          deterministicTieBreak(movie.id, seed)
      )
    );

    const trace: ScoreTrace = {
      mood: round3(moodScore),
      quality: round3(qualityScore),
      occasion: round3(occasionScore),
      discovery: round3(discoveryScore),
      softFilters: round3(softFilterScore),
      intentScore: round3(intentScore),
      personalTaste: round3(tasteEval.score),
      tasteWeightApplied,
      sessionDriftPenalty: round3(sessionDriftPenalty),
      relevanceScore: round3(relevanceScore),
      passivePenalty: round3(passivePenalty),
      noveltyBonus: round3(noveltyBonus),
      finalScore: round3(finalScore),
      topTasteFeature: tasteEval.topFeature,
      retrievalSource:
        movie.retrievalSource ??
        (movie.source === "curated" ? "curated" : "discover"),
    };

    return { movie, trace };
  });

  // Enforce relevance & quality floor when pool allows (>= 6 candidates)
  const minQuality =
    request.discoveryMode === "hidden-gems"
      ? QUALITY_FLOORS.minQualityHiddenGems
      : QUALITY_FLOORS.minQualityGeneral;
  const highQualityPool = scored.filter(
    (s) =>
      s.trace.quality >= minQuality &&
      s.trace.mood >= QUALITY_FLOORS.minMoodRelevance
  );
  const rankingPool =
    highQualityPool.length >= MMR_CONFIG.minPoolForStrictGuards
      ? highQualityPool
      : scored;

  rankingPool.sort(
    (a, b) => b.trace.finalScore - a.trace.finalScore || a.movie.id - b.movie.id
  );

  // 5. Role-Assigned Quality-Gated MMR Slate Selection (Anchor + Contrast + Discovery)
  const selected: Array<{
    entry: ScoredCandidate;
    slotRole: "anchor" | "contrast" | "discovery";
  }> = [];

  if (!ENGINE_FEATURE_FLAGS.ENABLE_MMR_SLATE || rankingPool.length <= 1) {
    rankingPool.slice(0, 3).forEach((entry, idx) => {
      selected.push({
        entry,
        slotRole: idx === 0 ? "anchor" : idx === 1 ? "contrast" : "discovery",
      });
    });
  } else {
    const tokenCache = new Map<number, Set<string>>();
    const slot1 = rankingPool[0];
    selected.push({ entry: slot1, slotRole: "anchor" });

    const pickWithMMR = (
      lambda: number,
      minRelAbs: number,
      minRelRatio: number,
      minQual: number
    ): ScoredCandidate | null => {
      const selectedMovies = selected.map((s) => s.entry.movie);
      const selectedIds = new Set(selectedMovies.map((m) => m.id));
      const relFloor = Math.max(minRelAbs, slot1.trace.relevanceScore * minRelRatio);
      const enforceStrict = rankingPool.length >= MMR_CONFIG.minPoolForStrictGuards;

      const trySelect = (strictFloors: boolean, blockFranchise: boolean) => {
        let best: ScoredCandidate | null = null;
        let bestObj = -Infinity;

        for (const cand of rankingPool) {
          if (selectedIds.has(cand.movie.id)) continue;
          if (strictFloors) {
            if (cand.trace.relevanceScore < relFloor) continue;
            if (cand.trace.quality < minQual) continue;
          }

          const hasFranchiseCollision = selectedMovies.some((m) =>
            isSameFranchise(cand.movie, m)
          );
          if (blockFranchise && hasFranchiseCollision) continue;

          const maxSim = Math.max(
            ...selectedMovies.map((m) =>
              pairwiseSimilarity(cand.movie, m, tokenCache)
            )
          );
          const obj = lambda * cand.trace.finalScore - (1 - lambda) * maxSim;
          if (obj > bestObj) {
            bestObj = obj;
            best = cand;
          }
        }
        return best;
      };

      return (
        (enforceStrict ? trySelect(true, true) : null) ??
        trySelect(false, true) ??
        trySelect(false, false)
      );
    };

    const slot2 = pickWithMMR(
      MMR_CONFIG.slot2Lambda,
      QUALITY_FLOORS.slot2MinRelevanceAbs,
      QUALITY_FLOORS.slot2MinRelevanceRatio,
      request.discoveryMode === "hidden-gems"
        ? QUALITY_FLOORS.minQualityHiddenGems
        : QUALITY_FLOORS.slot2MinQuality
    );
    if (slot2) selected.push({ entry: slot2, slotRole: "contrast" });

    const slot3 = pickWithMMR(
      MMR_CONFIG.slot3Lambda,
      QUALITY_FLOORS.slot3MinRelevanceAbs,
      QUALITY_FLOORS.slot3MinRelevanceRatio,
      request.discoveryMode === "hidden-gems"
        ? QUALITY_FLOORS.minQualityHiddenGems
        : QUALITY_FLOORS.slot3MinQuality
    );
    if (slot3) selected.push({ entry: slot3, slotRole: "discovery" });
  }

  // 6. Attach unique evidence-based explanations
  const usedPatterns = new Set<string>();
  const anchorMovie = selected[0]?.entry.movie ?? null;

  const recommendations: RecommendedMovie[] = selected.map(
    ({ entry, slotRole }, idx) => {
      const role: "primary" | "alternative" = idx === 0 ? "primary" : "alternative";
      const matchReason = composeMovieExplanation(
        entry.movie,
        entry.trace,
        request,
        slotRole,
        idx === 0 ? null : anchorMovie,
        usedPatterns
      );

      return {
        ...entry.movie,
        role,
        slotRole,
        matchScore: Math.round(entry.trace.finalScore * 100),
        matchReason,
        scoreTrace: entry.trace,
      };
    }
  );

  let relaxationNotice: string | null = null;
  if (config.relaxedLabels.length > 0 && recommendations.length > 0) {
    relaxationNotice = `Showing broader matches: relaxed ${config.relaxedLabels.join(
      ", "
    )} to find 3 strong picks.`;
  }

  return {
    recommendations,
    relaxationNotice,
    totalCandidates: candidates.length,
    rankingMs: Math.round((performance.now() - startedAt) * 100) / 100,
  };
}

/**
 * Re-composes explanations after Top-3 TMDB detail enrichment so newly fetched
 * `runtime` and verified `certification` appear accurately in the match reason.
 */
export function refreshExplanationsAfterEnrichment(
  recommendations: RecommendedMovie[],
  request: RecommendationRequest
): RecommendedMovie[] {
  if (!ENGINE_FEATURE_FLAGS.ENABLE_EVIDENCE_EXPLANATIONS) return recommendations;
  const usedPatterns = new Set<string>();
  const anchorMovie = recommendations[0] ?? null;

  return recommendations.map((movie, idx) => {
    if (!movie.scoreTrace) return movie;
    const slotRole =
      movie.slotRole ??
      (idx === 0 ? "anchor" : idx === 1 ? "contrast" : "discovery");
    return {
      ...movie,
      matchReason: composeMovieExplanation(
        movie,
        movie.scoreTrace,
        request,
        slotRole,
        idx === 0 ? null : anchorMovie,
        usedPatterns
      ),
    };
  });
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
