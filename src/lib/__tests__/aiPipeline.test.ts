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

test("Audit Rule 1: 'Movies like Inception' extracts seed_title and excludes Inception and sequels", () => {
  const filters = extractHardPromptConstraints("Movies like Inception with a clever twist");
  assert.equal(filters.seed_title, "Inception");

  const inception = makeMovie({
    id: 27205,
    title: "Inception",
    releaseYear: 2010,
    genres: ["Action", "Science Fiction"],
    genreIds: [28, 878],
  });
  const shutterIsland = makeMovie({
    id: 11324,
    title: "Shutter Island",
    releaseYear: 2010,
    genres: ["Drama", "Thriller", "Mystery"],
    genreIds: [18, 53, 9648],
  });

  assert.equal(verifyMovieAgainstFilters(inception, filters).ok, false);
  assert.equal(verifyMovieAgainstFilters(shutterIsland, filters).ok, true);
});

test("Audit Rule 2: Age Barrier enforces PG for kids (blocks R/PG-13/animated R) and PG-13 for parents", () => {
  const kidsFilters = extractHardPromptConstraints("fun movie to watch with kids");
  assert.equal(kidsFilters.family_friendly, true);
  assert.equal(kidsFilters.max_certification, "PG");

  const sausageParty = makeMovie({
    id: 223702,
    title: "Sausage Party",
    releaseYear: 2016,
    genres: ["Animation", "Comedy"],
    genreIds: [16, 35],
    certification: "R",
  });
  const spiderVerse = makeMovie({
    id: 324857,
    title: "Spider-Man: Into the Spider-Verse",
    releaseYear: 2018,
    genres: ["Animation", "Action", "Adventure"],
    genreIds: [16, 28, 12],
    certification: "PG",
  });

  // Animated R film is rejected even if animation were allowed
  assert.equal(
    verifyMovieAgainstFilters(sausageParty, { ...kidsFilters, exclude_animation: false }).ok,
    false
  );
  assert.equal(
    verifyMovieAgainstFilters(spiderVerse, { ...kidsFilters, exclude_animation: false }).ok,
    true
  );

  const parentFilters = extractHardPromptConstraints("thriller to watch with parents");
  assert.equal(parentFilters.family_friendly, true);
  assert.equal(parentFilters.max_certification, "PG-13");

  const rRatedThriller = makeMovie({
    id: 807,
    title: "Se7en",
    releaseYear: 1995,
    genres: ["Crime", "Thriller"],
    genreIds: [80, 53],
    certification: "R",
  });
  const pg13Thriller = makeMovie({
    id: 1949,
    title: "Zodiac",
    releaseYear: 2007,
    genres: ["Crime", "Mystery", "Thriller"],
    genreIds: [80, 9648, 53],
    certification: "PG-13",
  });

  assert.equal(verifyMovieAgainstFilters(rRatedThriller, parentFilters).ok, false);
  assert.equal(verifyMovieAgainstFilters(pg13Thriller, parentFilters).ok, true);
});

test("Audit Rule 3: Negative constraints exclude Horror/Romance without polluting positive genres", () => {
  const filters = extractHardPromptConstraints("tense thriller with no romance and no gore");
  assert.deepEqual(filters.genres, ["Thriller"]);
  assert.ok(filters.excluded_genres?.includes("Romance"));
  assert.ok(filters.excluded_genres?.includes("Horror"));

  const thrillerRomance = makeMovie({
    id: 1001,
    title: "Mr. & Mrs. Smith",
    releaseYear: 2005,
    genres: ["Action", "Comedy", "Romance", "Thriller"],
    genreIds: [28, 35, 10749, 53],
  });
  const thrillerHorror = makeMovie({
    id: 1002,
    title: "Saw",
    releaseYear: 2004,
    genres: ["Horror", "Mystery", "Thriller"],
    genreIds: [27, 9648, 53],
  });
  const pureThriller = makeMovie({
    id: 1003,
    title: "Michael Clayton",
    releaseYear: 2007,
    genres: ["Drama", "Thriller"],
    genreIds: [18, 53],
  });

  assert.equal(verifyMovieAgainstFilters(thrillerRomance, filters).ok, false);
  assert.equal(verifyMovieAgainstFilters(thrillerHorror, filters).ok, false);
  assert.equal(verifyMovieAgainstFilters(pureThriller, filters).ok, true);
});

