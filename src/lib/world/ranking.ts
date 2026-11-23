import {
  WORLD_CATEGORY_MAP,
  WORLD_RANKING_CONFIG,
} from "./config.ts";
import type {
  CountryProfile,
  RankedWorldMovie,
  WorldCategoryId,
  WorldDecadeFilter,
  WorldMovieCandidate,
  WorldScoreBreakdown,
} from "./types.ts";

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Bayesian Weighted Rating:
 *   WR = (v / (v + m)) * R + (m / (v + m)) * C
 *
 * Prevents movies with a 9.5 rating from 12 votes from outranking a 8.2 film with 2,500 votes.
 */
export function computeBayesianRating(
  voteAverage: number,
  voteCount: number,
  minVotesThreshold: number = WORLD_RANKING_CONFIG.bayesian.defaultMinVotes,
  baselineMean: number = WORLD_RANKING_CONFIG.bayesian.baselineMean
): number {
  const r = Math.max(0, Math.min(10, voteAverage));
  const v = Math.max(0, voteCount);
  const m = Math.max(1, minVotesThreshold);
  return (v / (v + m)) * r + (m / (v + m)) * baselineMean;
}

/**
 * Computes dataset baseline mean C dynamically when enough candidates exist,
 * blended safely toward the global prior to avoid small-sample distortion.
 */
export function computeDatasetMeanRating(
  candidates: WorldMovieCandidate[]
): number {
  const globalPrior = WORLD_RANKING_CONFIG.bayesian.baselineMean;
  const rated = candidates
    .map((m) => m.rating)
    .filter((r): r is number => typeof r === "number" && Number.isFinite(r) && r > 0);
  if (rated.length < 5) return globalPrior;
  const avg = rated.reduce((sum, r) => sum + r, 0) / rated.length;
  // Shrink dataset mean 50% toward global prior so skewed slices stay well-calibrated
  return Math.round(((avg + globalPrior) / 2) * 100) / 100;
}

/**
 * Logarithmic popularity normalization to [0, 1] so raw popularity (0..1000+)
 * never overpowers rating confidence.
 */
export function normalizePopularity(popularity: number | null): number {
  const p = Math.max(0, popularity ?? 0);
  const ceiling = WORLD_RANKING_CONFIG.popularity.logCeiling;
  return clamp01(Math.log10(1 + p) / Math.log10(1 + ceiling));
}

/**
 * Hidden-gem potential score [0, 1]:
 * Rewards movies with strong Bayesian quality that sit in the sweet spot of
 * moderate-to-low mainstream exposure (not ultra-obscure 10-vote noise,
 * and not 10,000-vote Hollywood blockbusters).
 */
export function computeHiddenGemSignals(
  movie: WorldMovieCandidate,
  bayesianRating: number,
  country: CountryProfile | null
): { hiddenGemPotential: number; exposurePenalty: number } {
  const pop = Math.max(0, movie.popularity ?? 0);
  const votes = Math.max(0, movie.voteCount ?? 0);
  const scale = country?.minVoteScale ?? 1.0;

  // Quality gate: a low-rated movie is NOT a hidden gem regardless of obscurity
  const qualityGate = clamp01((bayesianRating - 6.6) / 1.8);

  // Popularity band score: peaks inside [idealMin, idealMax], decays gently outside
  const { hiddenGemIdealMin, hiddenGemIdealMax, mainstreamPopularityCutoff, mainstreamVoteCutoff } =
    WORLD_RANKING_CONFIG.popularity;

  let popBandScore = 1.0;
  if (pop < hiddenGemIdealMin) {
    popBandScore = 0.55 + 0.45 * (pop / hiddenGemIdealMin);
  } else if (pop > hiddenGemIdealMax) {
    const excess = (pop - hiddenGemIdealMax) / Math.max(1, mainstreamPopularityCutoff - hiddenGemIdealMax);
    popBandScore = clamp01(1 - 0.75 * excess);
  }

  // Vote band score: ideal hidden gem has enough votes to trust, but below mainstream saturation
  const scaledMainstreamVotes = Math.round(mainstreamVoteCutoff * scale);
  const idealVoteMin = Math.round(90 * scale);
  const idealVoteMax = Math.round(1400 * scale);
  let voteBandScore = 1.0;
  if (votes < idealVoteMin) {
    voteBandScore = 0.45 + 0.55 * (votes / Math.max(1, idealVoteMin));
  } else if (votes > idealVoteMax) {
    const excess = (votes - idealVoteMax) / Math.max(1, scaledMainstreamVotes - idealVoteMax);
    voteBandScore = clamp01(1 - 0.85 * excess);
  }

  const hiddenGemPotential = clamp01(qualityGate * (0.45 * popBandScore + 0.55 * voteBandScore));

  // Mainstream exposure penalty ramps smoothly above cutoffs
  const popPenalty =
    pop > mainstreamPopularityCutoff
      ? clamp01((pop - mainstreamPopularityCutoff) / (mainstreamPopularityCutoff * 1.5))
      : 0;
  const votePenalty =
    votes > scaledMainstreamVotes
      ? clamp01(
          Math.log10(votes / scaledMainstreamVotes) / Math.log10(6)
        )
      : 0;
  const exposurePenalty = clamp01(Math.max(popPenalty, votePenalty));

  return { hiddenGemPotential, exposurePenalty };
}

