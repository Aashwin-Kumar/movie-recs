import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_MOVIES } from "../../data/fallbackMovies.ts";
import { rankRecommendations } from "../engine.ts";
import { composeMovieExplanation } from "../explanations.ts";
import type {
  MoodId,
  MovieRecord,
  OccasionId,
  RecommendationRequest,
  ScoreTrace,
} from "../../types/movie.ts";

function makeRequest(
  overrides: Partial<RecommendationRequest> = {}
): RecommendationRequest {
  return {
    mood: "action",
    occasion: "alone",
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

function makeTrace(overrides: Partial<ScoreTrace> = {}): ScoreTrace {
  return {
    mood: 0.85,
    quality: 0.82,
    occasion: 0.8,
    discovery: 0.78,
    softFilters: 0.85,
    intentScore: 0.82,
    personalTaste: 0.5,
    tasteWeightApplied: 0,
    sessionDriftPenalty: 0,
    relevanceScore: 0.82,
    passivePenalty: 0,
    noveltyBonus: 0,
    finalScore: 0.82,
    topTasteFeature: null,
    retrievalSource: "discover",
    ...overrides,
  };
}

const BANNED_PATTERNS = [
  /—|–/,
  /\bperfect for movie night\b/i,
  /\bsomething for everyone\b/i,
  /\bmust-watch\b/i,
  /\bthe ultimate experience\b/i,
  /\byour strongest\b/i,
  /\bour best match\b/i,
  /\bbacked by a\b/i,
  /\(\d{4}\)/,
];

describe("Editorial Copywriting System — Why We Picked This", () => {
  it("mentions every movie title and enforces strict editorial rules across all moods and occasions", () => {
    const moods: MoodId[] = [
      "funny",
      "feel-good",
      "mind-bending",
      "emotional",
      "suspenseful",
      "action",
      "relaxing",
      "adventurous",
      "horror",
      "romantic",
      "crime",
      "mystery",
    ];
    const occasions: OccasionId[] = ["alone", "partner", "friends", "family"];

    for (const mood of moods) {
      const occasion = occasions[moods.indexOf(mood) % occasions.length];
      const res = rankRecommendations(
        FALLBACK_MOVIES,
        makeRequest({ mood, occasion, discoveryMode: "balanced" })
      );

      assert.equal(res.recommendations.length, 3);
      const reasons = res.recommendations.map((m) => m.matchReason);

      // All 3 explanations in a slate must be unique
      assert.equal(
        new Set(reasons).size,
        3,
        `Duplicate explanations for ${mood}/${occasion}:\n${reasons.join("\n")}`
      );

      // Opening words must not repeat within a slate
      const openings = reasons.map((r) => r.trim().split(/\s+/)[0].toLowerCase());
      assert.equal(
        new Set(openings).size,
        3,
        `Repeated opening words for ${mood}/${occasion}:\n${reasons.join("\n")}`
      );

      for (const m of res.recommendations) {
        const reason = m.matchReason;
        assert.ok(
          reason.includes(m.title),
          `Expected explanation to mention movie title "${m.title}", got: ${reason}`
        );
        assert.ok(reason.endsWith("."), `Expected period ending: ${reason}`);
        for (const banned of BANNED_PATTERNS) {
          assert.ok(
            !banned.test(reason),
            `Prohibited pattern ${banned} found in: ${reason}`
          );
        }
      }
    }
  });

  it("uses verified cast, character names, and story identity without inventing performance reviews", () => {
    const sonic2: MovieRecord = {
      id: 675353,
      title: "Sonic the Hedgehog 2",
      releaseYear: 2022,
      genres: ["Action", "Adventure", "Family", "Comedy"],
      genreIds: [28, 12, 10751, 35],
      runtime: 122,
      language: "en",
      overview:
        "After settling in Green Hills, Sonic is eager to prove he has what it takes to be a true hero when Dr. Robotnik returns with a new partner in search of a mystical emerald.",
      posterUrl: null,
      rating: 7.5,
      voteCount: 5100,
      popularity: 110,
      trailerUrl: null,
      certification: "PG",
      cast: [
        { name: "Jim Carrey", character: "Dr. Robotnik" },
        { name: "Ben Schwartz", character: "Sonic (voice)" },
      ],
      source: "tmdb",
    };

    const knivesOut: MovieRecord = {
      id: 546554,
      title: "Knives Out",
      releaseYear: 2019,
      genres: ["Comedy", "Crime", "Mystery"],
      genreIds: [35, 80, 9648],
      runtime: 130,
      language: "en",
      overview:
        "A detective investigates the death of a renowned crime novelist at his sprawling estate.",
      posterUrl: null,
      rating: 7.9,
      voteCount: 12000,
      popularity: 95,
      trailerUrl: null,
      keywords: ["whodunit", "detective"],
      cast: [
        { name: "Daniel Craig", character: "Benoit Blanc" },
        { name: "Ana de Armas", character: "Marta Cabrera" },
      ],
      watchProviders: [
        { id: 8, name: "Netflix", logoUrl: "https://example.com/netflix.png" },
      ],
      source: "tmdb",
    };

    const sonicCopy = composeMovieExplanation(
      sonic2,
      makeTrace({ mood: 0.92 }),
      makeRequest({ mood: "funny", occasion: "friends" }),
      "anchor",
      null,
      new Set()
    );
    assert.ok(sonicCopy.includes("Sonic the Hedgehog 2"), sonicCopy);
    assert.ok(sonicCopy.includes("Jim Carrey"), sonicCopy);
    assert.ok(!/—|–|oscar|tour de force|career-best/i.test(sonicCopy), sonicCopy);

    const knivesCopy = composeMovieExplanation(
      knivesOut,
      makeTrace({ mood: 0.9 }),
      makeRequest({ mood: "mystery", occasion: "friends" }),
      "anchor",
      null,
      new Set()
    );
    assert.ok(knivesCopy.includes("Knives Out"), knivesCopy);
    assert.ok(knivesCopy.includes("Daniel Craig"), knivesCopy);
    assert.ok(knivesCopy.includes("whodunit"), knivesCopy);
  });

  it("produces genuinely different explanations for two movies in the same genre (not title swaps)", () => {
    const req = makeRequest({ mood: "funny", occasion: "friends" });
    const gbh = FALLBACK_MOVIES.find((m) => m.title === "The Grand Budapest Hotel")!;
    const wwdits = FALLBACK_MOVIES.find((m) => m.title === "What We Do in the Shadows")!;

    const copy1 = composeMovieExplanation(gbh, makeTrace(), req, "anchor", null, new Set());
    const copy2 = composeMovieExplanation(wwdits, makeTrace(), req, "anchor", null, new Set());

    const stripped1 = copy1.replace(gbh.title, "<TITLE>");
    const stripped2 = copy2.replace(wwdits.title, "<TITLE>");
    assert.notEqual(
      stripped1,
      stripped2,
      `Two different comedies produced identical template copy:\n1: ${copy1}\n2: ${copy2}`
    );
  });

  it("incorporates verified family certifications accurately and never fabricates them when absent", () => {
    const pgAdventure: MovieRecord = {
      id: 90001,
      title: "Paddington 2",
      releaseYear: 2017,
      genres: ["Adventure", "Comedy", "Family"],
      genreIds: [12, 35, 10751],
      runtime: 104,
      language: "en",
      overview: "Paddington works to buy a pop-up book for his aunt in London.",
      posterUrl: null,
      rating: 7.5,
      voteCount: 2400,
      popularity: 42,
      trailerUrl: null,
      certification: "PG",
      source: "tmdb",
    };

    const uncertifiedComedy: MovieRecord = {
      ...pgAdventure,
      id: 90002,
      title: "Uncertified Comedy",
      certification: null,
      rating: null,
      voteCount: null,
      source: "curated",
    };

    const req = makeRequest({ mood: "funny", occasion: "family" });

    const certifiedCopy = composeMovieExplanation(
      pgAdventure,
      makeTrace(),
      req,
      "anchor",
      null,
      new Set()
    );
    assert.ok(
      certifiedCopy.includes("PG") && certifiedCopy.includes("Paddington 2"),
      `Expected verified PG certification and title, got: ${certifiedCopy}`
    );

    const uncertifiedCopy = composeMovieExplanation(
      uncertifiedComedy,
      makeTrace(),
      req,
      "anchor",
      null,
      new Set()
    );
    assert.ok(
      !/family-friendly|rated PG|all-ages|certification/i.test(uncertifiedCopy),
      `Must never fabricate family certification or family-friendly claim: ${uncertifiedCopy}`
    );
  });

  it("handles sparse metadata with restrained, title-anchored copy without inventing traits", () => {
    const sparseMovie: MovieRecord = {
      id: 99999,
      title: "Quiet Horizon",
      releaseYear: 2021,
      genres: ["Film"],
      genreIds: [],
      runtime: null,
      language: "en",
      overview: "A quiet independent film.",
      posterUrl: null,
      rating: null,
      voteCount: null,
      popularity: null,
      trailerUrl: null,
      certification: null,
      source: "curated",
    };

    const used = new Set<string>();
    const r1 = composeMovieExplanation(sparseMovie, makeTrace(), makeRequest(), "anchor", null, used);
    const r2 = composeMovieExplanation(sparseMovie, makeTrace(), makeRequest(), "contrast", sparseMovie, used);
    const r3 = composeMovieExplanation(sparseMovie, makeTrace(), makeRequest(), "discovery", sparseMovie, used);

    assert.equal(new Set([r1, r2, r3]).size, 3);
    for (const r of [r1, r2, r3]) {
      assert.ok(r.includes("Quiet Horizon"), r);
      assert.ok(
        !/funny|hilarious|thrilling|family-friendly|\/10|rated PG|—/i.test(r),
        `Sparse fallback invented unsupported claims: ${r}`
      );
    }
  });

  it("produces distinct, title-anchored explanations for More Like This across all 3 slots", () => {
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
    const reasons = res.recommendations.map((m) => m.matchReason);
    const openings = reasons.map((r) => r.trim().split(/\s+/)[0].toLowerCase());

    assert.equal(new Set(reasons).size, 3);
    assert.equal(new Set(openings).size, 3);
    for (const m of res.recommendations) {
      assert.ok(m.matchReason.includes("Inception"), m.matchReason);
      assert.ok(m.matchReason.includes(m.title), m.matchReason);
      assert.ok(!/—|–/.test(m.matchReason), m.matchReason);
    }
  });
});
