import assert from "node:assert/strict";
import test from "node:test";
import type { MovieRecord } from "../../types/movie.ts";
import {
  AI_PIPELINE_ERROR_MESSAGE,
  extractHardPromptConstraints,
  runDeterministicAiPipeline,
  trimOverviewToPitch,
  validateStructuredAiResponse,
  verifyMovieAgainstFilters,
} from "../aiPipeline.ts";
import { INPUT_GATE_MESSAGES, validateVibeInput } from "../inputGate.ts";

function makeMovie(overrides: Partial<MovieRecord>): MovieRecord {
  return {
    id: 1,
    title: "Se7en",
    releaseYear: 1995,
    genres: ["Crime", "Mystery", "Thriller"],
    genreIds: [80, 9648, 53],
    runtime: 127,
    language: "en",
    overview:
      "Two detectives hunt a serial killer using the seven deadly sins as motifs. Their investigation spirals into a dark psychological trap.",
    posterUrl: null,
    rating: 8.4,
    voteCount: 20000,
    popularity: 80,
    trailerUrl: null,
    source: "tmdb",
    ...overrides,
  };
}

test("Input Gate: blocks empty, standalone numbers, and gibberish while allowing decade + intent", () => {
  assert.equal(validateVibeInput("").ok, false);
  assert.equal(validateVibeInput("80").ok, false);
  assert.equal(validateVibeInput("123456").ok, false);
  assert.equal(validateVibeInput("asdfghjkl").ok, false);

  const empty = validateVibeInput("");
  if (!empty.ok) assert.equal(empty.message, INPUT_GATE_MESSAGES.EMPTY_OR_SHORT);

  const nums = validateVibeInput("123456");
  if (!nums.ok) assert.equal(nums.message, INPUT_GATE_MESSAGES.NUMBERS_OR_SYMBOLS);

  for (const valid of [
    "I WANT TO WATCH 80 COMEDY MOVIES",
    "80 comedy movies",
    "90s thriller",
    "70 sci-fi",
  ]) {
    assert.equal(validateVibeInput(valid).ok, true, `Expected "${valid}" to pass`);
  }
});

test("Decade Parser: resolves '80 comedy movies', '80s', '1980s', 'eighties', '70', '90' without misreading runtime", () => {
  const c1 = extractHardPromptConstraints("I WANT TO WATCH 80 COMEDY MOVIES");
  assert.equal(c1.year_min, 1980);
  assert.equal(c1.year_max, 1989);
  assert.ok(c1.genres.includes("Comedy"));

  const c2 = extractHardPromptConstraints("70 sci-fi");
  assert.equal(c2.year_min, 1970);
  assert.equal(c2.year_max, 1979);
  assert.ok(c2.genres.includes("Science Fiction"));

  // Runtime "under 90 min" must NOT be mistaken for 1990s decade
  const c3 = extractHardPromptConstraints("cozy comedy under 90 min");
  assert.equal(c3.year_min, null);
  assert.equal(c3.year_max, null);
  assert.ok(c3.genres.includes("Comedy"));
});

test("Zero-Token Gate: '123456', 'asdfghjkl', and '' spend ZERO LLM or TMDB calls", async () => {
  let llmCalls = 0;
  let searchCalls = 0;
  let discoverCalls = 0;

  const deps = {
    callLlm: async () => {
      llmCalls++;
      return {};
    },
    searchCandidate: async () => {
      searchCalls++;
      return null;
    },
    discoverFallback: async () => {
      discoverCalls++;
      return [];
    },
  };

  for (const badInput of ["123456", "asdfghjkl", ""]) {
    const result = await runDeterministicAiPipeline(badInput, { deps });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.statusCode, 400);
  }

  assert.equal(llmCalls, 0);
  assert.equal(searchCalls, 0);
  assert.equal(discoverCalls, 0);
});

