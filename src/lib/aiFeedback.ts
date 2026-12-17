export type AiFeedbackRating = "spot_on" | "missed";

export type AiMissReason =
  | "wrong_vibe"
  | "too_mainstream"
  | "wrong_era_or_runtime"
  | "already_seen";

export const AI_MISS_REASON_LABELS: Record<AiMissReason, string> = {
  wrong_vibe: "Wrong vibe or tone",
  too_mainstream: "Too mainstream",
  wrong_era_or_runtime: "Wrong era or runtime",
  already_seen: "Already seen them",
};

export interface AiFeedbackEntry {
  id: string;
  timestamp: number;
  prompt: string;
  rating: AiFeedbackRating;
  missReason?: AiMissReason;
  movieIds: number[];
  movieTitles: string[];
  genres: string[];
}

const AI_FEEDBACK_STORAGE_KEY = "filmrecommender_ai_feedback_v1";
const MAX_FEEDBACK_ENTRIES = 50;

function isBrowserStorageAvailable(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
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

export function recordAiFeedback(
  entry: Omit<AiFeedbackEntry, "id" | "timestamp">
): AiFeedbackEntry[] {
  const full: AiFeedbackEntry = {
    ...entry,
    id: `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
  };

  const existing = loadAiFeedback();
  const next = [full, ...existing].slice(0, MAX_FEEDBACK_ENTRIES);

  if (isBrowserStorageAvailable()) {
    try {
      window.localStorage.setItem(AI_FEEDBACK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore private browsing / storage quota errors cleanly
    }
  }

  return next;
}

/**
 * Analyzes recent AI feedback entries and synthesizes up to 3 concise,
 * high-signal taste hints that are injected into future AI vibe prompts.
 */
export function buildUserPreferenceHints(entries: AiFeedbackEntry[]): string[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  const recent = entries.slice(0, 15);
  const hints: string[] = [];

  const mainstreamMisses = recent.filter(
    (e) => e.rating === "missed" && e.missReason === "too_mainstream"
  ).length;
  if (mainstreamMisses >= 2) {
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
    const sampleTitle = likedEntries[0]?.movieTitles?.[0];

    if (topGenres.length > 0 && sampleTitle) {
      hints.push(
        `User recently loved ${topGenres.join("/")} picks like "${sampleTitle}".`
      );
    } else if (sampleTitle) {
      hints.push(`User recently liked "${sampleTitle}".`);
    }
  }

  return hints.slice(0, 3).map((h) => h.slice(0, 120));
}
