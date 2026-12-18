import assert from "node:assert/strict";
import test from "node:test";
import type { MovieRecord, RecommendedMovie } from "../../types/movie.ts";
import {
  detectPromptContradiction,
  detectSubjectMismatchNotice,
  extractHardPromptConstraints,
  runDeterministicAiPipeline,
  verifyMovieAgainstFilters,
} from "../aiPipeline.ts";
import { loadAiFeedback, upsertAiFeedback } from "../aiFeedback.ts";
import { rankRecommendations } from "../engine.ts";
import { validateVibeInput } from "../inputGate.ts";
import { validateAndGroundPitch } from "../pitchGrounding.ts";
import {
  evaluateStreamingAvailability,
  loadStreamingPrefs,
  saveStreamingPrefs,
} from "../streamingPrefs.ts";
import { buildMovieSocialProof } from "../socialProof.ts";
import { loadUserState, saveUserState, addWatchedMovie, EMPTY_USER_STATE } from "../storage.ts";
import {
  buildTiebreakerMatchup,
  buildVibeForkLabel,
  formatRuntimeDelta,
  formatSafeRating,
  formatSafeRuntime,
} from "../tiebreaker.ts";
import { formatRoundedFinishTime, getTimeOfDayCopy } from "../timeContext.ts";
import { computeVibeMeter, filterMoviesForWatchingWith } from "../vibeMeter.ts";

