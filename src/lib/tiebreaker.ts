import type { MovieRecord, RecommendedMovie } from "../types/movie.ts";

export interface TiebreakerMatchupInput<T extends MovieRecord = RecommendedMovie> {
  activeMovie: T | null | undefined;
  activeSet: T[];
  sessionPool: T[];
  excludedIds?: Set<number> | number[];
}

export interface TiebreakerMatchupResult<T extends MovieRecord = RecommendedMovie> {
  optionA: T | null;
  optionB: T | null;
  remainingChallengers: T[];
  usedSessionFallback: boolean;
  invariantWarnings: string[];
}

export function formatSafeRating(rating: number | null | undefined): string | null {
  if (typeof rating !== "number" || !Number.isFinite(rating) || rating <= 0) {
    return null;
  }
  return `${rating.toFixed(1)} / 10`;
}

export function formatSafeRuntime(minutes: number | null | undefined): string | null {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  const rounded = Math.round(minutes);
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatRuntimeDelta(
  baseRuntime: number | null | undefined,
  compareRuntime: number | null | undefined
): string | null {
  if (
    typeof baseRuntime !== "number" ||
    typeof compareRuntime !== "number" ||
    !Number.isFinite(baseRuntime) ||
    !Number.isFinite(compareRuntime) ||
    baseRuntime <= 0 ||
    compareRuntime <= 0
  ) {
    return null;
  }
  const diff = Math.round(compareRuntime - baseRuntime);
  if (Math.abs(diff) < 5) {
    return "Same length";
  }
  if (diff < 0) {
    return `${Math.abs(diff)} min shorter`;
  }
  return `${diff} min longer`;
}

function contrastScore<T extends MovieRecord>(optionA: T, candidate: T): number {
  const genresA = new Set(optionA.genres.map((g) => g.toLowerCase()));
  const sharedGenres = candidate.genres.filter((g) =>
    genresA.has(g.toLowerCase())
  ).length;
  const uniqueGenres = candidate.genres.filter(
    (g) => !genresA.has(g.toLowerCase())
  ).length;

  let score = uniqueGenres * 2 - sharedGenres * 0.6;

  if (
    typeof optionA.runtime === "number" &&
    optionA.runtime > 0 &&
    typeof candidate.runtime === "number" &&
    candidate.runtime > 0
  ) {
    const rtDiff = Math.abs(candidate.runtime - optionA.runtime);
    score += Math.min(2, rtDiff / 20);
  }

  if (Math.abs(candidate.releaseYear - optionA.releaseYear) >= 12) {
    score += 0.8;
  }

  if (candidate.language !== optionA.language) {
    score += 0.5;
  }

  if (typeof candidate.rating === "number" && Number.isFinite(candidate.rating)) {
    score += candidate.rating * 0.12;
  }

  return score;
}

/**
 * Builds a deterministic 1-round A vs B matchup enforcing strict invariants:
 * 1. `optionA.id === activeMovie.id` (matched by exact ID, never array index).
 * 2. `optionB.id !== optionA.id`.
 * 3. `optionB` is selected from `activeSet` first (strongest contrasting pick),
 *    falling back to `sessionPool` ONLY if `activeSet` has <= 1 eligible movie.
 * 4. Excluded/seen/rejected IDs are never eligible.
 */
export function buildTiebreakerMatchup<T extends MovieRecord = RecommendedMovie>(
  input: TiebreakerMatchupInput<T>
): TiebreakerMatchupResult<T> {
  const warnings: string[] = [];
  const excludedSet =
    input.excludedIds instanceof Set
      ? input.excludedIds
      : new Set(input.excludedIds ?? []);

  const activeSetById = new Map<number, T>();
  for (const m of input.activeSet) {
    if (!m || excludedSet.has(m.id)) continue;
    if (!activeSetById.has(m.id)) {
      activeSetById.set(m.id, m);
    }
  }

  const sessionById = new Map<number, T>();
  for (const m of input.sessionPool) {
    if (!m || excludedSet.has(m.id)) continue;
    if (!sessionById.has(m.id)) {
      sessionById.set(m.id, m);
    }
  }

  const targetId = input.activeMovie?.id ?? null;
  let optionA: T | null = null;

  if (targetId !== null) {
    optionA = activeSetById.get(targetId) ?? sessionById.get(targetId) ?? null;
    if (!optionA && input.activeMovie && !excludedSet.has(input.activeMovie.id)) {
      optionA = input.activeMovie;
      warnings.push(
        `[Tiebreaker] activeMovie id=${targetId} was missing from active/session pool; anchored explicitly.`
      );
    }
  } else {
    optionA =
      Array.from(activeSetById.values())[0] ??
      Array.from(sessionById.values())[0] ??
      null;
  }

  if (!optionA) {
    return {
      optionA: null,
      optionB: null,
      remainingChallengers: [],
      usedSessionFallback: false,
      invariantWarnings: warnings,
    };
  }

  const activeChallengers = Array.from(activeSetById.values()).filter(
    (m) => m.id !== optionA!.id
  );

  const sessionChallengers = Array.from(sessionById.values()).filter(
    (m) => m.id !== optionA!.id && !activeSetById.has(m.id)
  );

  const usedSessionFallback =
    activeChallengers.length === 0 && sessionChallengers.length > 0;

  const rankedActive = [...activeChallengers].sort(
    (a, b) => contrastScore(optionA!, b) - contrastScore(optionA!, a)
  );
  const rankedSession = [...sessionChallengers].sort(
    (a, b) => contrastScore(optionA!, b) - contrastScore(optionA!, a)
  );

  const allChallengers = [...rankedActive, ...rankedSession];
  const optionB = allChallengers[0] ?? null;
  const remainingChallengers = optionB ? allChallengers.slice(1) : [];

  if (optionB && optionB.id === optionA.id) {
    warnings.push(`[Tiebreaker] ID collision detected on id=${optionA.id}.`);
  }

  if (
    warnings.length > 0 &&
    typeof process !== "undefined" &&
    process.env?.NODE_ENV !== "production"
  ) {
    for (const warning of warnings) {
      console.warn(warning);
    }
  }

  return {
    optionA,
    optionB,
    remainingChallengers,
    usedSessionFallback,
    invariantWarnings: warnings,
  };
}

/**
 * Generates a compact 3-5 word vibe fork label strictly from verified genres,
 * keywords, or overview signals — zero paragraph blurbs.
 */
export function buildVibeForkLabel(movie: MovieRecord): string {
  const text = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`.toLowerCase();
  const genres = new Set(movie.genres.map((g) => g.toLowerCase()));

  if (/\bzombie|infected|outbreak\b/.test(text)) {
    return genres.has("action") ? "Fast zombie survival" : "Tense zombie thriller";
  }
  if (/\btime loop\b/.test(text)) {
    return "Clever time-loop hook";
  }
  if (/\bheist|robbery|vault|con artist|swindle\b/.test(text)) {
    return genres.has("comedy") ? "Nimble heist caper" : "High-stakes crime heist";
  }
  if (/\bserial killer|murder|detective|whodunit\b/.test(text)) {
    return genres.has("mystery") ? "Twisty detective mystery" : "Dark killer pursuit";
  }
  if (/\bhaunt|ghost|poltergeist|demon|exorcism\b/.test(text)) {
    return "Eerie supernatural horror";
  }
  if (/\btrue story|real-life|biography\b/.test(text)) {
    return genres.has("crime") ? "True-crime thriller" : "Grounded true story";
  }
  if (/\bspace|astronaut|alien|planet\b/.test(text)) {
    return "Atmospheric sci-fi journey";
  }

  const primary = movie.genres[0]?.toLowerCase() ?? "";
  const secondary = movie.genres[1]?.toLowerCase() ?? "";

  if (primary === "crime" && (secondary === "thriller" || secondary === "drama")) {
    return "Gritty crime thriller";
  }
  if (primary === "action" && secondary === "thriller") {
    return "High-momentum action ride";
  }
  if (primary === "horror" && secondary === "mystery") {
    return "Slow-burn dread mystery";
  }
  if (primary === "horror") {
    return "Late-night horror chills";
  }
  if (primary === "animation" && genres.has("family")) {
    return "Warm animated adventure";
  }
  if (primary === "animation") {
    return "Expressive animated feature";
  }
  if (primary === "romance" && genres.has("comedy")) {
    return "Sharp romantic comedy";
  }
  if (primary === "romance") {
    return "Intimate romantic drama";
  }
  if (primary === "comedy" && (movie.runtime ?? 100) <= 95) {
    return "Brisk laugh-out-loud comedy";
  }
  if (primary === "comedy") {
    return "Lighthearted comedy pick";
  }
  if (primary === "sci-fi" || primary === "science fiction") {
    return "Cerebral sci-fi premise";
  }
  if (primary === "thriller" || primary === "mystery") {
    return "Tightly wound suspense";
  }
  if (primary && secondary) {
    return `Focused ${primary} ${secondary}`;
  }
  if (primary) {
    return `Character-driven ${primary}`;
  }
  return "Verified mood match";
}

/**
 * Deterministic audience-fit / dealbreaker cue so users can spot violence,
 * explicit themes, or family safety in 1 second before committing.
 */
export function buildContentIntensityCue(movie: MovieRecord): string {
  const cert = movie.certification?.trim().toUpperCase() || null;
  const text = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`.toLowerCase();
  const genres = new Set(movie.genres.map((g) => g.toLowerCase()));

  const hasExtremeViolence =
    /\b(gore|slasher|torture|brutal|serial killer|massacre|bloodbath)\b/.test(text) ||
    genres.has("horror");
  const hasMatureThemes =
    /\b(erotic|sexuality|nudity|drug|trauma|suicide|abuse)\b/.test(text);

  if (cert === "G" || cert === "U" || cert === "AL" || cert === "ALL") {
    return `${cert} · All-ages safe`;
  }
  if (cert === "PG" || cert === "TV-PG") {
    return `${cert} · Family-safe`;
  }
  if (
    cert === "PG-13" ||
    cert === "12A" ||
    cert === "12" ||
    cert === "UA" ||
    cert === "U/A"
  ) {
    if (genres.has("horror") || genres.has("thriller")) {
      return `${cert} · Tense thrills`;
    }
    return `${cert} · Teen & family OK`;
  }
  if (
    cert === "R" ||
    cert === "NC-17" ||
    cert === "18" ||
    cert === "18A" ||
    cert === "A" ||
    cert === "TV-MA" ||
    cert === "X"
  ) {
    if (hasExtremeViolence) {
      return `${cert} · Graphic violence`;
    }
    if (hasMatureThemes) {
      return `${cert} · Explicit / mature`;
    }
    return `${cert} · Adult / gritty`;
  }

  if (hasExtremeViolence || genres.has("horror")) {
    return "Intense / violent";
  }
  if (genres.has("family") || genres.has("animation")) {
    return "Broadly accessible";
  }
  return "Unrated · Check mood fit";
}