test("Audit Rule 4: Language constraint enforces 'ko' for Korean and rejects English remakes", () => {
  const filters = extractHardPromptConstraints("Korean revenge thriller from the 2000s");
  assert.equal(filters.language, "ko");
  assert.equal(filters.year_min, 2000);
  assert.equal(filters.year_max, 2009);

  const oldboyKorean = makeMovie({
    id: 670,
    title: "Oldboy",
    releaseYear: 2003,
    language: "ko",
    genres: ["Drama", "Thriller", "Mystery", "Action"],
    genreIds: [18, 53, 9648, 28],
  });
  const oldboyEnglishRemake = makeMovie({
    id: 87516,
    title: "Oldboy",
    releaseYear: 2013,
    language: "en",
    genres: ["Drama", "Thriller", "Mystery", "Action"],
    genreIds: [18, 53, 9648, 28],
  });

  assert.equal(verifyMovieAgainstFilters(oldboyKorean, filters).ok, true);
  assert.equal(verifyMovieAgainstFilters(oldboyEnglishRemake, filters).ok, false);
});

test("Audit Rule 5: Dead-end prompt runs controlled relaxation while preserving age safety and emits clean notice", async () => {
  let discoverCalls = 0;
  const result = await runDeterministicAiPipeline(
    "thriller from the 90s under 75 minutes to watch with parents",
    {
      deps: {
        callLlm: async () => ({
          vibe_summary: "Tight 1990s thrillers safe for watching with parents.",
          filters: {
            year_min: 1990,
            year_max: 1999,
            max_runtime: 75,
            language: null,
            genres: ["Thriller"],
            excluded_genres: [],
            family_friendly: true,
            max_certification: "PG-13",
            min_rating: 6.8,
            hidden_gem: false,
          },
          candidates: [
            {
              title: "Following",
              year: 1998,
              why: "Sparse, twisty neo-noir about a struggling writer who follows strangers until an obsessive thief pulls him into danger.",
            },
          ],
        }),
        // Simulate LLM candidate missing from search
        searchCandidate: async () => null,
        discoverFallback: async (filters) => {
          discoverCalls++;
          // Strict pass (max_runtime 75) yields nothing; relaxed pass (max_runtime 95) yields 2 candidates:
          // one R-rated (must STILL be blocked!) and one PG-13 (must survive).
          if ((filters.max_runtime ?? 0) <= 75) {
            return [];
          }
          return [
            makeMovie({
              id: 5001,
              title: "R-Rated Film",
              releaseYear: 1996,
              runtime: 88,
              genres: ["Thriller"],
              genreIds: [53],
              certification: "R",
              overview: "Violent thriller unsuitable for family viewing.",
            }),
            makeMovie({
              id: 5002,
              title: "Safe Tight Thriller",
              releaseYear: 1994,
              runtime: 90,
              genres: ["Thriller", "Mystery"],
              genreIds: [53, 9648],
              certification: "PG-13",
              overview:
                "A commuter notices a coded message on his evening train and races to uncover the plot before the final stop.",
            }),
          ];
        },
        enrichMovies: async (movies) => movies,
      },
    }
  );

  assert.equal(discoverCalls, 2);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.ok(result.relaxation_notice !== null && result.relaxation_notice.length > 0);
    assert.equal(result.relaxation_notice?.includes("—"), false);
    assert.deepEqual(
      result.recommendations.map((m) => m.title),
      ["Safe Tight Thriller"]
    );
  }
});

