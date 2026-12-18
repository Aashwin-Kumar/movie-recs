import type { MovieRecord } from "../types/movie.ts";
import { LANGUAGE_LABEL_MAP } from "./taxonomy.ts";
import type { StrictDiscoveryFilters } from "./tmdb.ts";

export const BANNED_CLICHE_PATTERNS: readonly RegExp[] = [
  /\bcomplex web of\b/i,
  /\bgripping,?\s*intense\b/i,
  /\bmust navigate\b/i,
  /\bedge of your seat\b/i,
  /\btour de force\b/i,
  /\bmasterclass in\b/i,
  /\brollercoaster ride\b/i,
  /\bkeeps you guessing until\b/i,
  /\bhauntingly beautiful\b/i,
  /\bunforgettable journey\b/i,
  /\bdelves into\b/i,
  /\bweaves a tale\b/i,
  /\btaut narrative\b/i,
  /\bmind-bending journey\b/i,
];

export const KINSHIP_HALLUCINATION_TERMS: readonly string[] = [
  "son",
  "daughter",
  "wife",
  "husband",
  "brother",
  "sister",
  "mother",
  "father",
  "mom",
  "dad",
  "fiance",
  "fiancee",
  "estranged",
];

function extractContentWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function hasRepeatedFourGram(candidate: string, previousPitches: string[]): boolean {
  const words = normalizeWords(candidate);
  if (words.length < 4 || previousPitches.length === 0) return false;

  const prevGrams = new Set<string>();
  for (const prev of previousPitches) {
    const pWords = normalizeWords(prev);
    for (let i = 0; i <= pWords.length - 4; i++) {
      prevGrams.add(pWords.slice(i, i + 4).join(" "));
    }
  }

  for (let i = 0; i <= words.length - 4; i++) {
    const gram = words.slice(i, i + 4).join(" ");
    if (prevGrams.has(gram)) return true;
  }
  return false;
}

