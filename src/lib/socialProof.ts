import type { MovieRecord } from "../types/movie.ts";

export interface LiveMovieSocialStats {
  lockedIn24h?: number;
  saved7d?: number;
  spotOnCount?: number;
  missCount?: number;
}

export interface MovieSocialProofBadge {
  kind: "community" | "verified_audience" | "hidden_gem" | "trending";
  label: string;
}

export const SOCIAL_PROOF_THRESHOLDS = {
  MIN_LOCKED_IN_24H: 5,
  MIN_SAVED_7D: 10,
  MIN_FEEDBACK_COUNT: 15,
  MIN_SPOT_ON_PCT: 75,
} as const;

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 10_000) {
    return `${Math.floor(count / 1000)}k+`;
  }
  if (count >= 1000) {
    const rounded = Math.floor(count / 100) * 100;
    return `${rounded.toLocaleString("en-US")}+`;
  }
  if (count >= 100) {
    const rounded = Math.floor(count / 50) * 50;
    return `${rounded}+`;
  }
  return `${Math.floor(count)}+`;
}

/**
 * Computes progressive, strictly non-fabricated social proof for a movie card.
 *
 * Shows live FilmRecommender community stats ONLY after crossing meaningful minimum
 * thresholds; otherwise falls back cleanly to verifiable TMDB audience signals.
 */
export function buildMovieSocialProof(
  movie: Pick<MovieRecord, "rating" | "voteCount" | "popularity" | "discoveryTier">,
  liveStats?: LiveMovieSocialStats | null
): MovieSocialProofBadge | null {
  const lockedIn =
    typeof liveStats?.lockedIn24h === "number" && Number.isFinite(liveStats.lockedIn24h)
      ? Math.floor(liveStats.lockedIn24h)
      : 0;
  if (lockedIn >= SOCIAL_PROOF_THRESHOLDS.MIN_LOCKED_IN_24H) {
    return {
      kind: "community",
      label: `${lockedIn} people locked this in tonight`,
    };
  }

  const spotOn =
    typeof liveStats?.spotOnCount === "number" && Number.isFinite(liveStats.spotOnCount)
      ? Math.max(0, Math.floor(liveStats.spotOnCount))
      : 0;
  const misses =
    typeof liveStats?.missCount === "number" && Number.isFinite(liveStats.missCount)
      ? Math.max(0, Math.floor(liveStats.missCount))
      : 0;
  const totalFeedback = spotOn + misses;

  if (totalFeedback >= SOCIAL_PROOF_THRESHOLDS.MIN_FEEDBACK_COUNT) {
    const pct = Math.round((spotOn / totalFeedback) * 100);
    if (pct >= SOCIAL_PROOF_THRESHOLDS.MIN_SPOT_ON_PCT) {
      return {
        kind: "community",
        label: `${pct}% rated this match Spot On`,
      };
    }
  }

  const saved7d =
    typeof liveStats?.saved7d === "number" && Number.isFinite(liveStats.saved7d)
      ? Math.floor(liveStats.saved7d)
      : 0;
  if (saved7d >= SOCIAL_PROOF_THRESHOLDS.MIN_SAVED_7D) {
    return {
      kind: "community",
      label: `Saved by ${saved7d} moviegoers this week`,
    };
  }

  const rating = typeof movie.rating === "number" ? movie.rating : null;
  const voteCount = typeof movie.voteCount === "number" ? movie.voteCount : null;
  const popularity = typeof movie.popularity === "number" ? movie.popularity : null;

  if (
    voteCount !== null &&
    rating !== null &&
    voteCount >= 120 &&
    voteCount < 2500 &&
    rating >= 7.0
  ) {
    return {
      kind: "hidden_gem",
      label: `Under-the-radar favorite · ${rating.toFixed(1)}/10 from ${formatCompactCount(voteCount)} viewers`,
    };
  }

  if (voteCount !== null && rating !== null && voteCount >= 2000 && rating >= 7.2) {
    return {
      kind: "verified_audience",
      label: `Acclaimed by ${formatCompactCount(voteCount)} viewers`,
    };
  }

  if (popularity !== null && rating !== null && popularity >= 55 && rating >= 6.5) {
    return {
      kind: "trending",
      label: "Popular on streaming right now",
    };
  }

  if (voteCount !== null && rating !== null && voteCount >= 500 && rating >= 6.8) {
    return {
      kind: "verified_audience",
      label: `Rated ${rating.toFixed(1)}/10 by ${formatCompactCount(voteCount)} viewers`,
    };
  }

  return null;
}

/**
 * Computes the local wall-clock time the credits roll if playback starts now.
 */
export function formatCreditsRollTime(
  runtimeMinutes: number | null | undefined,
  now: Date = new Date()
): string | null {
  if (
    typeof runtimeMinutes !== "number" ||
    !Number.isFinite(runtimeMinutes) ||
    runtimeMinutes <= 0
  ) {
    return null;
  }

  const end = new Date(now.getTime() + Math.round(runtimeMinutes) * 60_000);
  const hours24 = end.getHours();
  const minutes = end.getMinutes();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const paddedMins = String(minutes).padStart(2, "0");
  return `Credits roll at ${hours12}:${paddedMins} ${period}`;
}

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts an 11-character YouTube video ID for inline embed playback.
 * Returns null for search fallback URLs (`youtube.com/results?...`) or non-video URLs.
 */
export function extractYouTubeVideoId(
  trailerUrl: string | null | undefined
): string | null {
  if (!trailerUrl || typeof trailerUrl !== "string") return null;

  let parsed: URL;
  try {
    parsed = new URL(trailerUrl.trim());
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }

  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    if (parsed.pathname === "/watch") {
      const v = parsed.searchParams.get("v") ?? "";
      return YOUTUBE_ID_PATTERN.test(v) ? v : null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if ((parts[0] === "embed" || parts[0] === "shorts") && parts[1]) {
      return YOUTUBE_ID_PATTERN.test(parts[1]) ? parts[1] : null;
    }
  }

  return null;
}
