import type {
  MovieRecord,
  RecommendationRequest,
  ScoreTrace,
} from "../types/movie.ts";
import {
  GENRE_MAP,
  LANGUAGE_LABEL_MAP,
  getMoodById,
} from "./taxonomy.ts";

function formatFeatureLabel(featureKey: string | null): string | null {
  if (!featureKey) return null;
  const [ns, val] = featureKey.split(":");
  if (!val) return null;
  if (ns === "genre") {
    const name = GENRE_MAP[Number(val)];
    return name ? `${name} films` : null;
  }
  if (ns === "lang") {
    const lang = LANGUAGE_LABEL_MAP[val];
    return lang ? `${lang} cinema` : null;
  }
  if (ns === "decade") {
    return `${val} movies`;
  }
  if (ns === "runtime") {
    if (val === "short") return "tight, under-95-minute watches";
    if (val === "epic") return "longer, immersive epics";
    return "standard-length features";
  }
  return null;
}

function formatRuntimeShort(runtime: number | null): string | null {
  if (!runtime || runtime <= 0) return null;
  return `${runtime}m`;
}

/**
 * Deterministic, factual, evidence-trace explanation composer.
 *
 * Strict integrity rules:
 * - Only references verified fields present on the movie record & ScoreTrace.
 * - Never fabricates ratings, plot twists, streaming platforms, or family certifications.
 * - Never claims a film is "family-friendly" unless verified certification exists.
 * - Enforces distinct explanation wording across Slots 1, 2, and 3.
 */