test("Non-English Heist Prompt: extracts spoken 'under two hours', non-en, Crime, keyword 10051, and blocks LLM filter hallucinations", async () => {
  const prompt =
    "Give me a non-English heist movie that's easy to follow and under two hours.";
  const constraints = extractHardPromptConstraints(prompt);

  assert.equal(constraints.language, "non-en");
  assert.equal(constraints.max_runtime, 120);
  assert.deepEqual(constraints.genres, ["Crime"]);
  assert.ok(constraints.keyword_ids?.includes(10051));
  assert.equal(constraints.year_min, null);
  assert.equal(constraints.year_max, null);
  assert.equal(constraints.max_certification, null);
  assert.deepEqual(constraints.excluded_genres, []);

  // Even if LLM hallucinates unprompted year_min: 2000, PG-13, or Thriller genre,
  // deterministic constraints override it and reject My Fault (Romance/Thriller) & Rivals is kept/classic Rififi passes.
  let discoveredFilters: unknown = null;
  const result = await runDeterministicAiPipeline(prompt, {
    deps: {
      callLlm: async () => ({
        vibe_summary: "Crisp international heist capers with fast pacing under two hours.",
        filters: {
          year_min: 2000,
          year_max: null,
          max_runtime: 120,
          language: "non-en",
          genres: ["Thriller", "Crime"],
          excluded_genres: ["Horror", "Romance"],
          family_friendly: false,
          max_certification: "PG-13",
          min_rating: 5.5,
          hidden_gem: false,
        },
        candidates: [
          {
            title: "My Fault",
            year: 2023,
            why: "Teen drama erroneously suggested by LLM.",
          },
          {
            title: "Rififi",
            year: 1955,
            why: "Jules Dassin's sleek French jewelry-heist blueprint centers on a breathless, wordless thirty-minute vault break-in.",
          },
        ],
      }),
      searchCandidate: async (title) => {
        if (title === "My Fault") {
          return makeMovie({
            id: 1010581,
            title: "My Fault",
            releaseYear: 2023,
            language: "es",
            runtime: 116,
            genres: ["Drama", "Romance", "Thriller"],
            genreIds: [18, 10749, 53],
          });
        }
        if (title === "Rififi") {
          return makeMovie({
            id: 11430,
            title: "Rififi",
            releaseYear: 1955,
            language: "fr",
            runtime: 118,
            genres: ["Crime", "Drama"],
            genreIds: [80, 18],
            certification: "NR",
          });
        }
        return null;
      },
      discoverFallback: async (filters) => {
        discoveredFilters = filters;
        return [
          makeMovie({
            id: 625064,
            title: "The Heist of the Century",
            releaseYear: 2020,
            language: "es",
            runtime: 114,
            genres: ["Crime", "Comedy", "Drama"],
            genreIds: [80, 35, 18],
            overview:
              "In 2006, a ragtag Argentine crew tunnels into a Buenos Aires bank with toy guns and an audacious getaway.",
          }),
          makeMovie({
            id: 24382,
            title: "Big Deal on Madonna Street",
            releaseYear: 1958,
            language: "it",
            runtime: 106,
            genres: ["Comedy", "Crime"],
            genreIds: [35, 80],
            overview:
              "Bumbling Rome thieves plot an elaborate pawnshop burglary with an unforgettable string of comic mishaps.",
          }),
        ];
      },
      enrichMovies: async (movies) => movies,
    },
  });

  assert.equal(result.ok, true);
  assert.ok(discoveredFilters !== null);
  if (result.ok) {
    assert.equal(result.filters.year_min, null);
    assert.equal(result.filters.max_certification, null);
    assert.deepEqual(result.filters.genres, ["Crime"]);
    assert.equal(result.recommendations.length, 3);
    assert.deepEqual(
      result.recommendations.map((m) => m.title),
      ["Rififi", "The Heist of the Century", "Big Deal on Madonna Street"]
    );
  }
});