function resolveWeightProfile(category: WorldCategoryId) {
  if (category === "popular") return WORLD_RANKING_CONFIG.weights.popular;
  if (category === "acclaimed") return WORLD_RANKING_CONFIG.weights.acclaimed;
  if (category === "hidden-gems") return WORLD_RANKING_CONFIG.weights["hidden-gems"];
  if (category === "modern-classics") return WORLD_RANKING_CONFIG.weights["modern-classics"];
  return WORLD_RANKING_CONFIG.weights.genre;
}

function computeEraRelevance(
  releaseYear: number,
  category: WorldCategoryId,
  decade: WorldDecadeFilter
): number {
  const currentYear = new Date().getFullYear();

  if (decade !== "any") {
    if (decade === "2020s") return releaseYear >= 2020 ? 1 : 0.2;
    if (decade === "2010s") return releaseYear >= 2010 && releaseYear <= 2019 ? 1 : 0.2;
    if (decade === "2000s") return releaseYear >= 2000 && releaseYear <= 2009 ? 1 : 0.2;
    if (decade === "1990s") return releaseYear >= 1990 && releaseYear <= 1999 ? 1 : 0.2;
    if (decade === "classic") return releaseYear < 1990 ? 1 : 0.2;
  }

  if (category === "modern-classics") {
    // Classic cinema sweet spot: pre-2016 landmarks that stood the test of time
    if (releaseYear <= 2015 && releaseYear >= 1955) return 1.0;
    if (releaseYear < 1955) return 0.85;
    return 0.4;
  }

  if (category === "popular") {
    // Mild recency tilt without burying enduring modern favorites
    const age = Math.max(0, currentYear - releaseYear);
    return clamp01(1 - age / 55);
  }

  // Balanced era neutrality for acclaimed, hidden-gems, and genre browsing
  return 0.75;
}

function buildHighlightTag(
  category: WorldCategoryId,
  movie: WorldMovieCandidate,
  breakdown: WorldScoreBreakdown
): string {
  if (category === "hidden-gems" && breakdown.hiddenGemPotential >= 0.65) {
    return "Hidden Gem";
  }
  if (category === "modern-classics" || movie.releaseYear < 2000) {
    return "Classic Cinema";
  }
  if (breakdown.bayesianRating >= 7.8) {
    return "Critically Acclaimed";
  }
  if (movie.releaseYear >= new Date().getFullYear() - 2) {
    return "Modern Standout";
  }
  return movie.genres[0] ?? "Featured";
}

export interface RankWorldMoviesOptions {
  country: CountryProfile | null;
  category: WorldCategoryId;
  decade: WorldDecadeFilter;
  limit: number;
  /** Optional deterministic baseline mean C override */
  baselineMeanOverride?: number;
}

/**
 * Stage 1: Deterministic composite scoring of validated candidates.
 * Stage 2: Diversity-aware greedy selection that spreads genres, decades, and countries
 *          without sacrificing quality beyond `maxQualitySacrifice`.
 */