export function composeMovieExplanation(
  movie: MovieRecord,
  trace: ScoreTrace,
  request: RecommendationRequest,
  slotRole: "anchor" | "contrast" | "discovery",
  anchorMovie: MovieRecord | null,
  usedPatterns: Set<string>
): string {
  const mood = getMoodById(request.mood);
  const moodLower = mood.label.toLowerCase();
  const primaryGenres = movie.genres.slice(0, 2).join(" & ");
  const runtimeStr = formatRuntimeShort(movie.runtime);
  const langName = LANGUAGE_LABEL_MAP[movie.language];

  // Explicit "More Like This" mode
  if (request.moreLikeMovie) {
    const shared = movie.genres.filter((g) =>
      request.moreLikeMovie?.genres.includes(g)
    );
    const sharedClause =
      shared.length > 0
        ? `Shares ${shared.slice(0, 2).join(" & ")} DNA with ${request.moreLikeMovie.title}`
        : `Brings a complementary angle to ${request.moreLikeMovie.title}`;
    const detailClause =
      movie.rating !== null && (movie.voteCount ?? 0) >= 100
        ? `with strong audience reception (${movie.rating.toFixed(1)}/10)`
        : `released in ${movie.releaseYear}`;
    return `${sharedClause}, ${detailClause}.`;
  }

  const clauses: string[] = [];

  // 1. Lead clause tailored to slot role & primary winning evidence
  if (slotRole === "anchor") {
    if (
      trace.retrievalSource === "related" &&
      request.relatedSeedMovie &&
      !usedPatterns.has("related_seed")
    ) {
      usedPatterns.add("related_seed");
      clauses.push(
        `Top ${moodLower} match — frequently paired with ${request.relatedSeedMovie.title} from your saved picks`
      );
    } else if (primaryGenres) {
      usedPatterns.add("anchor_genre");
      clauses.push(
        `Top ${moodLower} match blending ${primaryGenres} (${movie.releaseYear})`
      );
    } else {
      clauses.push(`Top ${moodLower} match from ${movie.releaseYear}`);
    }
  } else if (slotRole === "contrast") {
    const differsInDecade =
      anchorMovie &&
      Math.floor(movie.releaseYear / 10) !==
        Math.floor(anchorMovie.releaseYear / 10);
    const differsInLang = anchorMovie && movie.language !== anchorMovie.language;
    const distinctGenre = anchorMovie
      ? movie.genres.find((g) => !anchorMovie.genres.includes(g))
      : undefined;

    if (distinctGenre && !usedPatterns.has("contrast_genre")) {
      usedPatterns.add("contrast_genre");
      clauses.push(
        `Shifts the ${moodLower} vibe toward ${distinctGenre} (${movie.releaseYear}) for a different texture`
      );
    } else if (differsInLang && langName && !usedPatterns.has("contrast_lang")) {
      usedPatterns.add("contrast_lang");
      clauses.push(
        `A ${langName} ${primaryGenres || moodLower} take (${movie.releaseYear}) contrasting your top pick`
      );
    } else if (differsInDecade && !usedPatterns.has("contrast_era")) {
      usedPatterns.add("contrast_era");
      clauses.push(
        `A ${Math.floor(movie.releaseYear / 10) * 10}s ${primaryGenres || moodLower} alternative with distinct pacing`
      );
    } else {
      clauses.push(
        `Distinct ${primaryGenres || moodLower} angle (${movie.releaseYear}) tailored for this mood`
      );
    }
  } else {
    // Slot 3: Calibrated Discovery
    if (
      trace.retrievalSource === "related" &&
      request.relatedSeedMovie &&
      !usedPatterns.has("related_seed")
    ) {
      usedPatterns.add("related_seed");
      clauses.push(
        `Fresh ${moodLower} discovery connected to ${request.relatedSeedMovie.title}`
      );
    } else if (
      request.discoveryMode === "hidden-gems" ||
      (movie.voteCount !== null && movie.voteCount <= 2500)
    ) {
      usedPatterns.add("discovery_gem");
      clauses.push(
        `Under-the-radar ${primaryGenres || moodLower} discovery (${movie.releaseYear})`
      );
    } else if (langName && movie.language !== "en") {
      usedPatterns.add("discovery_intl");
      clauses.push(
        `Acclaimed ${langName} ${primaryGenres || moodLower} pick (${movie.releaseYear})`
      );
    } else {
      clauses.push(
        `Fresh ${primaryGenres || moodLower} pick (${movie.releaseYear}) expanding beyond the obvious choices`
      );
    }
  }

  // 2. Second factual evidence clause (pick strongest unused verified signal)
  const tasteLabel =
    trace.tasteWeightApplied > 0 && trace.personalTaste >= 0.62
      ? formatFeatureLabel(trace.topTasteFeature)
      : null;

  if (
    request.occasion === "family" &&
    movie.certification &&
    !usedPatterns.has(`cert_${slotRole}`)
  ) {
    usedPatterns.add(`cert_${slotRole}`);
    clauses.push(`rated ${movie.certification} for family viewing`);
  } else if (
    tasteLabel &&
    !usedPatterns.has("taste_match")
  ) {
    usedPatterns.add("taste_match");
    clauses.push(`aligns with your recent interest in ${tasteLabel}`);
  } else if (
    movie.rating !== null &&
    (movie.voteCount ?? 0) >= 100 &&
    !usedPatterns.has(`rating_${slotRole}`) &&
    !(slotRole === "contrast" && usedPatterns.has("rating_anchor"))
  ) {
    usedPatterns.add(`rating_${slotRole}`);
    if (
      request.discoveryMode === "hidden-gems" &&
      movie.voteCount !== null &&
      movie.voteCount <= 2500
    ) {
      clauses.push(
        `rated ${movie.rating.toFixed(1)}/10 without mainstream over-exposure`
      );
    } else {
      clauses.push(`backed by a ${movie.rating.toFixed(1)}/10 rating`);
    }
  } else if (runtimeStr && !usedPatterns.has("runtime_note")) {
    usedPatterns.add("runtime_note");
    clauses.push(
      movie.runtime && movie.runtime <= 95
        ? `compact ${runtimeStr} runtime`
        : `${runtimeStr} runtime`
    );
  } else if (request.occasion === "friends" && !usedPatterns.has("occ_friends")) {
    usedPatterns.add("occ_friends");
    clauses.push("high-energy pick for a group watch");
  } else if (request.occasion === "partner" && !usedPatterns.has("occ_partner")) {
    usedPatterns.add("occ_partner");
    clauses.push("engaging story to unpack together");
  } else if (request.occasion === "alone" && !usedPatterns.has("occ_alone")) {
    usedPatterns.add("occ_alone");
    clauses.push("absorbing solo watch");
  } else if (request.occasion === "family") {
    // Strict honesty rule: never claim "family-friendly" when certification is unknown
    clauses.push("check age rating before family viewing");
  }

  return `${clauses.join(" — ")}.`;
}