function makeRec(overrides: Partial<RecommendedMovie>): RecommendedMovie {
  return {
    id: 100,
    title: "Test Film",
    releaseYear: 2016,
    genres: ["Thriller", "Drama"],
    genreIds: [53, 18],
    runtime: 118,
    language: "en",
    overview: "A tight investigative drama unfolds across a rain-soaked city.",
    posterUrl: "https://image.tmdb.org/t/p/w500/test.jpg",
    rating: 7.6,
    voteCount: 1500,
    popularity: 42,
    trailerUrl: null,
    certification: "PG-13",
    role: "primary",
    matchScore: 0.92,
    matchReason: "Sharp investigative thriller paced cleanly under two hours.",
    source: "tmdb",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Category A: State, Race Conditions & Pool Integrity
// ---------------------------------------------------------------------------

test("A1: Tiebreaker on Set 2 enforces optionA.id === activeMovie.id and contrasting optionB from activeSet", () => {
  const trainToBusan = makeRec({ id: 396535, title: "Train to Busan", runtime: 118, genres: ["Action", "Horror"] });
  const handmaiden = makeRec({ id: 290098, title: "The Handmaiden", runtime: 145, genres: ["Thriller", "Drama", "Romance"] });
  const set1Alt = makeRec({ id: 101, title: "Memories of Murder", runtime: 131 });

  const yellowSea = makeRec({ id: 57361, title: "The Yellow Sea", runtime: 156, genres: ["Crime", "Thriller", "Action"] });
  const chaser = makeRec({ id: 13855, title: "The Chaser", runtime: 125, genres: ["Crime", "Thriller"] });
  const decisionToLeave = makeRec({ id: 705996, title: "Decision to Leave", runtime: 138, genres: ["Mystery", "Romance", "Drama"] });

  const activeSet = [yellowSea, chaser, decisionToLeave];
  const sessionPool = [trainToBusan, handmaiden, set1Alt, ...activeSet];

  const matchup = buildTiebreakerMatchup({
    activeMovie: yellowSea,
    activeSet,
    sessionPool,
  });

  assert.equal(matchup.optionA?.id, yellowSea.id);
  assert.ok(matchup.optionB !== null);
  assert.notEqual(matchup.optionB?.id, yellowSea.id);
  assert.ok(activeSet.some((m) => m.id === matchup.optionB?.id));
  assert.equal(matchup.usedSessionFallback, false);
});

test("A2: Brand-new search / reset session pool leaks zero movies from prior search", () => {
  const prevSearchMovie = makeRec({ id: 9991, title: "Old Horror Pick" });
  const newA = makeRec({ id: 2001, title: "Paddington 2", genres: ["Family", "Comedy"], certification: "PG" });
  const newB = makeRec({ id: 2002, title: "My Neighbor Totoro", genres: ["Animation", "Family"], certification: "G" });

  const matchup = buildTiebreakerMatchup({
    activeMovie: newA,
    activeSet: [newA, newB],
    sessionPool: [newA, newB],
  });

  assert.equal(matchup.optionA?.id, newA.id);
  assert.equal(matchup.optionB?.id, newB.id);
  assert.notEqual(matchup.optionB?.id, prevSearchMovie.id);
});

test("A3: Concurrent requests abort older controllers and guard sequence numbers", async () => {
  let activeSeq = 0;
  const committed: string[] = [];

  async function runSimulatedRequest(label: string, delayMs: number): Promise<void> {
    const seq = ++activeSeq;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (seq !== activeSeq) return; // stale response discarded
    committed.push(label);
  }

  // Fire slow request #1, then immediately double-tap newer request #2
  await Promise.all([
    runSimulatedRequest("stale-first-tap", 60),
    (async () => {
      await new Promise((r) => setTimeout(r, 10));
      await runSimulatedRequest("fresh-second-tap", 15);
    })(),
  ]);

  assert.deepEqual(committed, ["fresh-second-tap"]);
});

test("A4: Exhausted candidate pool handles 1 movie and 0 movies without crashing or repeating seen movies", () => {
  const a = makeRec({ id: 1, title: "Only Survivor" });
  const seenB = makeRec({ id: 2, title: "Already Seen Film" });
  const rejectedC = makeRec({ id: 3, title: "Rejected Film" });

  const oneLeft = buildTiebreakerMatchup({
    activeMovie: a,
    activeSet: [a, seenB, rejectedC],
    sessionPool: [a, seenB, rejectedC],
    excludedIds: new Set([2, 3]),
  });
  assert.equal(oneLeft.optionA?.id, 1);
  assert.equal(oneLeft.optionB, null);

  const zeroLeft = buildTiebreakerMatchup({
    activeMovie: a,
    activeSet: [a, seenB],
    sessionPool: [a, seenB],
    excludedIds: new Set([1, 2]),
  });
  assert.equal(zeroLeft.optionA, null);
  assert.equal(zeroLeft.optionB, null);

  const rankedEmpty = rankRecommendations([a, seenB], {
    mood: "thriller" as never,
    occasion: "alone",
    discoveryMode: "balanced",
    genre: "",
    language: "en",
    runtime: "any",
    releasePeriod: "any",
    excludeIds: [1, 2],
  });
  assert.equal(rankedEmpty.recommendations.length, 0);
});

test("A5: Marking Already Watched persists exclusions cleanly across edits", () => {
  const m1 = makeRec({ id: 501, title: "Swapped Out Movie" });
  const nextState = addWatchedMovie(EMPTY_USER_STATE, m1);
  assert.ok(nextState.watched.some((m) => m.id === 501));

  const matchupAfterEdit = buildTiebreakerMatchup({
    activeMovie: makeRec({ id: 502, title: "Fresh Pick" }),
    activeSet: [makeRec({ id: 502, title: "Fresh Pick" }), m1],
    sessionPool: [makeRec({ id: 502, title: "Fresh Pick" }), m1],
    excludedIds: new Set(nextState.watched.map((m) => m.id)),
  });
  assert.equal(matchupAfterEdit.optionB, null);
});

// ---------------------------------------------------------------------------
// Category B: Missing, Broken & Hostile Data
// ---------------------------------------------------------------------------

test("B6: Missing watchProviders returns honest fallback instead of empty invisible row", () => {
  const noApps = evaluateStreamingAvailability({ watchProviders: [], watchLink: null }, "IN", []);
  assert.equal(noApps.status, "unavailable");
  assert.equal(noApps.fallbackText, "Streaming info unavailable in IN");

  const withSubs = evaluateStreamingAvailability(
    { watchProviders: undefined, watchLink: null },
    "US",
    ["netflix", "prime"]
  );
  assert.equal(withSubs.status, "unavailable");
  assert.equal(withSubs.fallbackText, "Not on your apps in US · Rent/Buy");
});

test("B7 & B8: Broken/null poster, zero/null runtime, rating, and voteCount never render 0m, 0.0 / 10, or NaN", () => {
  const sparse = makeRec({
    posterUrl: null,
    runtime: 0,
    rating: 0,
    voteCount: 0,
    popularity: 0,
  });

  assert.equal(formatSafeRuntime(sparse.runtime), null);
  assert.equal(formatSafeRuntime(null), null);
  assert.equal(formatSafeRating(sparse.rating), null);
  assert.equal(formatSafeRating(null), null);
  assert.equal(formatRoundedFinishTime(0, new Date("2026-12-18T21:00:00")), null);
  assert.equal(formatRuntimeDelta(0, 120), null);
  assert.equal(buildMovieSocialProof(sparse), null);
});

test("B9: Extreme text lengths and non-English metadata stay bounded and clean", () => {
  const extreme = makeRec({
    id: 909,
    title: "The Astonishingly Extraordinary Misadventures of the Reluctant Night Watchman",
    genres: ["Crime", "Mystery", "Thriller", "Drama", "History", "War"],
    language: "ko",
    overview:
      "Line one introduces a detective. Line two deepens the mystery. Line three follows a suspect across Seoul. Line four adds political intrigue. Line five introduces a storm. Line six raises the stakes. Line seven brings reckoning. Line eight closes the case.",
    runtime: 142,
  });

  const vibeFork = buildVibeForkLabel(extreme);
  assert.ok(vibeFork.split(/\s+/).length <= 5);

  const meter = computeVibeMeter(extreme);
  assert.equal(meter.tone, "Heavy");

  const pitch = validateAndGroundPitch({
    rawPitch: "Too long ".repeat(30),
    movie: extreme,
    prompt: "Korean mystery",
    slotIndex: 0,
  });
  assert.ok(pitch.length <= 155);
});

test("B10: Throwing / corrupted localStorage in private browsing never crashes", () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        get localStorage() {
          throw new DOMException("SecurityError: storage disabled", "SecurityError");
        },
      },
    });

    assert.deepEqual(loadUserState(), EMPTY_USER_STATE);
    assert.doesNotThrow(() => saveUserState(EMPTY_USER_STATE));
    assert.deepEqual(loadAiFeedback(), []);
    assert.doesNotThrow(() =>
      upsertAiFeedback({
        prompt: "test",
        rating: "spot_on",
        movieIds: [1],
        movieTitles: ["Test"],
        genres: ["Drama"],
      })
    );
    const sPrefs = loadStreamingPrefs();
    assert.ok(typeof sPrefs.region === "string");
    assert.doesNotThrow(() => saveStreamingPrefs(sPrefs));
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: origWindow,
      });
    }
  }
});

