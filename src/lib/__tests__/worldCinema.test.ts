import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getCountryByCode } from "../world/countries.ts";
import { buildWorldDiscoverQuery } from "../world/queryBuilder.ts";
import {
  computeBayesianRating,
  normalizePopularity,
  rankAndSelectWorldMovies,
} from "../world/ranking.ts";
import {
  clearWorldDiscoveryWarmCache,
  discoverWorldCinema,
} from "../world/service.ts";
import type { WorldMovieCandidate } from "../world/types.ts";
import { validateAndDedupeCandidates } from "../world/validation.ts";

function makeCandidate(
  overrides: Partial<WorldMovieCandidate> & { id: number; title: string }
): WorldMovieCandidate {
  return {
    releaseYear: 2018,
    genres: ["Drama"],
    genreIds: [18],
    runtime: 118,
    language: "ja",
    overview:
      "A carefully crafted film exploring human relationships with sharp visual storytelling.",
    posterUrl: "https://image.tmdb.org/t/p/w500/poster.jpg",
    backdropUrl: "https://image.tmdb.org/t/p/w1280/backdrop.jpg",
    rating: 7.8,
    voteCount: 650,
    popularity: 22,
    trailerUrl: "https://www.youtube.com/watch?v=test",
    originCountries: ["JP"],
    source: "tmdb",
    ...overrides,
  };
}

