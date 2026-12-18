import type { MovieRecord, OccasionId } from "../types/movie.ts";

export type WatchingWithMode = "solo" | "date" | "friends" | "family";

export interface VibeMeterSignals {
  pace: "Slow-burn" | "Steady" | "Non-stop";
  tone: "Heavy" | "Balanced" | "Light";
  energy: "Brain-off" | "Locked in";
}

export const WATCHING_WITH_OPTIONS: Array<{
  id: WatchingWithMode;
  label: string;
  occasion: OccasionId;
}> = [
  { id: "solo", label: "Solo", occasion: "alone" },
  { id: "date", label: "Date", occasion: "partner" },
  { id: "friends", label: "Friends", occasion: "friends" },
  { id: "family", label: "Family", occasion: "family" },
];

export function watchingWithToOccasion(mode: WatchingWithMode): OccasionId {
  switch (mode) {
    case "date":
      return "partner";
    case "friends":
      return "friends";
    case "family":
      return "family";
    case "solo":
    default:
      return "alone";
  }
}

export function occasionToWatchingWith(occasion: OccasionId): WatchingWithMode {
  switch (occasion) {
    case "partner":
      return "date";
    case "friends":
      return "friends";
    case "family":
      return "family";
    case "alone":
    default:
      return "solo";
  }
}

const ADULT_CERTIFICATIONS = new Set([
  "R",
  "NC-17",
  "18",
  "18A",
  "A",
  "TV-MA",
  "X",
  "MA15+",
  "16",
]);

const EXPLICIT_CONTENT_PATTERN =
  /\b(erotic|explicit|nudity|sexual|pornograph|gore|torture|slasher|snuff|splatter|extreme violence|rape|incest)\b/i;

export function isExplicitOrAdultMovie(movie: MovieRecord): boolean {
  const cert = movie.certification?.trim().toUpperCase() ?? "";
  if (cert && ADULT_CERTIFICATIONS.has(cert)) {
    return true;
  }
  const text = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`;
  return EXPLICIT_CONTENT_PATTERN.test(text);
}

/**
 * Deterministic 3-signal Vibe Meter derived strictly from verified movie metadata
 * (runtime, genres, keywords, certification) — zero LLM guessing.
 */
export function computeVibeMeter(movie: MovieRecord): VibeMeterSignals {
  const genres = new Set(movie.genres.map((g) => g.toLowerCase()));
  const text = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`.toLowerCase();
  const runtime = typeof movie.runtime === "number" && movie.runtime > 0 ? movie.runtime : null;

  // Pace: honor long meditative runtimes BEFORE broad genres (so a 157m Adventure drama isn't "Non-stop")
  let pace: VibeMeterSignals["pace"] = "Steady";
  if (
    (runtime !== null && runtime >= 132) ||
    /\b(slow burn|slow-burn|meditative|contemplative|grief|longing)\b/.test(text)
  ) {
    pace = "Slow-burn";
  } else if (
    genres.has("action") ||
    genres.has("adventure") ||
    /\b(fast-paced|chase|relentless|martial arts|zombie|heist)\b/.test(text) ||
    (runtime !== null && runtime <= 92 && (genres.has("thriller") || genres.has("comedy")))
  ) {
    pace = "Non-stop";
  } else if (
    genres.has("drama") &&
    !genres.has("action") &&
    !genres.has("comedy")
  ) {
    pace = "Slow-burn";
  }

  // Tone
  let tone: VibeMeterSignals["tone"] = "Balanced";
  if (
    genres.has("horror") ||
    genres.has("war") ||
    genres.has("crime") ||
    genres.has("thriller") ||
    /\b(bleak|dark|tragedy|murder|serial killer|grief|torture|brutal)\b/.test(text)
  ) {
    tone =
      genres.has("comedy") && !genres.has("horror")
        ? "Balanced"
        : "Heavy";
  } else if (
    genres.has("comedy") ||
    genres.has("family") ||
    genres.has("animation") ||
    genres.has("music")
  ) {
    tone = genres.has("drama") ? "Balanced" : "Light";
  }

  // Energy
  let energy: VibeMeterSignals["energy"] = "Locked in";
  if (
    (genres.has("comedy") || genres.has("action") || genres.has("family") || genres.has("animation")) &&
    !genres.has("mystery") &&
    !genres.has("sci-fi") &&
    !genres.has("science fiction") &&
    !/\b(mind-bending|conspiracy|whodunit|complex|labyrinth)\b/.test(text)
  ) {
    energy = "Brain-off";
  }

  return { pace, tone, energy };
}

function groupSafetyPenalty(movie: MovieRecord, mode: WatchingWithMode): number {
  if (mode === "solo") return 0;
  const text = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`.toLowerCase();
  const genres = new Set(movie.genres.map((g) => g.toLowerCase()));
  const cert = movie.certification?.trim().toUpperCase() ?? "";

  if (mode === "family") {
    if (isExplicitOrAdultMovie(movie) || genres.has("horror")) {
      return 100;
    }
    return 0;
  }

  let penalty = 0;
  if (/\b(erotic|nudity|sexual|incest|rape|torture|splatter|gore)\b/.test(text)) {
    penalty += 3;
  }
  if (cert === "NC-17" || cert === "X") {
    penalty += 4;
  }
  if (mode === "date" && genres.has("horror") && /\b(torture|gore|slasher)\b/.test(text)) {
    penalty += 2;
  }
  return penalty;
}

/**
 * Filters or downranks picks according to the room ("Solo", "Date", "Friends", "Family").
 * Never allows explicit/R-rated picks for Family mode unless explicitly overridden.
 */
export function filterMoviesForWatchingWith<T extends MovieRecord>(
  movies: T[],
  mode: WatchingWithMode,
  opts?: { allowHorror?: boolean }
): T[] {
  if (mode === "solo") return movies;

  if (mode === "family") {
    return movies.filter((m) => {
      if (isExplicitOrAdultMovie(m)) return false;
      const isHorror =
        m.genreIds.includes(27) ||
        m.genres.some((g) => g.toLowerCase() === "horror");
      if (isHorror && !opts?.allowHorror) return false;
      return true;
    });
  }

  // Date / Friends: keep all movies available but push extreme dealbreakers below safer picks
  return [...movies].sort((a, b) => {
    const penA = groupSafetyPenalty(a, mode);
    const penB = groupSafetyPenalty(b, mode);
    return penA - penB;
  });
}