test("Franchise Guard & Post-Verification: blocks Home Alone + Home Alone 2 duplicates and out-of-decade films", async () => {
  const llmResponse = {
    vibe_summary: "Classic 1980s comedies packed with iconic laughs and nostalgia.",
    filters: {
      year_min: 1980,
      year_max: 1989,
      genres: ["Comedy"],
      min_rating: 7.0,
      hidden_gem: false,
    },
    candidates: [
      {
        title: "Home Alone",
        year: 1990,
        why: "Released in 1990 so must be rejected by the 1980-1989 gate.",
      },
      {
        title: "Ghostbusters",
        year: 1984,
        why: "Bill Murray leads a dry-witted crew of parapsychologists wrangling slime-drenched ghosts across Manhattan. Sharp banter meets inventive practical comedy.",
      },
      {
        title: "Ghostbusters II",
        year: 1989,
        why: "Same franchise as Ghostbusters — must be blocked by franchise dedup.",
      },
      {
        title: "Ferris Bueller's Day Off",
        year: 1986,
        why: "A charismatic high-schooler orchestrates the ultimate hooky day across Chicago while outsmarting his principal. Breezy, fourth-wall-breaking joy from start to finish.",
      },
      {
        title: "Airplane!",
        year: 1980,
        why: "Relentless deadpan sight gags and rapid-fire wordplay turn a disaster-movie spoof into pure comedic gold. Every single line lands a punchline.",
      },
    ],
  };

  assert.equal(validateStructuredAiResponse(llmResponse).ok, true);

  const catalog: Record<string, MovieRecord> = {
    "Home Alone:1990": makeMovie({
      id: 771,
      title: "Home Alone",
      releaseYear: 1990,
      genres: ["Comedy", "Family"],
      genreIds: [35, 10751],
    }),
    "Ghostbusters:1984": makeMovie({
      id: 620,
      title: "Ghostbusters",
      releaseYear: 1984,
      genres: ["Comedy", "Fantasy"],
      genreIds: [35, 14],
      collectionId: 2980,
    }),
    "Ghostbusters II:1989": makeMovie({
      id: 2978,
      title: "Ghostbusters II",
      releaseYear: 1989,
      genres: ["Comedy", "Fantasy"],
      genreIds: [35, 14],
      collectionId: 2980,
    }),
    "Ferris Bueller's Day Off:1986": makeMovie({
      id: 9377,
      title: "Ferris Bueller's Day Off",
      releaseYear: 1986,
      genres: ["Comedy"],
      genreIds: [35],
    }),
    "Airplane!:1980": makeMovie({
      id: 813,
      title: "Airplane!",
      releaseYear: 1980,
      genres: ["Comedy"],
      genreIds: [35],
    }),
  };

  const result = await runDeterministicAiPipeline("I WANT TO WATCH 80 COMEDY MOVIES", {
    deps: {
      callLlm: async () => llmResponse,
      searchCandidate: async (title, year) => catalog[`${title}:${year}`] ?? null,
      enrichMovies: async (movies) => movies,
    },
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.recommendations.length, 3);
    assert.equal(result.verifiedFromAiCount, 3);
    assert.equal(result.backfilledCount, 0);
    assert.deepEqual(
      result.recommendations.map((m) => m.title),
      ["Ghostbusters", "Ferris Bueller's Day Off", "Airplane!"]
    );
    for (const m of result.recommendations) {
      assert.ok(m.releaseYear >= 1980 && m.releaseYear <= 1989);
      assert.equal(verifyMovieAgainstFilters(m, result.filters).ok, true);
    }
  }
});