test("True-Story Parser: detects real-life / true-story prompts and attaches TMDB keyword IDs", () => {
  for (const prompt of [
    "Horror movies based on true stories",
    "movies based on real life",
    "true crime thrillers",
    "biopics about scientists",
  ]) {
    const c = extractHardPromptConstraints(prompt);
    assert.equal(c.based_on_true_story, true, `Expected based_on_true_story for "${prompt}"`);
    assert.ok(
      (c.keyword_ids ?? []).some((id) => id === 9672 || id === 33722 || id === 5565),
      `Expected true-story TMDB keyword_ids for "${prompt}"`
    );
  }

  const normal = extractHardPromptConstraints("90s horror movies");
  assert.equal(normal.based_on_true_story, false);
  assert.equal((normal.keyword_ids ?? []).includes(9672), false);
});

test("True-Story Gate: passes verified real-life horror/crime and blocks mockumentary hoaxes & unverified fiction", () => {
  const filters = extractHardPromptConstraints("Horror movies based on true stories");

  const conjuring = makeMovie({
    id: 138843,
    title: "The Conjuring",
    releaseYear: 2013,
    genres: ["Horror", "Thriller"],
    genreIds: [27, 53],
    keywordIds: [3358, 9672],
    keywords: ["haunted house", "based on true story"],
  });
  assert.equal(
    verifyMovieAgainstFilters(conjuring, filters, { checkDetails: true }).ok,
    true
  );

  const zodiac = makeMovie({
    id: 1949,
    title: "Zodiac",
    releaseYear: 2007,
    genres: ["Crime", "Drama", "Mystery"],
    genreIds: [80, 18, 9648],
    keywordIds: [33722],
    keywords: ["true crime"],
  });
  assert.equal(
    verifyMovieAgainstFilters(zodiac, extractHardPromptConstraints("true crime thrillers"), {
      checkDetails: true,
    }).ok,
    true
  );

  const poughkeepsie = makeMovie({
    id: 38410,
    title: "The Poughkeepsie Tapes",
    releaseYear: 2007,
    genres: ["Horror", "Mystery", "Crime"],
    genreIds: [27, 9648, 80],
    keywordIds: [163053, 276164, 365784],
    keywords: ["found footage", "pseudo-documentary", "faux documentary"],
  });
  const poughCheck = verifyMovieAgainstFilters(poughkeepsie, filters, { checkDetails: true });
  assert.equal(poughCheck.ok, false);

  const strangers = makeMovie({
    id: 10665,
    title: "The Strangers",
    releaseYear: 2008,
    genres: ["Horror"],
    genreIds: [27],
    keywordIds: [14903, 295907],
    keywords: ["home invasion", "psychological horror"],
    overview: "After a 4 a.m. knock at the door, a couple faces three masked strangers.",
  });
  assert.equal(
    verifyMovieAgainstFilters(strangers, filters, { checkDetails: true }).ok,
    false
  );

  const chainsaw = makeMovie({
    id: 30497,
    title: "The Texas Chain Saw Massacre",
    releaseYear: 1974,
    genres: ["Horror"],
    genreIds: [27],
    keywordIds: [12339, 12394],
    keywords: ["slasher", "chainsaw"],
    overview: "Five friends head out to rural Texas and stumble across a house of horrors.",
  });
  assert.equal(
    verifyMovieAgainstFilters(chainsaw, filters, { checkDetails: true }).ok,
    false
  );
});