function hasKinshipHallucination(pitch: string, movie: MovieRecord): boolean {
  const sourceText = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`.toLowerCase();
  for (const term of KINSHIP_HALLUCINATION_TERMS) {
    const re = new RegExp(`\\b${term}s?\\b`, "i");
    if (re.test(pitch) && !re.test(sourceText)) {
      return true;
    }
  }
  return false;
}

function duplicatesOverviewFirstSentence(pitch: string, overview: string): boolean {
  const firstSentence = (overview || "").split(/[.!?]/)[0]?.trim() ?? "";
  if (!firstSentence) return false;
  const overviewWords = extractContentWords(firstSentence);
  const pitchWords = extractContentWords(pitch);
  if (pitchWords.size < 4 || overviewWords.size < 4) return false;

  let overlap = 0;
  for (const w of pitchWords) {
    if (overviewWords.has(w)) overlap++;
  }
  return overlap / pitchWords.size >= 0.6;
}

function detectVerifiedAngle(movie: MovieRecord): string {
  const genres = movie.genres.slice(0, 2).map((g) => g.toLowerCase());
  const kwText = `${(movie.keywords ?? []).join(" ")} ${movie.overview || ""}`.toLowerCase();

  if (/\bbased on true story|true crime|biography|real-life\b/.test(kwText)) {
    return genres.includes("horror")
      ? "real-event horror tension"
      : "true-story stakes";
  }
  if (/\btime loop\b/.test(kwText)) return "a sharp time-loop hook";
  if (/\bheist|robbery|caper\b/.test(kwText)) return "a tight heist setup";
  if (/\bmystery|whodunit|detective\b/.test(kwText)) return "clue-driven mystery pacing";
  if (/\bzombie|outbreak|infected\b/.test(kwText)) return "high-speed survival stakes";
  if (genres.length >= 2) return `${genres[0]} and ${genres[1]} energy`;
  if (genres.length === 1) return `${genres[0]} focus`;
  return "focused storytelling";
}

/**
 * Generates ONE crisp, strictly metadata-grounded line (<= 130 chars) explaining
 * why this movie fits the user's request without inventing plot details or clichés.
 */
export function buildDeterministicGroundedPitch(
  movie: MovieRecord,
  context: {
    prompt?: string;
    filters?: Partial<StrictDiscoveryFilters>;
    slotIndex?: number;
    usedPitches?: string[];
  } = {}
): string {
  const langName = LANGUAGE_LABEL_MAP[movie.language] ?? null;
  const era = `${Math.floor(movie.releaseYear / 10) * 10}s`;
  const rt =
    typeof movie.runtime === "number" && movie.runtime > 0
      ? `${movie.runtime}m`
      : null;
  const angle = detectVerifiedAngle(movie);
  const promptLower = (context.prompt ?? "").toLowerCase();

  const constraints: string[] = [];
  if (langName && movie.language !== "en") {
    constraints.push(langName);
  }
  if (context.filters?.year_min || /\b(70s|80s|90s|2000s|2010s|classic)\b/.test(promptLower)) {
    constraints.push(`${era}`);
  }
  if (rt && (context.filters?.max_runtime || /\b(under|short|quick|min|hour)\b/.test(promptLower))) {
    constraints.push(`a ${rt} runtime`);
  }
  if (context.filters?.based_on_true_story) {
    constraints.push("true-event inspiration");
  }
  if (context.filters?.hidden_gem) {
    constraints.push("under-the-radar pedigree");
  }

  const descriptor =
    constraints.length > 0
      ? constraints.slice(0, 2).join(" with ")
      : `${movie.releaseYear}${rt ? ` · ${rt}` : ""}`;

  const primaryGenre = movie.genres[0]?.toLowerCase() ?? "pick";
  const templates = [
    `Fits your brief via ${angle} (${descriptor}).`,
    `Matches this mood with ${angle} across ${descriptor}.`,
    `Delivers ${angle} — ${descriptor} without filler.`,
    `A ${primaryGenre} match built on ${angle} (${descriptor}).`,
    `Built for this request: ${angle}, ${descriptor}.`,
  ];

  const offset = ((context.slotIndex ?? 0) + Math.abs(movie.id)) % templates.length;
  for (let i = 0; i < templates.length; i++) {
    const candidate = templates[(offset + i) % templates.length];
    if (!hasRepeatedFourGram(candidate, context.usedPitches ?? [])) {
      return candidate.slice(0, 145);
    }
  }

  return templates[offset].slice(0, 145);
}

/**
 * Validates `THE PITCH` (`matchReason`) against verified movie metadata:
 * rejects cliché templates, multi-sentence plot walls, fabricated kinship terms
 * (e.g., "estranged son" when overview mentions "teenage daughter"), synopsis
 * duplication, or repeated phrasing across consecutive cards.
 */
export function validateAndGroundPitch(input: {
  rawPitch: string | null | undefined;
  movie: MovieRecord;
  prompt?: string;
  filters?: Partial<StrictDiscoveryFilters>;
  slotIndex?: number;
  usedPitches?: string[];
}): string {
  const { rawPitch, movie, prompt, filters, slotIndex, usedPitches = [] } = input;
  const cleaned = typeof rawPitch === "string"
    ? rawPitch.replace(/\s+/g, " ").trim()
    : "";

  const sentenceCount = cleaned
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  const isInvalid =
    cleaned.length < 16 ||
    cleaned.length > 155 ||
    sentenceCount > 1 ||
    BANNED_CLICHE_PATTERNS.some((re) => re.test(cleaned)) ||
    hasKinshipHallucination(cleaned, movie) ||
    duplicatesOverviewFirstSentence(cleaned, movie.overview) ||
    hasRepeatedFourGram(cleaned, usedPitches);

  if (isInvalid) {
    return buildDeterministicGroundedPitch(movie, {
      prompt,
      filters,
      slotIndex,
      usedPitches,
    });
  }

  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}