describe("Cinema Around the World — Bayesian Rating & Discovery Ranking", () => {
  it("computes exact Bayesian weighted rating and prevents low-vote 9.5 movies from beating high-vote 8.2 classics", () => {
    const exact = computeBayesianRating(8.0, 250, 250, 6.7);
    assert.ok(Math.abs(exact - 7.35) < 0.001);

    const lowVoteFluke = computeBayesianRating(9.5, 12, 250, 6.7);
    const provenClassic = computeBayesianRating(8.2, 2500, 250, 6.7);
    assert.ok(
      provenClassic > lowVoteFluke,
      `Expected proven classic (${provenClassic}) > low-vote fluke (${lowVoteFluke})`
    );
  });

  it("normalizes popularity logarithmically so extreme popularity never crushes ratings", () => {
    const p10 = normalizePopularity(10);
    const p100 = normalizePopularity(100);
    const p1000 = normalizePopularity(1000);
    assert.ok(p10 > 0 && p10 < p100);
    assert.ok(p100 <= 1 && p1000 === 1);
  });

  it("prioritizes genuine hidden gems over ultra-mainstream blockbusters in hidden-gems mode", () => {
    const jp = getCountryByCode("JP")!;
    const candidates: WorldMovieCandidate[] = [
      makeCandidate({
        id: 1,
        title: "Mega Blockbuster",
        rating: 8.1,
        voteCount: 16000,
        popularity: 180,
      }),
      makeCandidate({
        id: 2,
        title: "Genuine Hidden Gem",
        rating: 8.1,
        voteCount: 480,
        popularity: 16,
      }),
      makeCandidate({
        id: 3,
        title: "Weak Obscure Title",
        rating: 5.9,
        voteCount: 120,
        popularity: 8,
      }),
    ];

    const ranked = rankAndSelectWorldMovies(candidates, {
      country: jp,
      category: "hidden-gems",
      decade: "any",
      limit: 3,
      baselineMeanOverride: 6.7,
    });

    assert.equal(ranked[0].id, 2, "Genuine Hidden Gem should rank #1");
    assert.equal(
      ranked[ranked.length - 1].id,
      3,
      "Low-quality obscure film should not beat strong films"
    );
  });

  it("is strictly deterministic for identical inputs", () => {
    const kr = getCountryByCode("KR")!;
    const pool = [
      makeCandidate({ id: 10, title: "Film A", language: "ko", originCountries: ["KR"], rating: 8.0, voteCount: 900 }),
      makeCandidate({ id: 11, title: "Film B", language: "ko", originCountries: ["KR"], rating: 7.9, voteCount: 1200 }),
      makeCandidate({ id: 12, title: "Film C", language: "ko", originCountries: ["KR"], rating: 8.1, voteCount: 420 }),
    ];

    const run1 = rankAndSelectWorldMovies(pool, {
      country: kr,
      category: "acclaimed",
      decade: "any",
      limit: 3,
    });
    const run2 = rankAndSelectWorldMovies(pool, {
      country: kr,
      category: "acclaimed",
      decade: "any",
      limit: 3,
    });

    assert.deepEqual(
      run1.map((m) => m.id),
      run2.map((m) => m.id)
    );
  });

  it("applies Stage-2 diversity selection across genres without sacrificing quality", () => {
    const fr = getCountryByCode("FR")!;
    const pool: WorldMovieCandidate[] = [
      // 5 nearly tied Dramas
      makeCandidate({ id: 1, title: "Drama 1", language: "fr", originCountries: ["FR"], genreIds: [18], genres: ["Drama"], rating: 8.0, voteCount: 1000 }),
      makeCandidate({ id: 2, title: "Drama 2", language: "fr", originCountries: ["FR"], genreIds: [18], genres: ["Drama"], rating: 8.0, voteCount: 980 }),
      makeCandidate({ id: 3, title: "Drama 3", language: "fr", originCountries: ["FR"], genreIds: [18], genres: ["Drama"], rating: 7.98, voteCount: 950 }),
      makeCandidate({ id: 4, title: "Drama 4", language: "fr", originCountries: ["FR"], genreIds: [18], genres: ["Drama"], rating: 7.97, voteCount: 920 }),
      makeCandidate({ id: 5, title: "Drama 5", language: "fr", originCountries: ["FR"], genreIds: [18], genres: ["Drama"], rating: 7.96, voteCount: 910 }),
      // Close-quality Thriller & Sci-Fi
      makeCandidate({ id: 6, title: "Thriller 1", language: "fr", originCountries: ["FR"], genreIds: [53], genres: ["Thriller"], rating: 7.95, voteCount: 900 }),
      makeCandidate({ id: 7, title: "Sci-Fi 1", language: "fr", originCountries: ["FR"], genreIds: [878], genres: ["Sci-Fi"], rating: 7.94, voteCount: 890 }),
      // Low-quality Comedy that must NOT be promoted just for diversity
      makeCandidate({ id: 8, title: "Bad Comedy", language: "fr", originCountries: ["FR"], genreIds: [35], genres: ["Comedy"], rating: 5.4, voteCount: 500 }),
    ];

    const selected = rankAndSelectWorldMovies(pool, {
      country: fr,
      category: "acclaimed",
      decade: "any",
      limit: 5,
    });

    const selectedIds = selected.map((m) => m.id);
    assert.ok(selectedIds.includes(6), "Strong Thriller should be included for genre diversity");
    assert.ok(selectedIds.includes(7), "Strong Sci-Fi should be included for genre diversity");
    assert.ok(!selectedIds.includes(8), "Low-quality Comedy must not be forced in for diversity");
  });
});