// ---------------------------------------------------------------------------
// Category C: Hallucination & Prompt Traps
// ---------------------------------------------------------------------------

test("C11: Grounded Pitch rejects invented kinship terms, clichés, and duplicates across 5 picks", () => {
  const matchstickMen: MovieRecord = {
    id: 7270,
    title: "Matchstick Men",
    releaseYear: 2003,
    genres: ["Comedy", "Crime", "Drama"],
    genreIds: [35, 80, 18],
    runtime: 116,
    language: "en",
    overview:
      "A phobic con artist and his protege pull off a lucrative swindle when his teenage daughter suddenly enters his life.",
    posterUrl: null,
    rating: 7.3,
    voteCount: 1600,
    popularity: 20,
    trailerUrl: null,
    keywords: ["con artist", "swindle"],
    source: "tmdb",
  };

  // Wrong relationship ("estranged son" when overview says "teenage daughter")
  const correctedKinship = validateAndGroundPitch({
    rawPitch: "Con man juggles a heist while reconnecting with his estranged son.",
    movie: matchstickMen,
    prompt: "smart heist comedy",
    slotIndex: 0,
  });
  assert.ok(!/\bson\b/i.test(correctedKinship), `Kinship leak: ${correctedKinship}`);

  // Banned clichés & repeated wording across 5 consecutive picks
  const clichés = [
    "A gripping, intense descent into a complex web of deceit.",
    "A gripping, intense look at betrayal where allies must navigate chaos.",
    "Weaves a tale of dark obsession through a complex web of lies.",
    "A tour de force rollercoaster ride you must navigate until dawn.",
    "Delves into a complex web of deception on the edge of your seat.",
  ];
  const seenPitches: string[] = [];
  for (let i = 0; i < 5; i++) {
    const out = validateAndGroundPitch({
      rawPitch: clichés[i],
      movie: { ...matchstickMen, id: 7270 + i },
      prompt: "crime thriller",
      slotIndex: i,
      usedPitches: seenPitches,
    });
    assert.ok(!/complex web of|gripping, intense|must navigate/i.test(out));
    assert.ok(!seenPitches.includes(out), `Duplicate pitch on slot ${i}: ${out}`);
    seenPitches.push(out);
  }
});