test("True-Story E2E Pipeline: rejects unverified/mockumentary horror and backfills verified true-story picks", async () => {
  let capturedDiscoverFilters: { based_on_true_story?: boolean; keyword_ids?: number[] } | null = null;

  const catalogByTitle: Record<string, MovieRecord> = {
    "The Strangers": makeMovie({
      id: 10665,
      title: "The Strangers",
      releaseYear: 2008,
      genres: ["Horror"],
      genreIds: [27],
      keywordIds: [14903],
      keywords: ["home invasion"],
      overview: "A young couple's remote getaway turns into a night of terror.",
    }),
    "The Poughkeepsie Tapes": makeMovie({
      id: 38410,
      title: "The Poughkeepsie Tapes",
      releaseYear: 2007,
      genres: ["Horror", "Crime"],
      genreIds: [27, 80],
      keywordIds: [276164, 365784],
      keywords: ["pseudo-documentary", "faux documentary"],
      overview: "Police uncover hundreds of disturbing videotapes in an abandoned house.",
    }),
    "The Texas Chain Saw Massacre": makeMovie({
      id: 30497,
      title: "The Texas Chain Saw Massacre",
      releaseYear: 1974,
      genres: ["Horror"],
      genreIds: [27],
      keywordIds: [12339],
      keywords: ["slasher"],
      overview: "Five friends encounter a cannibalistic family in rural Texas.",
    }),
    "The Conjuring": makeMovie({
      id: 138843,
      title: "The Conjuring",
      releaseYear: 2013,
      genres: ["Horror", "Thriller"],
      genreIds: [27, 53],
      keywordIds: [9672, 3358],
      keywords: ["based on true story", "haunted house"],
      overview: "Paranormal investigators Ed and Lorraine Warren help a terrified family.",
    }),
  };

  const result = await runDeterministicAiPipeline("Horror movies based on true stories", {
    deps: {
      callLlm: async () => ({
        vibe_summary: "Chilling horror films rooted in documented real-life cases.",
        filters: {
          year_min: null,
          year_max: null,
          genres: ["Horror"],
          min_rating: 6.5,
          hidden_gem: false,
          based_on_true_story: true,
        },
        candidates: [
          { title: "The Strangers", year: 2008, why: "Home invasion terror." },
          { title: "The Poughkeepsie Tapes", year: 2007, why: "Disturbing faux tapes." },
          { title: "The Texas Chain Saw Massacre", year: 1974, why: "Rural slasher classic." },
          { title: "The Conjuring", year: 2013, why: "Warren case haunting." },
        ],
      }),
      searchCandidate: async (title) => catalogByTitle[title] ?? null,
      discoverFallback: async (filters) => {
        capturedDiscoverFilters = filters;
        return [
          makeMovie({
            id: 8643,
            title: "The Exorcism of Emily Rose",
            releaseYear: 2005,
            genres: ["Horror", "Drama"],
            genreIds: [27, 18],
            keywordIds: [9672, 2626],
            keywords: ["based on true story", "exorcism"],
            overview: "A lawyer defends a priest after an exorcism based on real events.",
          }),
          makeMovie({
            id: 441715,
            title: "Verónica",
            releaseYear: 2017,
            genres: ["Horror"],
            genreIds: [27],
            keywordIds: [9672],
            keywords: ["based on true story"],
            overview: "In 1991 Madrid, a teen girl faces a dark presence after a Ouija session.",
          }),
        ];
      },
      enrichMovies: async (movies) => movies,
    },
  });

  assert.equal(result.ok, true);
  assert.ok(capturedDiscoverFilters !== null);
  const filtersUsed = capturedDiscoverFilters as {
    based_on_true_story?: boolean;
    keyword_ids?: number[];
  };
  assert.equal(filtersUsed.based_on_true_story, true);
  assert.ok((filtersUsed.keyword_ids ?? []).includes(9672));

  if (result.ok) {
    assert.equal(result.verifiedFromAiCount, 1);
    assert.equal(result.backfilledCount, 2);
    assert.deepEqual(
      result.recommendations.map((m) => m.title),
      ["The Conjuring", "The Exorcism of Emily Rose", "Verónica"]
    );
  }
});
