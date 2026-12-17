import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MovieRecord } from "../../types/movie.ts";
import {
  NOVELTY_PREF_KEY,
  computeFeedbackFeatureDeltas,
  computeNoveltyBiasFromWeight,
  computeSessionNegativeFeaturesForMiss,
  extractObscurityTier,
} from "../feedbackSignals.ts";

function makeMovie(overrides: Partial<MovieRecord> = {}): MovieRecord {
  return {
    id: 101,
    title: "Test Thriller",
    releaseYear: 1997,
    genres: ["Crime", "Thriller"],
    genreIds: [80, 53],
    runtime: 118,
    language: "en",
    overview: "A tense detective thriller.",
    posterUrl: null,
    rating: 7.9,
    voteCount: 1400,
    popularity: 28,
    trailerUrl: null,
    director: "David Fincher",
    source: "tmdb",
    ...overrides,
  };
}

describe("Feedback Signals & Feature Deltas", () => {
  it("extractObscurityTier classifies curated discoveryTier and TMDB vote counts accurately", () => {
    assert.equal(
      extractObscurityTier(
        makeMovie({ source: "curated", discoveryTier: "hidden-gems" })
      ),
      "indie"
    );
    assert.equal(
      extractObscurityTier(
        makeMovie({ source: "curated", discoveryTier: "popular" })
      ),
      "mainstream"
    );
    assert.equal(
      extractObscurityTier(
        makeMovie({ source: "curated", discoveryTier: "balanced" })
      ),
      "mid"
    );
    assert.equal(
      extractObscurityTier(makeMovie({ source: "tmdb", voteCount: 1200 })),
      "indie"
    );
    assert.equal(
      extractObscurityTier(makeMovie({ source: "tmdb", voteCount: 5500 })),
      "mid"
    );
    assert.equal(
      extractObscurityTier(makeMovie({ source: "tmdb", voteCount: 15000 })),
      "mainstream"
    );
    assert.equal(
      extractObscurityTier(makeMovie({ source: "tmdb", voteCount: null })),
      "mid"
    );
  });

  it("deduplicates Tap 1 vs Tap 2 deltas and handles all 4 SpotOnReason chips surgically", () => {
    const movie = makeMovie();

    const tap1 = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "spot_on",
      isInitialRating: true,
    });
    assert.equal(tap1.get("genre:80"), 1.2);
    assert.equal(tap1.get("moodgenre:suspenseful:80"), 1.2);
    assert.equal(tap1.get("director:david fincher"), 1.2);

    const matchedMoodTap2 = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "spot_on",
      isInitialRating: false,
      spotOnReason: "matched_mood",
    });
    assert.equal(matchedMoodTap2.get("moodgenre:suspenseful:80"), 0.8);
    assert.equal(matchedMoodTap2.get("moodgenre:suspenseful:53"), 0.8);
    assert.equal(matchedMoodTap2.get("genre:80"), undefined);

    const freshTap2 = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "spot_on",
      isInitialRating: false,
      spotOnReason: "fresh_discovery",
    });
    assert.equal(freshTap2.get(NOVELTY_PREF_KEY), 1.0);
    assert.equal(freshTap2.get("tier:indie"), 0.6);

    const genreEraTap2 = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "spot_on",
      isInitialRating: false,
      spotOnReason: "love_genre_era",
    });
    assert.equal(genreEraTap2.get("genre:80"), 0.7);
    assert.equal(genreEraTap2.get("decade:1990s"), 0.7);
    assert.equal(genreEraTap2.get("runtime:standard"), 0.7);
    assert.equal(genreEraTap2.get("director:david fincher"), 0.7);
    assert.equal(genreEraTap2.get("lang:en"), undefined);

    const watchingTonightTap2 = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "spot_on",
      isInitialRating: false,
      spotOnReason: "watching_tonight",
    });
    assert.equal(watchingTonightTap2.get("genre:80"), 0.9);
    assert.equal(watchingTonightTap2.get("moodgenre:suspenseful:53"), 0.9);
  });

  it("handles all 4 AiMissReason chips and keeps already_seen neutral", () => {
    const movie = makeMovie({ voteCount: 18000 });

    const alreadySeen = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "missed",
      isInitialRating: true,
      missReason: "already_seen",
    });
    assert.equal(alreadySeen.size, 0);

    const tooMainstream = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "missed",
      isInitialRating: false,
      missReason: "too_mainstream",
    });
    assert.equal(tooMainstream.get(NOVELTY_PREF_KEY), 1.2);
    assert.equal(tooMainstream.get("tier:mainstream"), -0.8);

    const wrongVibe = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "missed",
      isInitialRating: false,
      missReason: "wrong_vibe",
    });
    assert.equal(wrongVibe.get("moodgenre:suspenseful:80"), -0.7);
    assert.equal(wrongVibe.get("moodgenre:suspenseful:53"), -0.7);

    const wrongEraRuntime = computeFeedbackFeatureDeltas({
      movie,
      mood: "suspenseful",
      rating: "missed",
      isInitialRating: false,
      missReason: "wrong_era_or_runtime",
    });
    assert.equal(wrongEraRuntime.get("decade:1990s"), -0.6);
    assert.equal(wrongEraRuntime.get("runtime:standard"), -0.6);
    assert.equal(wrongEraRuntime.get("genre:80"), undefined);
  });

  it("computes targeted sessionNegativeFeatures for each miss reason", () => {
    const movie = makeMovie();

    assert.deepEqual(
      computeSessionNegativeFeaturesForMiss(movie, "wrong_vibe", "suspenseful"),
      ["moodgenre:suspenseful:80", "genre:80", "moodgenre:suspenseful:53", "genre:53"]
    );
    assert.deepEqual(
      computeSessionNegativeFeaturesForMiss(movie, "too_mainstream", "suspenseful"),
      ["tier:mainstream"]
    );
    assert.deepEqual(
      computeSessionNegativeFeaturesForMiss(movie, "wrong_era_or_runtime", "suspenseful"),
      ["decade:1990s", "runtime:standard"]
    );
    assert.deepEqual(
      computeSessionNegativeFeaturesForMiss(movie, "already_seen", "suspenseful"),
      []
    );
  });

  it("bounds computeNoveltyBiasFromWeight strictly within [-0.06, 0.06]", () => {
    assert.equal(computeNoveltyBiasFromWeight(0), 0);
    assert.equal(computeNoveltyBiasFromWeight(Number.NaN), 0);

    const pos = computeNoveltyBiasFromWeight(2.5);
    assert.ok(pos > 0 && pos <= 0.06);
    assert.equal(computeNoveltyBiasFromWeight(50), 0.06);
    assert.equal(computeNoveltyBiasFromWeight(-50), -0.06);
  });
});