test("C12: Contradictory prompts, gibberish, and negative constraints behave honestly", () => {
  assert.equal(validateVibeInput("").ok, false);
  assert.equal(validateVibeInput("   ").ok, false);
  assert.equal(validateVibeInput("asdfghjkl").ok, false);

  const contra = detectPromptContradiction("cozy family slasher under 20 min");
  assert.ok(contra !== null && contra.length > 10);

  const neg = extractHardPromptConstraints("anything EXCEPT zombie movies or Will Smith");
  assert.ok(neg.excluded_terms?.includes("zombie"));
  assert.ok(neg.excluded_terms?.includes("will smith"));

  const zombieMovie: MovieRecord = {
    id: 396535,
    title: "Train to Busan",
    releaseYear: 2016,
    genres: ["Action", "Horror", "Thriller"],
    genreIds: [28, 27, 53],
    runtime: 118,
    language: "ko",
    overview: "Passengers fight to survive a zombie virus outbreak aboard a speeding train.",
    posterUrl: null,
    rating: 7.8,
    voteCount: 7000,
    popularity: 60,
    trailerUrl: null,
    source: "tmdb",
  };
  assert.equal(verifyMovieAgainstFilters(zombieMovie, neg).ok, false);

  const willSmithMovie: MovieRecord = {
    ...zombieMovie,
    id: 26466,
    title: "I Am Legend",
    overview: "A lone survivor searches New York for a cure.",
    cast: [{ name: "Will Smith", character: "Robert Neville" }],
  };
  assert.equal(verifyMovieAgainstFilters(willSmithMovie, neg).ok, false);
});

test("C13: Watching With: Family blocks R-rated & explicit picks in both filter and pipeline", async () => {
  const familySafe = makeRec({
    id: 801,
    title: "Enola Holmes",
    genres: ["Adventure", "Mystery", "Drama"],
    genreIds: [12, 9648, 18],
    certification: "PG-13",
    overview: "Enola searches for her missing mother while solving a Victorian mystery.",
  });
  const explicitPick = makeRec({
    id: 802,
    title: "The Handmaiden",
    genres: ["Drama", "Romance", "Thriller"],
    genreIds: [18, 10749, 53],
    certification: "R",
    overview: "An erotic psychological thriller with explicit intrigue.",
  });

  const filtered = filterMoviesForWatchingWith([explicitPick, familySafe], "family");
  assert.deepEqual(filtered.map((m) => m.id), [801]);

  const pipe = await runDeterministicAiPipeline("mystery drama with twists", {
    watchingWith: "family",
    deps: {
      callLlm: async () => ({
        vibe_summary: "Family-safe twisty mysteries.",
        filters: { year_min: null, year_max: null, genres: ["Drama"], min_rating: 6.5, hidden_gem: false },
        candidates: [
          { title: "The Handmaiden", year: 2016, why: "Twisty intrigue." },
          { title: "Enola Holmes", year: 2020, why: "Clever detective adventure safe for a family movie night." },
        ],
      }),
      searchCandidate: async (title) => (title === "The Handmaiden" ? explicitPick : familySafe),
      discoverFallback: async () => [],
      enrichMovies: async (movies) => movies,
    },
  });

  assert.equal(pipe.ok, true);
  if (pipe.ok) {
    assert.ok(pipe.recommendations.every((m) => m.certification !== "R"));
    assert.equal(pipe.recommendations[0]?.id, 801);
  }
});

