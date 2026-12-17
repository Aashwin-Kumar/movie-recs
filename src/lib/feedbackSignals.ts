import type { MoodId, MovieRecord } from "../types/movie.ts";
import type { AiMissReason } from "./aiFeedback.ts";

export type SpotOnReason =
  | "matched_mood"
  | "fresh_discovery"
  | "love_genre_era"
  | "watching_tonight";

export const SPOT_ON_REASON_LABELS: Record<SpotOnReason, string> = {
  matched_mood: "Nailed the mood",
  fresh_discovery: "Hidden gem",
  love_genre_era: "My kind of film",
  watching_tonight: "Watching tonight",
};

export const NOVELTY_PREF_KEY = "pref:novelty";

export function extractObscurityTier(
  movie: MovieRecord
): "indie" | "mid" | "mainstream" {
  if (movie.source === "curated" && movie.discoveryTier) {
    if (movie.discoveryTier === "hidden-gems") return "indie";
    if (movie.discoveryTier === "popular") return "mainstream";
    return "mid";
  }
  if (movie.voteCount !== null) {
    if (movie.voteCount <= 2000) return "indie";
    if (movie.voteCount <= 8000) return "mid";
    return "mainstream";
  }
  return "mid";
}

export function extractMovieFeatureKeys(
  movie: MovieRecord,
  mood?: MoodId
): string[] {
  const keys: string[] = [];
  for (const gid of movie.genreIds) {
    keys.push(`genre:${gid}`);
  }
  keys.push(`lang:${movie.language}`);
  const decade = Math.floor(movie.releaseYear / 10) * 10;
  keys.push(`decade:${decade}s`);
  if (movie.runtime !== null) {
    if (movie.runtime <= 95) keys.push("runtime:short");
    else if (movie.runtime <= 130) keys.push("runtime:standard");
    else keys.push("runtime:epic");
  }
  keys.push(`tier:${extractObscurityTier(movie)}`);
  const director = movie.director?.trim();
  if (director) {
    keys.push(`director:${director.toLowerCase().slice(0, 32)}`);
  }
  if (mood) {
    for (const gid of movie.genreIds) {
      keys.push(`moodgenre:${mood}:${gid}`);
    }
  }
  return keys;
}

function addDelta(map: Map<string, number>, key: string, delta: number): void {
  if (delta === 0) return;
  const next = (map.get(key) ?? 0) + delta;
  map.set(key, Math.round(next * 1000) / 1000);
}

export function computeFeedbackFeatureDeltas(params: {
  movie: MovieRecord;
  mood?: MoodId;
  rating: "spot_on" | "missed";
  isInitialRating: boolean;
  spotOnReason?: SpotOnReason;
  missReason?: AiMissReason;
}): Map<string, number> {
  const { movie, mood, rating, isInitialRating, spotOnReason, missReason } =
    params;
  const deltas = new Map<string, number>();

  const movieKeys = extractMovieFeatureKeys(movie, mood);

  if (isInitialRating) {
    if (rating === "spot_on") {
      for (const key of movieKeys) {
        addDelta(deltas, key, 1.2);
      }
    } else if (rating === "missed" && missReason !== "already_seen") {
      for (const key of movieKeys) {
        addDelta(deltas, key, -0.45);
      }
    }
  }

  if (rating === "spot_on" && spotOnReason) {
    switch (spotOnReason) {
      case "matched_mood":
        for (const gid of movie.genreIds) {
          addDelta(deltas, mood ? `moodgenre:${mood}:${gid}` : `genre:${gid}`, 0.8);
        }
        break;
      case "fresh_discovery":
        addDelta(deltas, NOVELTY_PREF_KEY, 1.0);
        addDelta(deltas, "tier:indie", 0.6);
        break;
      case "love_genre_era":
        for (const key of movieKeys) {
          if (
            key.startsWith("genre:") ||
            key.startsWith("decade:") ||
            key.startsWith("runtime:") ||
            key.startsWith("director:")
          ) {
            addDelta(deltas, key, 0.7);
          }
        }
        break;
      case "watching_tonight":
        for (const key of movieKeys) {
          addDelta(deltas, key, 0.9);
        }
        break;
    }
  }

  if (rating === "missed" && missReason) {
    switch (missReason) {
      case "too_mainstream":
        addDelta(deltas, NOVELTY_PREF_KEY, 1.2);
        addDelta(deltas, "tier:mainstream", -0.8);
        break;
      case "wrong_vibe":
        for (const gid of movie.genreIds) {
          addDelta(
            deltas,
            mood ? `moodgenre:${mood}:${gid}` : `genre:${gid}`,
            -0.7
          );
        }
        break;
      case "wrong_era_or_runtime":
        for (const key of movieKeys) {
          if (key.startsWith("decade:") || key.startsWith("runtime:")) {
            addDelta(deltas, key, -0.6);
          }
        }
        break;
      case "already_seen":
        // Seen != disliked: keep taste profile neutral
        break;
    }
  }

  return deltas;
}

export function computeSessionNegativeFeaturesForMiss(
  movie: MovieRecord,
  missReason: AiMissReason,
  mood?: MoodId
): string[] {
  switch (missReason) {
    case "wrong_vibe": {
      const keys: string[] = [];
      for (const gid of movie.genreIds) {
        if (mood) keys.push(`moodgenre:${mood}:${gid}`);
        keys.push(`genre:${gid}`);
      }
      return keys;
    }
    case "too_mainstream":
      return ["tier:mainstream"];
    case "wrong_era_or_runtime":
      return extractMovieFeatureKeys(movie).filter(
        (key) => key.startsWith("decade:") || key.startsWith("runtime:")
      );
    case "already_seen":
      return [];
  }
}

export function computeNoveltyBiasFromWeight(
  decayedNoveltyWeight: number
): number {
  if (!Number.isFinite(decayedNoveltyWeight) || decayedNoveltyWeight === 0) {
    return 0;
  }
  const raw = 0.06 * Math.tanh(decayedNoveltyWeight / 2.5);
  return Math.max(-0.06, Math.min(0.06, Math.round(raw * 1000) / 1000));
}
