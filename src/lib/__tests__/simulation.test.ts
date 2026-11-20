import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_MOVIES } from "../../data/fallbackMovies.ts";
import { buildCompactMemoryPayload } from "../cooldown.ts";
import { rankRecommendations } from "../engine.ts";
import { computeIntraListDistance, isSameFranchise } from "../similarity.ts";
import type {
  InteractionEventRecord,
  MovieRecord,
  MovieStateRecord,
  RecommendationRequest,
} from "../../types/movie.ts";

function baseReq(
  overrides: Partial<RecommendationRequest> = {}
): RecommendationRequest {
  return {
    mood: "horror",
    occasion: "alone",
    discoveryMode: "hidden-gems",
    genre: "",
    language: "",
    runtime: "any",
    releasePeriod: "any",
    excludeIds: [],
    previouslyShownIds: [],
    exposurePenalties: [],
    tasteVector: [],
    sessionNegativeFeatures: [],
    seed: 0,
    ...overrides,
  };
}

describe("v2 Recommendation Engine — Multi-Persona Simulation & Regression Suite", () => {
  it("Persona 1 (Repeat Visitor): Monday -> Wednesday -> Day 5 returns fresh picks without repeating", () => {
    const day0 = 1_700_000_000_000;
    const states = new Map<number, MovieStateRecord>();
    const events: InteractionEventRecord[] = [];
    const seenAcrossDays: number[][] = [];

    for (const dayOffset of [0, 2, 4]) {
      const now = day0 + dayOffset * 86_400_000;
      const { hardExcludeIds, exposurePenalties } = buildCompactMemoryPayload(
        Array.from(states.values()),
        events,
        now
      );

      const res = rankRecommendations(
        FALLBACK_MOVIES,
        baseReq({
          mood: "mind-bending",
          occasion: "alone",
          discoveryMode: "balanced",
          excludeIds: hardExcludeIds,
          exposurePenalties,
        })
      );

      assert.equal(res.recommendations.length, 3);
      const ids = res.recommendations.map((m) => m.id);
      seenAcrossDays.push(ids);

      // Log passive card_displayed impressions as the user leaves without acting
      for (const m of res.recommendations) {
        events.push({
          eventId: `${now}-${m.id}`,
          movieId: m.id,
          sessionId: `day-${dayOffset}`,
          type: "card_displayed",
          timestamp: now,
          context: {
            mood: "mind-bending",
            occasion: "alone",
            discoveryMode: "balanced",
          },
        });
        const prev = states.get(m.id);
        states.set(m.id, {
          movieId: m.id,
          title: m.title,
          releaseYear: m.releaseYear,
          posterUrl: m.posterUrl,
          genreIds: m.genreIds,
          genres: m.genres,
          language: m.language,
          runtime: m.runtime,
          collectionId: m.collectionId ?? null,
          displayedCount: (prev?.displayedCount ?? 0) + 1,
          meaningfulViewCount: 0,
          firstDisplayedAt: prev?.firstDisplayedAt ?? now,
          lastDisplayedAt: now,
          lastMeaningfulViewAt: null,
          trailerClickCount: 0,
          lastTrailerClickAt: null,
          moreLikeThisCount: 0,
          lastMoreLikeThisAt: null,
          refreshSkipCount: 0,
          lastRefreshSkipAt: null,
          inWatchlist: false,
          watchlistedAt: null,
          isWatched: false,
          watchedAt: null,
          isRejected: false,
          rejectedAt: null,
          updatedAt: now,
        });
      }
    }

    // Day 0 and Day 2 (48h apart, passive exposure penalty active) must not be identical
    const overlapDay0Day2 = seenAcrossDays[0].filter((id) =>
      seenAcrossDays[1].includes(id)
    );
    assert.ok(
      overlapDay0Day2.length < 3,
      `Expected fresh picks on Day 2, got identical slate: ${seenAcrossDays[1].join(",")}`
    );
    const totalUnique = new Set(seenAcrossDays.flat()).size;
    assert.ok(totalUnique >= 6, `Expected >= 6 unique films across 3 visits, got ${totalUnique}`);
  });

  it("Persona 2 (Franchise Guard): prevents same-franchise movies from dominating a 3-card Action slate", () => {
    const franchiseHeavyPool: MovieRecord[] = [
      {
        id: 299534,
        title: "Avengers: Endgame",
        releaseYear: 2019,
        genres: ["Action", "Adventure", "Sci-Fi"],
        genreIds: [28, 12, 878],
        runtime: 181,
        language: "en",
        overview: "The surviving heroes assemble for one final mission to undo the snap.",
        posterUrl: null,
        rating: 8.3,
        voteCount: 24000,
        popularity: 180,
        trailerUrl: null,
        collectionId: 86311,
        source: "tmdb",
      },
      {
        id: 299536,
        title: "Avengers: Infinity War",
        releaseYear: 2018,
        genres: ["Action", "Adventure", "Sci-Fi"],
        genreIds: [28, 12, 878],
        runtime: 149,
        language: "en",
        overview: "The heroes unite to stop Thanos from collecting the Infinity Stones.",
        posterUrl: null,
        rating: 8.3,
        voteCount: 28000,
        popularity: 175,
        trailerUrl: null,
        collectionId: 86311,
        source: "tmdb",
      },
      ...FALLBACK_MOVIES.filter((m) => m.genreIds.includes(28)).map((m) => ({
        ...m,
        rating: 7.9,
        voteCount: 5000,
        popularity: 90,
        source: "tmdb" as const,
      })),
    ];

    const res = rankRecommendations(
      franchiseHeavyPool,
      baseReq({ mood: "action", occasion: "friends", discoveryMode: "popular" })
    );

    assert.equal(res.recommendations.length, 3);
    for (let i = 0; i < res.recommendations.length; i++) {
      for (let j = i + 1; j < res.recommendations.length; j++) {
        assert.equal(
          isSameFranchise(res.recommendations[i], res.recommendations[j]),
          false,
          `Franchise collision between ${res.recommendations[i].title} and ${res.recommendations[j].title}`
        );
      }
    }
    assert.ok(computeIntraListDistance(res.recommendations) > 0.25);
  });

  it("Persona 3 (Layer Separation): heavy Romantic-Comedy long-term taste NEVER overrides Horror session intent", () => {
    const romComHeavyTaste = [
      { key: "genre:10749", weight: 6.0 },
      { key: "genre:35", weight: 6.0 },
      { key: "genre:10751", weight: 4.0 },
    ];

    const res = rankRecommendations(
      FALLBACK_MOVIES,
      baseReq({
        mood: "horror",
        occasion: "alone",
        discoveryMode: "balanced",
        tasteVector: romComHeavyTaste,
      })
    );

    assert.equal(res.recommendations.length, 3);
    assert.ok(
      res.recommendations[0].genres.includes("Horror"),
      `Expected top pick to be Horror, got ${res.recommendations[0].title} (${res.recommendations[0].genres.join(", ")})`
    );
    // Verify top pick's taste weight stayed bounded (<= 0.15)
    assert.ok((res.recommendations[0].scoreTrace?.tasteWeightApplied ?? 0) <= 0.15);
  });

  it("Fixes runtime:null bug: trusts server-applied TMDB runtime filter instead of falsely relaxing", () => {
    const tmdbRuntimeFilteredPool: MovieRecord[] = FALLBACK_MOVIES.slice(0, 12).map(
      (m) => ({
        ...m,
        runtime: null, // TMDB /discover/movie returns null runtime
        rating: 7.5,
        voteCount: 1200,
        popularity: 50,
        source: "tmdb",
      })
    );

    const res = rankRecommendations(
      tmdbRuntimeFilteredPool,
      baseReq({
        mood: "funny",
        runtime: "short",
        serverAppliedFilters: { runtime: true },
      })
    );

    assert.equal(res.recommendations.length, 3);
    assert.equal(
      res.relaxationNotice,
      null,
      `Should not falsely relax runtime when server already filtered TMDB candidates; got: ${res.relaxationNotice}`
    );
  });

  it("Generates unique, factual, non-duplicate explanations across all 3 slots and never fabricates family certifications", () => {
    const res = rankRecommendations(
      FALLBACK_MOVIES,
      baseReq({ mood: "feel-good", occasion: "family", discoveryMode: "balanced" })
    );

    assert.equal(res.recommendations.length, 3);
    const reasons = res.recommendations.map((m) => m.matchReason);
    assert.equal(
      new Set(reasons).size,
      3,
      `Expected 3 distinct explanations, got:\n${reasons.join("\n")}`
    );

    // Offline fallback movies have no certification field — must never fabricate "rated PG" or "family-friendly"
    for (const reason of reasons) {
      assert.ok(
        !/family-friendly|rated PG/i.test(reason),
        `Explanation fabricated family certification: ${reason}`
      );
    }

    // Ranking computation must stay fast (< 50ms even on slow CI)
    assert.ok(res.rankingMs < 50, `Expected fast ranking, got ${res.rankingMs}ms`);
  });

  it("Relevance before novelty: refuses to let a low-quality unexposed movie beat a strong match with passive penalty", () => {
    const pool: MovieRecord[] = [
      {
        id: 1,
        title: "Acclaimed Thriller",
        releaseYear: 2019,
        genres: ["Thriller", "Mystery"],
        genreIds: [53, 9648],
        runtime: 115,
        language: "en",
        overview: "A razor-sharp psychological mystery.",
        posterUrl: null,
        rating: 8.4,
        voteCount: 3000,
        popularity: 45,
        trailerUrl: null,
        source: "tmdb",
      },
      {
        id: 2,
        title: "Mediocre Obscure Filler",
        releaseYear: 2019,
        genres: ["Comedy"],
        genreIds: [35],
        runtime: 95,
        language: "en",
        overview: "An unrelated weak comedy.",
        posterUrl: null,
        rating: 5.1,
        voteCount: 90,
        popularity: 4,
        trailerUrl: null,
        source: "tmdb",
      },
      ...FALLBACK_MOVIES.slice(0, 6).map((m) => ({
        ...m,
        rating: 7.4,
        voteCount: 800,
        popularity: 30,
        source: "tmdb" as const,
      })),
    ];

    const res = rankRecommendations(
      pool,
      baseReq({
        mood: "suspenseful",
        discoveryMode: "hidden-gems",
        exposurePenalties: [
          { movieId: 1, softHardCooldown: false, passivePenalty: 0.25 },
        ],
      })
    );

    assert.ok(
      !res.recommendations.some((m) => m.id === 2),
      "Low-quality off-mood filler must never enter the slate just for being unexposed"
    );
  });

  it("More Like This Same-Vibe Guard: blocks Horror, Action, and Animation when anchor is (500) Days of Summer", () => {
    const anchor = {
      id: 19913,
      title: "(500) Days of Summer",
      genreIds: [35, 18, 10749],
      genres: ["Comedy", "Drama", "Romance"],
      language: "en",
      releaseYear: 2009,
    };

    const res = rankRecommendations(
      FALLBACK_MOVIES,
      baseReq({
        mood: "romantic",
        moreLikeMovie: anchor,
      })
    );

    assert.equal(res.recommendations.length, 3);
    for (const m of res.recommendations) {
      assert.ok(!m.genreIds.includes(27), `Horror leaked into More Like (500) Days of Summer: ${m.title}`);
      assert.ok(!m.genreIds.includes(28), `Action leaked into More Like (500) Days of Summer: ${m.title}`);
      assert.ok(!m.genreIds.includes(16), `Animation leaked into More Like (500) Days of Summer: ${m.title}`);
    }
  });
});