test("Zero Silent Fallback: when LLM fails, logs structured JSON error and returns 502 without running Mad-Libs fallback", async () => {
  const loggedLines: string[] = [];
  let discoverCalls = 0;
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    loggedLines.push(args.map(String).join(" "));
  };

  try {
    const result = await runDeterministicAiPipeline("I WANT TO WATCH 80 COMEDY MOVIES", {
      requestId: "req-llm-fail",
      deps: {
        callLlm: async () => {
          throw new Error("CF_AI_NOT_CONFIGURED");
        },
        discoverFallback: async () => {
          discoverCalls++;
          return [];
        },
      },
    });

    assert.equal(result.ok, false);
    assert.equal(discoverCalls, 0);
    if (!result.ok) {
      assert.equal(result.statusCode, 502);
      assert.equal(result.code, "LLM_UNAVAILABLE");
      assert.equal(result.error, AI_PIPELINE_ERROR_MESSAGE);
    }

    const parsed = loggedLines
      .map((l) => {
        try {
          return JSON.parse(l) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .filter((x): x is Record<string, unknown> => x !== null);

    assert.ok(
      parsed.some(
        (e) =>
          e.requestId === "req-llm-fail" &&
          e.stage === "llm_call" &&
          e.errorMessage === "CF_AI_NOT_CONFIGURED"
      )
    );
  } finally {
    console.error = origError;
  }
});

test("trimOverviewToPitch: cleanly trims real TMDB overview at sentence boundary under 35 words", () => {
  const overview =
    "A teen skips school for one wild day in Chicago with his best friend and girlfriend. Meanwhile, his suspicious principal stops at nothing to catch him in the act. Chaos ensues across the entire city.";
  const pitch = trimOverviewToPitch(overview, 35);
  const words = pitch.split(/\s+/).filter(Boolean).length;
  assert.ok(words <= 35);
  assert.ok(pitch.endsWith("."));
  assert.equal(pitch.includes("razor-sharp"), false);
});

test("Runtime Constraint Parser: extracts max_runtime / min_runtime accurately across natural phrasing", () => {
  const bedtime = extractHardPromptConstraints(
    "I have about 90 minutes before bed. Recommend a tight, fast-paced thriller from the 90s."
  );
  assert.equal(bedtime.year_min, 1990);
  assert.equal(bedtime.year_max, 1999);
  assert.equal(bedtime.max_runtime, 95);
  assert.equal(bedtime.min_runtime, null);
  assert.ok(bedtime.genres.includes("Thriller"));

  const strict90 = extractHardPromptConstraints("cozy comedy under 90 min");
  assert.equal(strict90.year_min, null);
  assert.equal(strict90.year_max, null);
  assert.equal(strict90.max_runtime, 90);
  assert.ok(strict90.genres.includes("Comedy"));

  const under2h = extractHardPromptConstraints("action movie under 2 hours");
  assert.equal(under2h.max_runtime, 120);
  assert.ok(under2h.genres.includes("Action"));

  const over150 = extractHardPromptConstraints("epic sci-fi over 150 minutes");
  assert.equal(over150.min_runtime, 150);
  assert.equal(over150.max_runtime, null);
  assert.ok(over150.genres.includes("Science Fiction"));

  const noRuntime = extractHardPromptConstraints("I WANT TO WATCH 80 COMEDY MOVIES");
  assert.equal(noRuntime.year_min, 1980);
  assert.equal(noRuntime.year_max, 1989);
  assert.equal(noRuntime.max_runtime, null);
  assert.equal(noRuntime.min_runtime, null);
  assert.equal(noRuntime.exclude_animation, true);

  assert.equal(bedtime.exclude_animation, true);

  const explicitAnim = extractHardPromptConstraints("Cozy family animation under 95 min");
  assert.equal(explicitAnim.exclude_animation, false);
  assert.ok(explicitAnim.genres.includes("Animation"));
  assert.equal(explicitAnim.max_runtime, 95);
});

test("Animation Guard: excludes animated thrillers by default and allows them only when animation/anime is requested", () => {
  const perfectBlue = makeMovie({
    id: 10494,
    title: "Perfect Blue",
    releaseYear: 1998,
    runtime: 82,
    genres: ["Animation", "Thriller"],
    genreIds: [16, 53],
  });

  const liveActionFilters = extractHardPromptConstraints(
    "I have about 90 minutes before bed. Recommend a tight, fast-paced thriller from the 90s."
  );
  const rejectedCheck = verifyMovieAgainstFilters(perfectBlue, liveActionFilters);
  assert.equal(rejectedCheck.ok, false);
  if (!rejectedCheck.ok) {
    assert.ok(rejectedCheck.reason.includes("animated film excluded"));
  }

  const animeFilters = extractHardPromptConstraints("90s anime thriller under 95 min");
  assert.equal(animeFilters.exclude_animation, false);
  const allowedCheck = verifyMovieAgainstFilters(perfectBlue, animeFilters);
  assert.equal(allowedCheck.ok, true);
});

test("Runtime Hydration & Post-Verification Gate: rejects 106m/129m/116m 90s thrillers and enforces <= 95m", async () => {
  const llmResponse = {
    vibe_summary: "Tight 1990s thrillers under 95 minutes.",
    filters: {
      year_min: 1990,
      year_max: 1999,
      max_runtime: 95,
      genres: ["Thriller"],
      min_rating: 6.8,
      hidden_gem: false,
    },
    candidates: [
      {
        title: "The Usual Suspects",
        year: 1995,
        why: "Mastermind heist mystery told through an interrogation.",
      },
      {
        title: "The Game",
        year: 1997,
        why: "Paranoid corporate thriller as reality unravels.",
      },
      {
        title: "Con Air",
        year: 1997,
        why: "High-octane hijack chaos aboard a prison transport flight.",
      },
      {
        title: "Cube",
        year: 1997,
        why: "Claustrophobic sci-fi trap thriller where strangers decode lethal math-rigged rooms in real time.",
      },
    ],
  };

  // Search API omits runtime (runtime: null) just like live TMDB /search/movie
  const searchCatalog: Record<string, MovieRecord> = {
    "The Usual Suspects:1995": makeMovie({
      id: 629,
      title: "The Usual Suspects",
      releaseYear: 1995,
      runtime: null,
      genres: ["Drama", "Crime", "Thriller"],
      genreIds: [18, 80, 53],
    }),
    "The Game:1997": makeMovie({
      id: 2649,
      title: "The Game",
      releaseYear: 1997,
      runtime: null,
      genres: ["Drama", "Thriller", "Mystery"],
      genreIds: [18, 53, 9648],
    }),
    "Con Air:1997": makeMovie({
      id: 1701,
      title: "Con Air",
      releaseYear: 1997,
      runtime: null,
      genres: ["Action", "Thriller", "Crime"],
      genreIds: [28, 53, 80],
    }),
    "Cube:1997": makeMovie({
      id: 431,
      title: "Cube",
      releaseYear: 1997,
      runtime: null,
      genres: ["Thriller", "Science Fiction", "Mystery"],
      genreIds: [53, 878, 9648],
    }),
  };

  const hydratedRuntimes: Record<number, number> = {
    629: 106, // The Usual Suspects (> 95m -> reject)
    2649: 129, // The Game (> 95m -> reject)
    1701: 116, // Con Air (> 95m -> reject)
    431: 90, // Cube (<= 95m -> keep)
    10431: 81, // Run Lola Run (<= 95m -> backfill keep)
    3176: 92, // Following / short thriller (<= 95m -> backfill keep)
  };

  let capturedDiscoverMaxRuntime: number | null | undefined;

  const result = await runDeterministicAiPipeline(
    "I have about 90 minutes before bed. Recommend a tight, fast-paced thriller from the 90s.",
    {
      deps: {
        callLlm: async () => llmResponse,
        searchCandidate: async (title, year) =>
          searchCatalog[`${title}:${year}`] ?? null,
        discoverFallback: async (filters) => {
          capturedDiscoverMaxRuntime = filters.max_runtime;
          return [
            makeMovie({
              id: 10431,
              title: "Run Lola Run",
              releaseYear: 1998,
              runtime: null,
              genres: ["Action", "Drama", "Thriller"],
              genreIds: [28, 18, 53],
              overview:
                "A frantic twenty-minute sprint across Berlin to save her boyfriend from mob execution.",
            }),
            makeMovie({
              id: 3176,
              title: "Following",
              releaseYear: 1998,
              runtime: null,
              genres: ["Crime", "Drama", "Thriller"],
              genreIds: [80, 18, 53],
              overview:
                "An aspiring writer shadows strangers in London until a burglar draws him into obsession.",
            }),
          ];
        },
        enrichMovies: async (movies) =>
          movies.map((m) => ({
            ...m,
            runtime: hydratedRuntimes[m.id] ?? m.runtime,
          })),
      },
    }
  );

  assert.equal(capturedDiscoverMaxRuntime, 95);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.recommendations.length, 3);
    assert.equal(result.verifiedFromAiCount, 1);
    assert.equal(result.backfilledCount, 2);
    assert.deepEqual(
      result.recommendations.map((m) => m.title),
      ["Cube", "Run Lola Run", "Following"]
    );
    for (const m of result.recommendations) {
      assert.ok(m.runtime !== null && m.runtime <= 95);
      assert.ok(m.releaseYear >= 1990 && m.releaseYear <= 1999);
    }
  }
});
