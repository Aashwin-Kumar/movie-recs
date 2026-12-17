import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_MOVIES } from "../../data/fallbackMovies.ts";
import { extractMovieFeatureKeys, rankRecommendations } from "../engine.ts";
import type { MovieRecord, RecommendationRequest } from "../../types/movie.ts";

function makeRequest(
  overrides: Partial<RecommendationRequest> = {}
): RecommendationRequest {
  return {
    mood: "funny",
    occasion: "friends",
    discoveryMode: "balanced",
    genre: "",
    language: "",
    runtime: "any",
    releasePeriod: "any",
    excludeIds: [],
    previouslyShownIds: [],
    moreLikeMovie: null,
    seed: 0,
    ...overrides,
  };
}

describe("Recommendation Engine", () => {
  it("returns 1 primary and 2 unique alternative recommendations", () => {
    const res = rankRecommendations(FALLBACK_MOVIES, makeRequest());
    assert.equal(res.recommendations.length, 3);
    assert.equal(res.recommendations[0].role, "primary");
    assert.equal(res.recommendations[1].role, "alternative");
    assert.equal(res.recommendations[2].role, "alternative");

    const ids = new Set(res.recommendations.map((m) => m.id));
    assert.equal(ids.size, 3);
  });

  it("returns relevant results for different moods", () => {
    const funny = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "funny" })
    );
    const mindBending = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "mind-bending", occasion: "alone" })
    );

    assert.ok(funny.recommendations[0].moods?.includes("funny"));
    assert.ok(mindBending.recommendations[0].moods?.includes("mind-bending"));
    assert.notEqual(funny.recommendations[0].id, mindBending.recommendations[0].id);
  });

  it("applies genre and runtime hard filters when sufficient matches exist", () => {
    const res = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "funny", genre: "Comedy", runtime: "standard" })
    );

    assert.equal(res.recommendations.length, 3);
    assert.equal(res.relaxationNotice, null);
    for (const m of res.recommendations) {
      assert.ok(m.genres.includes("Comedy"));
      assert.ok(m.runtime !== null && m.runtime > 95 && m.runtime <= 130);
    }
  });

  it("produces different rankings across popular vs hidden-gems discovery modes", () => {
    const popular = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "mind-bending", occasion: "alone", discoveryMode: "popular" })
    );
    const gems = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({
        mood: "mind-bending",
        occasion: "alone",
        discoveryMode: "hidden-gems",
      })
    );

    assert.equal(popular.recommendations[0].discoveryTier, "popular");
    assert.equal(gems.recommendations[0].discoveryTier, "hidden-gems");
    assert.notEqual(popular.recommendations[0].id, gems.recommendations[0].id);
  });

  it("strictly excludes watched and rejected movies", () => {
    const first = rankRecommendations(FALLBACK_MOVIES, makeRequest({ mood: "action" }));
    const excluded = first.recommendations.map((m) => m.id);

    const second = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "action", excludeIds: excluded })
    );

    for (const m of second.recommendations) {
      assert.ok(!excluded.includes(m.id), `Expected ${m.title} to be excluded`);
    }
  });

  it("avoids repeating identical results on refresh with previouslyShownIds", () => {
    const first = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "adventurous", seed: 0 })
    );
    const shown = first.recommendations.map((m) => m.id);

    const refreshed = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ mood: "adventurous", previouslyShownIds: shown, seed: 1 })
    );

    for (const m of refreshed.recommendations) {
      assert.ok(!shown.includes(m.id));
    }
  });

  it("relaxes optional filters gradually and provides a relaxationNotice", () => {
    const res = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({
        mood: "funny",
        language: "ko",
        runtime: "short",
        releasePeriod: "classic",
      })
    );

    assert.equal(res.recommendations.length, 3);
    assert.ok(res.relaxationNotice && res.relaxationNotice.includes("relaxed"));
  });

  it("supports More Like This without returning the anchor movie", () => {
    const anchor = FALLBACK_MOVIES.find((m) => m.title === "Inception")!;
    const res = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({
        mood: "mind-bending",
        moreLikeMovie: {
          id: anchor.id,
          title: anchor.title,
          genreIds: anchor.genreIds,
          genres: anchor.genres,
          language: anchor.language,
          releaseYear: anchor.releaseYear,
          moods: anchor.moods,
        },
      })
    );

    assert.equal(res.recommendations.length, 3);
    assert.ok(res.recommendations.every((m) => m.id !== anchor.id));
    assert.ok(res.recommendations[0].matchReason.includes("Inception"));
  });

  it("returns relevant results for horror, romantic, crime, and mystery moods", () => {
    const cases = [
      { mood: "horror" as const, genre: "Horror" },
      { mood: "romantic" as const, genre: "Romance" },
      { mood: "crime" as const, genre: "Crime" },
      { mood: "mystery" as const, genre: "Mystery" },
    ];

    for (const c of cases) {
      const res = rankRecommendations(
        FALLBACK_MOVIES,
        makeRequest({ mood: c.mood, occasion: "alone" })
      );
      assert.equal(res.recommendations.length, 3);
      assert.ok(
        res.recommendations[0].genres.includes(c.genre),
        `Expected top ${c.mood} pick to include ${c.genre}, got ${res.recommendations[0].genres.join(", ")}`
      );
    }
  });

  it("returns empty recommendations cleanly if all movies are excluded", () => {
    const allIds = FALLBACK_MOVIES.map((m) => m.id);
    const res = rankRecommendations(
      FALLBACK_MOVIES,
      makeRequest({ excludeIds: allIds })
    );
    assert.equal(res.recommendations.length, 0);
  });

  it("extractMovieFeatureKeys emits tier, director, and mood-conditioned genre keys", () => {
    const movie: MovieRecord = {
      ...FALLBACK_MOVIES[0],
      director: "Bong Joon-ho",
      voteCount: 950,
      source: "tmdb",
    };
    const keys = extractMovieFeatureKeys(movie, "suspenseful");
    assert.ok(keys.includes("tier:indie"));
    assert.ok(keys.includes("director:bong joon-ho"));
    assert.ok(keys.includes(`moodgenre:suspenseful:${movie.genreIds[0]}`));
  });

  it("applies noveltyBias to high-quality candidates while keeping low-quality/low-mood novelty at zero", () => {
    const highQualObscure: MovieRecord = {
      id: 9001,
      title: "Hidden Gem Pick",
      releaseYear: 2018,
      genres: ["Thriller"],
      genreIds: [53],
      runtime: 110,
      language: "en",
      overview: "High quality obscure thriller.",
      posterUrl: null,
      rating: 8.1,
      voteCount: 300,
      popularity: 12,
      trailerUrl: null,
      moods: ["suspenseful"],
      occasions: ["alone"],
      source: "tmdb",
    };
    const lowQualObscure: MovieRecord = {
      ...highQualObscure,
      id: 9002,
      title: "Low Quality Obscure",
      rating: 5.1,
      voteCount: 300,
    };
    const lowMoodObscure: MovieRecord = {
      ...highQualObscure,
      id: 9003,
      title: "Off Mood Obscure",
      genres: ["Documentary"],
      genreIds: [99],
      moods: ["relaxing"],
    };

    const pool = [highQualObscure, lowQualObscure, lowMoodObscure];
    const baseline = rankRecommendations(
      pool,
      makeRequest({ mood: "suspenseful", occasion: "alone", discoveryMode: "balanced", noveltyBias: 0 })
    );
    const boosted = rankRecommendations(
      pool,
      makeRequest({ mood: "suspenseful", occasion: "alone", discoveryMode: "balanced", noveltyBias: 0.06 })
    );

    const baseGem = baseline.recommendations.find((m) => m.id === 9001)!;
    const boostedGem = boosted.recommendations.find((m) => m.id === 9001)!;
    assert.ok((boostedGem.scoreTrace?.noveltyBonus ?? 0) > (baseGem.scoreTrace?.noveltyBonus ?? 0));

    const boostedLowQual = boosted.recommendations.find((m) => m.id === 9002)!;
    const boostedLowMood = boosted.recommendations.find((m) => m.id === 9003)!;
    assert.equal(boostedLowQual.scoreTrace?.noveltyBonus, 0);
    assert.equal(boostedLowMood.scoreTrace?.noveltyBonus, 0);
  });
});
