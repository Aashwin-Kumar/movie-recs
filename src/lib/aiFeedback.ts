import type { TasteFeatureInput } from "../types/movie.ts";
import {
  SPOT_ON_REASON_LABELS,
  type SpotOnReason,
} from "./feedbackSignals.ts";
import { GENRE_MAP } from "./taxonomy.ts";

export { SPOT_ON_REASON_LABELS, type SpotOnReason };

export type AiFeedbackRating = "spot_on" | "missed";

export type AiMissReason =
  | "wrong_vibe"
  | "too_mainstream"
  | "wrong_era_or_runtime"
  | "already_seen";

export const AI_MISS_REASON_LABELS: Record<AiMissReason, string> = {
  wrong_vibe: "Wrong mood",
  too_mainstream: "Too mainstream",
  wrong_era_or_runtime: "Wrong era or length",
  already_seen: "Already seen it",
};

export interface AiFeedbackEntry {
  id: string;
  timestamp: number;
  prompt: string;
  rating: AiFeedbackRating;
  missReason?: AiMissReason;
  spotOnReason?: SpotOnReason;
  mode?: "3step" | "ai_vibe" | "similar";
  mood?: string;
  occasion?: string;
  discoveryMode?: string;
  primaryMovieId?: number;
  timeToFeedbackMs?: number;
  movieIds: number[];
  movieTitles: string[];
  genres: string[];
}

const AI_FEEDBACK_STORAGE_KEY = "filmrecommender_ai_feedback_v1";
const MAX_FEEDBACK_ENTRIES = 50;

function isBrowserStorageAvailable(): boolean {
  try {
    return (
      typeof window !== "undefined" && typeof window.localStorage !== "undefined"
    );
  } catch {
    return false;
  }
}

export function clearAiFeedback(): void {
  if (!isBrowserStorageAvailable()) return;
  try {
    window.localStorage.removeItem(AI_FEEDBACK_STORAGE_KEY);
  } catch {
    // Ignore restricted storage errors cleanly
  }
}

export function loadAiFeedback(): AiFeedbackEntry[] {
  if (!isBrowserStorageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(AI_FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AiFeedbackEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as AiFeedbackEntry).id === "string" &&
        ((item as AiFeedbackEntry).rating === "spot_on" ||
          (item as AiFeedbackEntry).rating === "missed")
    );
  } catch {
    return [];
  }
}

export function upsertAiFeedback(
  entry: Omit<AiFeedbackEntry, "id" | "timestamp">,
  existingId?: string
): { entries: AiFeedbackEntry[]; entry: AiFeedbackEntry } {
  const existing = loadAiFeedback();
  const idx = existingId
    ? existing.findIndex((item) => item.id === existingId)
    : -1;

  const full: AiFeedbackEntry =
    idx >= 0
      ? {
          ...existing[idx],
          ...entry,
          id: existing[idx].id,
          timestamp: Date.now(),
        }
      : {
          ...entry,
          id: `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
        };

  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? full : item))
      : [full, ...existing].slice(0, MAX_FEEDBACK_ENTRIES);

  if (isBrowserStorageAvailable()) {
    try {
      window.localStorage.setItem(AI_FEEDBACK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore private browsing / storage quota errors cleanly
    }
  }

  return { entries: next, entry: full };
}

export function recordAiFeedback(
  entry: Omit<AiFeedbackEntry, "id" | "timestamp">
): AiFeedbackEntry[] {
  return upsertAiFeedback(entry).entries;
}

/**
 * Analyzes recent feedback entries (plus optional long-term taste / novelty signals)
 * and synthesizes up to 3 concise, high-signal taste hints for future AI vibe prompts.
 */
export function buildUserPreferenceHints(
  entries: AiFeedbackEntry[],
  options?: { noveltyBias?: number; tasteVector?: TasteFeatureInput[] }
): string[] {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const hasTasteOptions =
    Boolean(options?.noveltyBias && options.noveltyBias >= 0.03) ||
    Boolean(options?.tasteVector && options.tasteVector.length > 0);
  if (safeEntries.length === 0 && !hasTasteOptions) return [];

  const recent = safeEntries.slice(0, 15);
  const hints: string[] = [];

  const mainstreamMisses = recent.filter(
    (e) => e.rating === "missed" && e.missReason === "too_mainstream"
  ).length;
  const freshDiscoveryLikes = recent.filter(
    (e) => e.rating === "spot_on" && e.spotOnReason === "fresh_discovery"
  ).length;
  if (
    mainstreamMisses >= 2 ||
    freshDiscoveryLikes >= 1 ||
    (options?.noveltyBias ?? 0) >= 0.03
  ) {
    hints.push("Prefer lesser-known hidden gems over obvious blockbusters.");
  }

  const vibeMisses = recent.filter(
    (e) => e.rating === "missed" && e.missReason === "wrong_vibe"
  ).length;
  if (vibeMisses >= 2) {
    hints.push(
      "Match tonal mood tightly and avoid loose cross-genre filler."
    );
  }

  const eraRuntimeMisses = recent.filter(
    (e) => e.rating === "missed" && e.missReason === "wrong_era_or_runtime"
  ).length;
  if (eraRuntimeMisses >= 2) {
    hints.push("Strictly verify release decade and runtime bounds.");
  }

  const likedEntries = recent.filter((e) => e.rating === "spot_on");
  if (likedEntries.length >= 1) {
    const genreCounts = new Map<string, number>();
    for (const item of likedEntries) {
      for (const g of item.genres) {
        if (g.trim()) {
          genreCounts.set(g.trim(), (genreCounts.get(g.trim()) ?? 0) + 1);
        }
      }
    }
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([g]) => g);
    const preferredLiked =
      likedEntries.find((e) => e.spotOnReason === "watching_tonight") ??
      likedEntries[0];
    const sampleTitle = preferredLiked?.movieTitles?.[0];

    if (topGenres.length > 0 && sampleTitle) {
      hints.push(
        `User recently loved ${topGenres.join("/")} picks like "${sampleTitle}".`
      );
    } else if (sampleTitle) {
      hints.push(`User recently liked "${sampleTitle}".`);
    }
  } else if (options?.tasteVector && options.tasteVector.length > 0) {
    const strongTraits: string[] = [];
    for (const item of options.tasteVector) {
      if (item.weight < 0.8) continue;
      if (item.key.startsWith("genre:")) {
        const name = GENRE_MAP[Number(item.key.slice(6))];
        if (name && !strongTraits.includes(name)) strongTraits.push(name);
      } else if (item.key.startsWith("decade:")) {
        const decade = item.key.slice(7);
        if (decade && !strongTraits.includes(decade)) strongTraits.push(decade);
      }
      if (strongTraits.length >= 2) break;
    }
    if (strongTraits.length > 0) {
      hints.push(
        `User has strong affinity for ${strongTraits.join(" and ")} picks.`
      );
    }
  }

  return hints.slice(0, 3).map((h) => h.slice(0, 120));
}