describe("Cinema Around the World — Validation, Country Filtering & Query Builder", () => {
  it("filters out Hollywood leakage, missing posters, invalid years, low votes, and duplicates", () => {
    const jp = getCountryByCode("JP")!;
    const raw: WorldMovieCandidate[] = [
      makeCandidate({ id: 100, title: "Valid Japanese Film" }),
      makeCandidate({ id: 100, title: "Duplicate Japanese Film" }),
      makeCandidate({ id: 101, title: "Missing Poster", posterUrl: null }),
      makeCandidate({ id: 102, title: "Invalid Year", releaseYear: 1850 }),
      makeCandidate({ id: 103, title: "Too Few Votes", voteCount: 5, rating: 9.8 }),
      makeCandidate({
        id: 104,
        title: "Hollywood Film Shot in Tokyo",
        language: "en",
        originCountries: ["US"],
      }),
    ];

    const report = validateAndDedupeCandidates(raw, {
      country: jp,
      category: "popular",
    });

    assert.equal(report.valid.length, 1);
    assert.equal(report.valid[0].id, 100);
    assert.equal(report.droppedDuplicates, 1);
    assert.equal(report.droppedInvalidMetadata, 2);
    assert.equal(report.droppedLowVotes, 1);
    assert.equal(report.droppedOriginMismatch, 1);
  });

  it("blocks mislabeled foreign concert films (e.g. Taylor Swift in India) while preserving Indian regional films & real co-productions", () => {
    const india = getCountryByCode("IN")!;
    const raw: WorldMovieCandidate[] = [
      makeCandidate({
        id: 373558,
        title: "Taylor Swift: The 1989 World Tour - Live",
        language: "en",
        genreIds: [10402],
        genres: ["Music"],
        originCountries: ["IN", "AU", "US"],
        productionCountries: ["AU", "US"],
        voteCount: 420,
        rating: 8.1,
      }),
      makeCandidate({
        id: 783,
        title: "Gandhi",
        language: "en",
        genreIds: [18, 36],
        genres: ["Drama", "History"],
        originCountries: ["GB", "IN"],
        productionCountries: ["GB", "IN"],
        voteCount: 2200,
        rating: 7.6,
      }),
      makeCandidate({
        id: 579974,
        title: "RRR",
        language: "te",
        genreIds: [28, 18],
        genres: ["Action", "Drama"],
        originCountries: ["IN"],
        voteCount: 1500,
        rating: 7.8,
      }),
      makeCandidate({
        id: 534780,
        title: "Andhadhun",
        language: "hi",
        genreIds: [53, 80],
        genres: ["Thriller", "Crime"],
        originCountries: ["IN"],
        voteCount: 900,
        rating: 7.7,
      }),
      makeCandidate({
        id: 999999,
        title: "Unverified Foreign English Film",
        language: "en",
        genreIds: [18],
        genres: ["Drama"],
        originCountries: ["IN"],
        productionCountries: [],
        voteCount: 300,
        rating: 7.5,
      }),
    ];

    const report = validateAndDedupeCandidates(raw, {
      country: india,
      category: "popular",
    });

    const ids = report.valid.map((m) => m.id);
    assert.ok(!ids.includes(373558), "Foreign concert film must never appear in Indian Cinema");
    assert.ok(!ids.includes(999999), "Unverified English film without IN production_country must be excluded");
    assert.ok(ids.includes(783), "Legitimate IN/GB co-production (Gandhi) should be allowed");
    assert.ok(ids.includes(579974), "Telugu film (RRR) must be included");
    assert.ok(ids.includes(534780), "Hindi film (Andhadhun) must be included");
  });

  it("constructs accurate TMDB origin-country and language query parameters", () => {
    const kr = getCountryByCode("KR")!;
    const { params, cacheKey } = buildWorldDiscoverQuery({
      country: kr,
      category: "thriller",
      decade: "2010s",
      page: 2,
    });

    assert.equal(params.with_origin_country, "KR");
    assert.equal(params.with_original_language, "ko");
    assert.equal(params.with_genres, "53");
    assert.equal(params["primary_release_date.gte"], "2010-01-01");
    assert.equal(params["primary_release_date.lte"], "2019-12-31");
    assert.equal(params.page, "2");
    assert.equal(cacheKey, "KR:thriller:2010s:p2");
  });
});