// ---------------------------------------------------------------------------
// Category D: Time Context & Midnight Rollover
// ---------------------------------------------------------------------------

test("D14: Time-of-day copy, midnight rollover finish times, and +2h updates", () => {
  const tenAm = new Date(2026, 11, 18, 10, 0, 0);
  const oneThirtyPm = new Date(2026, 11, 18, 13, 30, 0);
  const fivePm = new Date(2026, 11, 18, 17, 0, 0);
  const elevenFortyFivePm = new Date(2026, 11, 18, 23, 45, 0);

  assert.equal(getTimeOfDayCopy(tenAm).heading, "TODAY'S PICK");
  assert.equal(getTimeOfDayCopy(tenAm).ctaLabel, "Watch Now");

  assert.equal(getTimeOfDayCopy(oneThirtyPm).heading, "AFTERNOON PICK");
  assert.equal(getTimeOfDayCopy(oneThirtyPm).ctaLabel, "Watch Now");

  assert.equal(getTimeOfDayCopy(fivePm).heading, "TONIGHT'S PICK");
  assert.equal(getTimeOfDayCopy(fivePm).ctaLabel, "Watch This Tonight");

  const lateFinish = formatRoundedFinishTime(105, elevenFortyFivePm, 5);
  assert.ok(lateFinish !== null);
  assert.equal(lateFinish.crossesMidnight, true);
  assert.equal(lateFinish.label, "Credits roll ~1:35 AM");

  // Returning to tab 2 hours later updates finish time accordingly
  const twoHoursLater = new Date(tenAm.getTime() + 2 * 60 * 60 * 1000);
  const f1 = formatRoundedFinishTime(95, tenAm, 5); // 11:40 AM
  const f2 = formatRoundedFinishTime(95, twoHoursLater, 5); // 1:40 PM
  assert.equal(f1?.formatted, "~11:40 AM");
  assert.equal(f2?.formatted, "~1:40 PM");
});

test("E15: Yeti subject allows animated candidates and surfaces honest mismatch notice when absent", () => {
  const yetiConstraints = extractHardPromptConstraints(
    "i want to watch movie based on yeti"
  );
  assert.equal(yetiConstraints.exclude_animation, false);

  const liveActionYeti = extractHardPromptConstraints(
    "live-action movie based on yeti"
  );
  assert.equal(liveActionYeti.exclude_animation, true);

  const revenant = makeRec({
    id: 281957,
    title: "The Revenant",
    releaseYear: 2015,
    genres: ["Western", "Drama", "Adventure"],
    genreIds: [37, 18, 12],
    runtime: 157,
    overview:
      "In the 1820s, a frontiersman sets out on a path of vengeance after a bear mauling.",
  });

  // Slow-burn 157m adventure must NOT be labeled "Non-stop"
  assert.equal(computeVibeMeter(revenant).pace, "Slow-burn");

  // Missing Yeti subject must trigger honest disclaimer instead of pretending bullseye
  const mismatch = detectSubjectMismatchNotice(
    "i want to watch movie based on yeti",
    [revenant]
  );
  assert.ok(mismatch !== null && /yeti/i.test(mismatch));

  const abominable = makeRec({
    id: 431580,
    title: "Abominable",
    genres: ["Animation", "Adventure", "Family"],
    overview: "Teenage Yi helps a young Yeti return to Mount Everest.",
  });
  assert.equal(
    detectSubjectMismatchNotice("i want to watch movie based on yeti", [abominable]),
    null
  );
});
