import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeIntraListDistance,
  isSameFranchise,
  pairwiseSimilarity,
} from "../similarity.ts";
import type { MovieRecord } from "../../types/movie.ts";

function mockMovie(overrides: Partial<MovieRecord>): MovieRecord {
  return {
    id: 1,
    title: "Sample",
    releaseYear: 2020,
    genres: ["Action", "Sci-Fi"],
    genreIds: [28, 878],
    runtime: 120,
    language: "en",
    overview: "A hero battles cosmic forces across space.",
    posterUrl: null,
    rating: 7.8,
    voteCount: 2000,
    popularity: 60,
    trailerUrl: null,
    source: "tmdb",
    ...overrides,
  };
}

describe("3-Tier Franchise Detection & Content Similarity", () => {
  it("detects exact TMDB collectionId franchise matches regardless of title", () => {
    const a = mockMovie({ id: 1, title: "Batman Begins", collectionId: 263 });
    const b = mockMovie({ id: 2, title: "The Dark Knight", collectionId: 263 });
    assert.equal(isSameFranchise(a, b), true);
    assert.equal(pairwiseSimilarity(a, b), 1.0);
  });

  it("detects sequel/subtitle franchises even without collectionId", () => {
    const avengers1 = mockMovie({ id: 10, title: "Avengers: Infinity War" });
    const avengers2 = mockMovie({ id: 11, title: "Avengers: Endgame" });
    assert.equal(isSameFranchise(avengers1, avengers2), true);

    const dune1 = mockMovie({ id: 12, title: "Dune" });
    const dune2 = mockMovie({ id: 13, title: "Dune: Part Two" });
    assert.equal(isSameFranchise(dune1, dune2), true);

    const toy4 = mockMovie({ id: 14, title: "Toy Story 4", genreIds: [16, 10751, 35] });
    const toy5 = mockMovie({ id: 15, title: "Toy Story 5", genreIds: [16, 10751, 35] });
    assert.equal(isSameFranchise(toy4, toy5), true);
  });

  it("does NOT falsely flag unrelated movies with similar starting words", () => {
    const up = mockMovie({ id: 20, title: "Up", genreIds: [16, 10751, 12] });
    const upInAir = mockMovie({ id: 21, title: "Up in the Air", genreIds: [18, 35, 10749] });
    assert.equal(isSameFranchise(up, upInAir), false);

    const nightHouse = mockMovie({ id: 22, title: "The Night House", genreIds: [27, 9648, 53] });
    const nightClerk = mockMovie({ id: 23, title: "The Night Clerk", genreIds: [80, 18, 53] });
    assert.equal(isSameFranchise(nightHouse, nightClerk), false);

    const darkWaters = mockMovie({ id: 24, title: "Dark Waters", genreIds: [18, 53] });
    const darkCity = mockMovie({ id: 25, title: "Dark City", genreIds: [878, 9648] });
    assert.equal(isSameFranchise(darkWaters, darkCity), false);
  });

  it("computes higher Intra-List Distance for genuinely diverse slates", () => {
    const similarSlate = [
      mockMovie({ id: 1, title: "Space Raid", releaseYear: 2022, genreIds: [28, 878], language: "en" }),
      mockMovie({ id: 2, title: "Galaxy Raid", releaseYear: 2023, genreIds: [28, 878], language: "en" }),
      mockMovie({ id: 3, title: "Star Siege", releaseYear: 2021, genreIds: [28, 878], language: "en" }),
    ];
    const diverseSlate = [
      mockMovie({ id: 1, title: "Space Raid", releaseYear: 2022, genreIds: [28, 878], language: "en" }),
      mockMovie({ id: 4, title: "Oldboy", releaseYear: 2003, genreIds: [18, 53, 9648], language: "ko", overview: "A man imprisoned for fifteen years seeks the truth behind his captivity." }),
      mockMovie({ id: 5, title: "The Raid", releaseYear: 2011, genreIds: [28, 80], language: "id", overview: "A rookie tactical squad fights floor by floor inside a crime tower." }),
    ];

    assert.ok(computeIntraListDistance(diverseSlate) > computeIntraListDistance(similarSlate));
  });
});