describe("Cinema Around the World — Caching, Pagination & Error Resilience", () => {
  it("serves warm cache hits on repeat queries without extra API requests", async () => {
    clearWorldDiscoveryWarmCache();
    let apiCalls = 0;

    const mockFetch = async () => {
      apiCalls++;
      return {
        totalPages: 1,
        movies: [
          makeCandidate({ id: 501, title: "Tokyo Story", releaseYear: 1953, voteCount: 1100, rating: 8.2 }),
          makeCandidate({ id: 502, title: "Seven Samurai", releaseYear: 1954, voteCount: 3500, rating: 8.5 }),
        ],
      };
    };

    const first = await discoverWorldCinema(
      { country: "JP", category: "modern-classics", decade: "any", page: 1, limit: 6 },
      { fetchDiscoverPage: mockFetch }
    );
    const second = await discoverWorldCinema(
      { country: "JP", category: "modern-classics", decade: "any", page: 1, limit: 6 },
      { fetchDiscoverPage: mockFetch }
    );

    assert.equal(apiCalls, 1, "Second identical call must hit warm cache");
    assert.equal(first.cacheHit, false);
    assert.equal(second.cacheHit, true);
    assert.equal(second.movies.length, 2);
  });

  it("handles sparse countries gracefully without substituting unrelated films and recovers cleanly on API failure", async () => {
    clearWorldDiscoveryWarmCache();

    // Sparse country: only 1 verified Iranian movie returned
    const sparseRes = await discoverWorldCinema(
      { country: "IR", category: "sci-fi", decade: "any", page: 1, limit: 6 },
      {
        fetchDiscoverPage: async () => ({
          totalPages: 1,
          movies: [
            makeCandidate({
              id: 701,
              title: "Sparse Iranian Film",
              language: "fa",
              originCountries: ["IR"],
              voteCount: 32,
              rating: 7.4,
            }),
          ],
        }),
      }
    );

    assert.equal(sparseRes.movies.length, 1);
    assert.ok(sparseRes.notice && sparseRes.notice.includes("without substituting unrelated films"));

    // API failure resilience
    const failedRes = await discoverWorldCinema(
      { country: "SE", category: "horror", decade: "any", page: 1, limit: 6 },
      {
        fetchDiscoverPage: async () => {
          throw new Error("TMDB_RATE_LIMIT");
        },
      }
    );

    assert.equal(failedRes.movies.length, 0);
    assert.equal(failedRes.hasMore, false);
    assert.ok(failedRes.notice && failedRes.notice.includes("momentarily busy"));
  });

  it("sorts Just Released strictly by most recent release date and excludes future unreleased dates", () => {
    const india = getCountryByCode("IN")!;
    const currentYear = new Date().getFullYear();
    const todayIso = new Date().toISOString().slice(0, 10);
    const raw: WorldMovieCandidate[] = [
      makeCandidate({
        id: 801,
        title: "Older Recent Release",
        language: "hi",
        originCountries: ["IN"],
        releaseYear: currentYear - 1,
        releaseDate: `${currentYear - 1}-06-15`,
        voteCount: 150,
        rating: 7.4,
      }),
      makeCandidate({
        id: 802,
        title: "Newest Verified Release",
        language: "ta",
        originCountries: ["IN"],
        releaseYear: currentYear,
        releaseDate: todayIso,
        voteCount: 45,
        rating: 7.6,
      }),
      makeCandidate({
        id: 803,
        title: "Future Unreleased Film",
        language: "hi",
        originCountries: ["IN"],
        releaseYear: currentYear + 1,
        releaseDate: `${currentYear + 1}-12-01`,
        voteCount: 30,
        rating: 8.5,
      }),
    ];

    const validated = validateAndDedupeCandidates(raw, {
      country: india,
      category: "just-released",
    });

    assert.equal(validated.valid.length, 2, "Future unreleased film must be excluded");

    const ranked = rankAndSelectWorldMovies(validated.valid, {
      country: india,
      category: "just-released",
      decade: "any",
      limit: 6,
    });

    assert.equal(
      ranked[0].id,
      802,
      "Most recent release date must appear first in Just Released"
    );
    assert.equal(ranked[1].id, 801);
  });
});