export function rankAndSelectWorldMovies(
  candidates: WorldMovieCandidate[],
  options: RankWorldMoviesOptions
): RankedWorldMovie[] {
  if (candidates.length === 0 || options.limit <= 0) return [];

  const { country, category, decade, limit, baselineMeanOverride } = options;
  const weights = resolveWeightProfile(category);
  const categorySpec = WORLD_CATEGORY_MAP[category];
  const countryScale = country?.minVoteScale ?? 1.0;

  const baseM =
    category === "just-released"
      ? WORLD_RANKING_CONFIG.bayesian.justReleasedMinVotes
      : category === "hidden-gems"
        ? WORLD_RANKING_CONFIG.bayesian.hiddenGemMinVotes
        : category === "acclaimed"
          ? WORLD_RANKING_CONFIG.bayesian.acclaimedMinVotes
          : WORLD_RANKING_CONFIG.bayesian.defaultMinVotes;
  const minVotesPrior = Math.max(40, Math.round(baseM * countryScale));
  const datasetMean =
    typeof baselineMeanOverride === "number"
      ? baselineMeanOverride
      : computeDatasetMeanRating(candidates);

  // STAGE 1: Score every candidate deterministically
  const scored: RankedWorldMovie[] = candidates.map((movie) => {
    const rawRating = movie.rating ?? datasetMean;
    const votes = movie.voteCount ?? 0;

    const bayesianRating = computeBayesianRating(
      rawRating,
      votes,
      minVotesPrior,
      datasetMean
    );
    // Normalize Bayesian WR from [5.0, 8.8] -> [0, 1]
    const ratingConfidence = clamp01((bayesianRating - 5.0) / 3.8);
    const popularityScore = normalizePopularity(movie.popularity);
    const { hiddenGemPotential, exposurePenalty } = computeHiddenGemSignals(
      movie,
      bayesianRating,
      country
    );

    // Country relevance: native language + verified origin country match
    let countryRelevance = 0.85;
    if (country) {
      const originMatch =
        movie.originCountries.length === 0 ||
        movie.originCountries.includes(country.code);
      const langMatch = country.primaryLanguages.includes(
        (movie.language ?? "").toLowerCase()
      );
      if (originMatch && langMatch) countryRelevance = 1.0;
      else if (originMatch) countryRelevance = 0.78;
      else countryRelevance = 0.35;
    }

    // Genre relevance
    let genreRelevance = 0.75;
    if (categorySpec?.genreId) {
      const idx = movie.genreIds.indexOf(categorySpec.genreId);
      genreRelevance = idx === 0 ? 1.0 : idx > 0 ? 0.85 : 0.2;
    }

    const eraRelevance = computeEraRelevance(movie.releaseYear, category, decade);

    // Data quality signal: overview, backdrop, poster, vote reliability
    let dataQuality = 0.5;
    if (movie.posterUrl) dataQuality += 0.2;
    if (movie.overview && movie.overview.length >= 40) dataQuality += 0.15;
    if (movie.backdropUrl) dataQuality += 0.1;
    if (votes >= minVotesPrior) dataQuality += 0.05;
    dataQuality = clamp01(dataQuality);

    const rawComposite =
      weights.ratingConfidence * ratingConfidence +
      weights.popularity * popularityScore +
      weights.hiddenGemPotential * hiddenGemPotential +
      weights.countryRelevance * countryRelevance +
      weights.genreRelevance * genreRelevance +
      weights.eraRelevance * eraRelevance +
      weights.dataQuality * dataQuality -
      weights.exposurePenaltyScale * exposurePenalty;

    const finalScore = clamp01(rawComposite);
    const roundedBayesian = Math.round(bayesianRating * 100) / 100;
    const roundedScore = Math.round(finalScore * 10000) / 10000;

    const scoreBreakdown: WorldScoreBreakdown = {
      bayesianRating: roundedBayesian,
      ratingConfidence: Math.round(ratingConfidence * 1000) / 1000,
      popularityScore: Math.round(popularityScore * 1000) / 1000,
      hiddenGemPotential: Math.round(hiddenGemPotential * 1000) / 1000,
      countryRelevance: Math.round(countryRelevance * 1000) / 1000,
      genreRelevance: Math.round(genreRelevance * 1000) / 1000,
      eraRelevance: Math.round(eraRelevance * 1000) / 1000,
      exposurePenalty: Math.round(exposurePenalty * 1000) / 1000,
      dataQuality: Math.round(dataQuality * 1000) / 1000,
      finalScore: roundedScore,
    };

    return {
      ...movie,
      bayesianRating: roundedBayesian,
      discoveryScore: roundedScore,
      scoreBreakdown,
      highlightTag: buildHighlightTag(category, movie, scoreBreakdown),
    };
  });

  // Deterministic ordering:
  // For "just-released", sort strictly by most recent release date first (tie-broken by Bayesian confidence).
  // For all other categories, sort by composite discoveryScore desc -> bayesianRating desc -> voteCount desc -> id asc.
  if (category === "just-released") {
    scored.sort((a, b) => {
      const dateA = a.releaseDate ?? `${a.releaseYear}-01-01`;
      const dateB = b.releaseDate ?? `${b.releaseYear}-01-01`;
      if (dateB !== dateA) return dateB.localeCompare(dateA);
      if (b.bayesianRating !== a.bayesianRating) {
        return b.bayesianRating - a.bayesianRating;
      }
      return a.id - b.id;
    });
    return scored.slice(0, limit);
  }

  scored.sort((a, b) => {
    if (b.discoveryScore !== a.discoveryScore) {
      return b.discoveryScore - a.discoveryScore;
    }
    if (b.bayesianRating !== a.bayesianRating) {
      return b.bayesianRating - a.bayesianRating;
    }
    const vb = b.voteCount ?? 0;
    const va = a.voteCount ?? 0;
    if (vb !== va) return vb - va;
    return a.id - b.id;
  });

  // STAGE 2: Diversity-aware selection without sacrificing quality
  const {
    maxSamePrimaryGenrePerPage,
    maxSameDecadePerPage,
    newGenreBonus,
    newDecadeBonus,
    newCountryBonus,
    maxQualitySacrifice,
  } = WORLD_RANKING_CONFIG.diversity;

  const isGenreFocused = Boolean(categorySpec?.genreId);
  const selected: RankedWorldMovie[] = [];
  const remaining = [...scored];
  const genreCounts = new Map<number, number>();
  const decadeCounts = new Map<number, number>();
  const countryCounts = new Map<string, number>();

  while (selected.length < limit && remaining.length > 0) {
    const topBaseScore = remaining[0].discoveryScore;
    let bestIdx = 0;
    let bestAdjusted = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      // Never sacrifice more than `maxQualitySacrifice` just for diversity
      if (topBaseScore - cand.discoveryScore > maxQualitySacrifice) {
        break;
      }

      const primaryGenre = cand.genreIds[0] ?? -1;
      const decadeBucket = Math.floor(cand.releaseYear / 10) * 10;
      const originKey = cand.originCountries[0] ?? cand.language ?? "unknown";

      const gCount = genreCounts.get(primaryGenre) ?? 0;
      const dCount = decadeCounts.get(decadeBucket) ?? 0;
      const cCount = countryCounts.get(originKey) ?? 0;

      // Soft cap penalty when concentration exceeds target
      let diversityDelta = 0;
      if (!isGenreFocused) {
        if (gCount === 0) diversityDelta += newGenreBonus;
        else if (gCount >= maxSamePrimaryGenrePerPage) diversityDelta -= 0.05;
      }
      if (decade === "any") {
        if (dCount === 0) diversityDelta += newDecadeBonus;
        else if (dCount >= maxSameDecadePerPage) diversityDelta -= 0.03;
      }
      if (!country && cCount === 0) {
        diversityDelta += newCountryBonus;
      }

      const adjusted = cand.discoveryScore + diversityDelta;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIdx = i;
      }
    }

    const [picked] = remaining.splice(bestIdx, 1);
    selected.push(picked);

    const pGenre = picked.genreIds[0] ?? -1;
    const pDecade = Math.floor(picked.releaseYear / 10) * 10;
    const pOrigin = picked.originCountries[0] ?? picked.language ?? "unknown";
    genreCounts.set(pGenre, (genreCounts.get(pGenre) ?? 0) + 1);
    decadeCounts.set(pDecade, (decadeCounts.get(pDecade) ?? 0) + 1);
    countryCounts.set(pOrigin, (countryCounts.get(pOrigin) ?? 0) + 1);
  }

  return selected;
}
