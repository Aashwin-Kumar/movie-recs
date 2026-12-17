import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import {
  dedupeMoviesAcrossSections,
  fetchCuratedGuideList,
  fetchCuratedMoviesByIds,
} from "@/lib/tmdb";
import type { MoodId, MovieRecord } from "@/types/movie";

export type CuratedPageKey =
  | "mood"
  | "hidden-gems"
  | "recent"
  | "action"
  | "under-90"
  | "thrillers-under-100"
  | "true-story-horror"
  | "date-night";

export interface CuratedSectionData {
  id: string;
  heading: string;
  description: string;
  picks: Array<{
    movie: MovieRecord;
    whyWatch: string;
  }>;
}

interface RawSectionSpec {
  page: CuratedPageKey;
  id: string;
  heading: string;
  description: string;
  limit: number;
  pinnedTmdbIds?: number[];
  tmdbParams?: Record<string, string>;
  fallback: MovieRecord[];
  buildWhyWatch: (movie: MovieRecord) => string;
}

function fallbackForMood(mood: MoodId, limit = 6): MovieRecord[] {
  return FALLBACK_MOVIES.filter((m) => m.moods?.[0] === mood).slice(0, limit);
}

const BESPOKE_WHY_WATCH: Record<number, string> = {
  // Hidden Gems: Mind-Bending & Suspenseful
  220289:
    "Low-budget dinner-party sci-fi puzzle that outsmarts almost every big-studio thriller.",
  411088:
    "Razor-sharp Spanish locked-room mystery packed with relentless, earned plot reversals.",
  188166:
    "Stripped-down, nerve-shredding revenge thriller where every mistake feels dangerously real.",
  290098:
    "Park Chan-wook's sumptuous, triple-crossed psychological heist masterpiece.",
  14139:
    "Tight, ingeniously constructed Spanish time-loop thriller with zero wasted minutes.",
  491584:
    "Hypnotic, slow-burn South Korean mystery that lingers in your head for weeks.",

  // Hidden Gems: Offbeat Comedies & Acclaimed Indie Dramas
  371645:
    "Warm, absurdly funny New Zealand bushland adventure with genuine heart.",
  2056:
    "Quietly hilarious, deeply human indie gem about three lonely misfits finding friendship.",
  414453:
    "Visually stunning, soothing modern drama about architecture, grief, and honest conversation.",
  664300:
    "Chaotic, anxiety-fueled dark comedy played with the white-knuckle tension of a thriller.",
  580175:
    "Mads Mikkelsen leads a darkly funny, unexpectedly moving Danish story of midlife renewal.",
  369557:
    "Joyful, soundtrack-packed 1980s Dublin coming-of-age sleeper hit.",

  // Recent: Acclaimed Modern 2020s Dramas (hand-picked)
  666277:
    "Tender, devastatingly quiet romance about fate, timing, and the lives we do not live.",
  915935:
    "Gripping French courtroom drama that turns a marriage into a riveting forensic puzzle.",
  965150:
    "Sun-drenched, quietly shattering memory piece that hits harder the longer you think about it.",
  502033:
    "Visceral, Oscar-winning portrait of identity and resilience with unforgettable sound design.",
  660120:
    "Sharp, deeply relatable Norwegian portrait of modern love and quarter-life uncertainty.",
  758866:
    "Patient, richly rewarding Japanese masterpiece about grief, art, and quiet connection.",

  // Action: High-Octane Standouts
  76341:
    "Pure two-hour practical-stunt adrenaline and one of the greatest action films ever shot.",
  579974:
    "Maximalist, wildly inventive Indian action epic bursting with jaw-dropping set pieces.",
  137113:
    "Razor-sharp sci-fi action loop with killer pacing and genuinely funny banter.",
  339403:
    "Precision-choreographed getaway thriller where every gunshot and gear shift hits the beat.",
  949:
    "Michael Mann's operatic, street-level heist classic featuring cinema's most iconic shootout.",
  207703:
    "Cheeky, hyper-stylized spy action packed with outrageous, kinetic choreography.",

  // Action: Gritty & Under-the-Radar Action Thrillers
  94329:
    "Relentless, bone-crunching Indonesian martial arts masterpiece set inside one locked tower.",
  500664:
    "Lean, cyberpunk revenge thriller with inventive camera work and a wicked final twist.",
  313922:
    "Brutal, claustrophobic survival thriller with punk-rock urgency and zero plot armor.",
  51608:
    "Sleek, emotionally charged Korean action thriller with unforgettable close-quarters fights.",
  49049:
    "Lean, neon-gritty sci-fi raid that trims every ounce of fat for pure momentum.",
  104:
    "Kinetic, techno-fueled German classic that still feels faster and fresher than modern thrillers.",

  // Under 90 Minutes
  210479:
    "One car, Tom Hardy, and 85 minutes of steadily escalating real-time tension.",
  8329:
    "Relentless 78-minute Spanish found-footage horror that starts hot and never blinks.",
  1817:
    "High-concept 81-minute bottle thriller trapped inside a single Manhattan phone booth.",
  447332:
    "Lean, razor-sharp 90-minute creature thriller built on near-total silence.",
  80:
    "Eighty minutes of sunlit, bittersweet Parisian conversation that lingers for days.",
  587792:
    "Inventive, heartfelt time-loop rom-com that wraps up cleanly in 90 minutes.",
  235:
    "Classic, deeply human 89-minute coming-of-age journey with zero wasted scenes.",
  10315:
    "Droll, tactile stop-motion caper packed with Wes Anderson's sharpest wit in 87 minutes.",
  8392:
    "Pure, gentle 86-minute Studio Ghibli magic for zero-stress nighttime comfort.",
  862:
    "Air-tight 81-minute Pixar classic where every joke and plot beat still lands.",

  // Thrillers Under 100 Minutes
  300669:
    "Lean, breathless 88-minute home-invasion thriller built around complete silence.",
  376570:
    "Ingenious 82-minute cat-and-mouse siege starring a deaf writer defending her cabin.",
  511987:
    "Focused, practical 87-minute hurricane-flood survival horror with zero bloat.",
  567609:
    "Wickedly fun 95-minute gothic wedding-night survival thriller with bite.",
  26388:
    "White-knuckle 95-minute claustrophobic survival puzzle starring Ryan Reynolds.",
  45612:
    "Crisp 93-minute sci-fi train puzzle that keeps tightening its clock.",
  486947:
    "Minimalist 85-minute Danish 911-dispatch thriller driven purely by voice and dread.",
  546121:
    "Taut 90-minute maternal thriller with Sarah Paulson turning every screw smoothly.",
  489999:
    "Clever, fast-moving 102-minute screen-life mystery full of sharp misdirection.",

  // True-Story Horror
  138843:
    "Based on the Perron family case files — old-school haunted-house craft executed cleanly.",
  8643:
    "Inspired by the Anneliese Michel trial, blending courtroom drama with sobering terror.",
  11013:
    "Eerie mystery rooted in the 1960s Point Pleasant sightings, heavier on dread than cheap jumps.",
  49017:
    "Atmospheric Vatican exorcism study inspired by documented training cases.",
  16991:
    "Disturbing 1982 poltergeist case study inspired by the real Doris Bither haunting.",
  184346:
    "Dark urban supernatural thriller loosely drawn from NYPD Sergeant Ralph Sarchie's memoirs.",
  1949:
    "David Fincher's obsessive, chilling chronicle of the real Northern California Zodiac investigation.",
  11423:
    "Bong Joon-ho's haunting, unforgettable masterpiece based on South Korea's Hwaseong murders.",
  83:
    "Nerve-shredding 79-minute survival nightmare inspired by Tom and Eileen Lonergan's disappearance.",
  9885:
    "Sun-bleached Outback terror loosely rooted in real Australian backpacker crimes.",
  291081:
    "Raw wilderness survival horror drawn from the true 2005 Missinaibi bear attack.",
  65759:
    "Bleak, haunting true-crime horror examining the real 1990s Snowtown case.",

  // Date Night Movies Neither Has Seen
  122906:
    "Warm, funny, surprisingly emotional British time-travel romance that sparks great post-watch talks.",
  416477:
    "Sharp, heartfelt true-story comedy about modern love, family expectations, and resilience.",
  921636:
    "Vibrant, witty 82-minute South London walk-and-talk rom-com with effortless chemistry.",
  76:
    "Timeless Vienna overnight romance fueled by honest conversation and quiet magic.",
  212778:
    "Feel-good, zero-cynicism culinary road movie guaranteed to leave both of you hungry and smiling.",
  50646:
    "Crisp, rewatchable romantic comedy anchored by a stellar ensemble twist.",
  445571:
    "Genuinely funny, fast-paced suburban mystery-comedy that outshines modern studio comedies.",
  546554:
    "Breezy, endlessly entertaining whodunit puzzle that makes couples guess together.",
  329865:
    "Smart, deeply moving sci-fi mystery that sparks an instant hour-long conversation afterward.",
  1124:
    "Dual-magician obsession thriller filled with clues you'll want to dissect right away.",
  313369:
    "Lush, bittersweet musical romance with electric chemistry and an unforgettable finale.",
  116745:
    "Sunlit, uplifting visual adventure about trading routine for real-world wonder.",
};

function buildSectionSpecs(): RawSectionSpec[] {
  const fallbackGems = FALLBACK_MOVIES.filter(
    (m) => m.discoveryTier === "hidden-gems"
  );
  const fallbackTenseGems = fallbackGems
    .filter((m) =>
      m.moods?.some(
        (mood) =>
          mood === "mind-bending" || mood === "suspenseful" || mood === "action"
      )
    )
    .slice(0, 6);
  const fallbackWarmGems = fallbackGems
    .filter((m) => !fallbackTenseGems.some((p) => p.id === m.id))
    .slice(0, 6);

  const fallbackRecent = FALLBACK_MOVIES.filter(
    (m) => m.releaseYear >= 2020
  ).sort((a, b) => b.releaseYear - a.releaseYear);
  const fallbackAction = FALLBACK_MOVIES.filter((m) => m.genreIds.includes(28));
  const fallbackShort = FALLBACK_MOVIES.filter(
    (m) => typeof m.runtime === "number" && m.runtime > 0 && m.runtime <= 100
  );
  const fallbackHorror = FALLBACK_MOVIES.filter((m) => m.genreIds.includes(27) || m.genreIds.includes(80));
  const fallbackDateNight = FALLBACK_MOVIES.filter(
    (m) => m.genreIds.includes(35) || m.genreIds.includes(10749) || m.genreIds.includes(9648)
  );

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const oneYearAgo = new Date(now);
  oneYearAgo.setFullYear(now.getFullYear() - 1);
  const oneYearAgoIso = oneYearAgo.toISOString().slice(0, 10);

  return [
    // =========================================================
    // PAGE 1: /mood-movie-recommendations
    // =========================================================
    {
      page: "mood",
      id: "funny",
      heading: "Funny Movies for Easy Laughs",
      description:
        "Sharp comedies and witty crowd-pleasers when you want to unwind without heavy drama.",
      limit: 3,
      // The 40-Year-Old Virgin (2005), Pineapple Express (2008), Yes Man (2008)
      pinnedTmdbIds: [6957, 10189, 10201],
      fallback: fallbackForMood("funny", 6),
      buildWhyWatch: (m) =>
        `Delivers crisp comedic timing and zero-stress energy (${m.genres
          .slice(0, 2)
          .join(" / ")}).`,
    },
    {
      page: "mood",
      id: "feel-good",
      heading: "Feel-Good Films That Lift Your Spirits",
      description:
        "Warm, uplifting stories with heart, ideal for solo comfort viewing or family movie night.",
      limit: 3,
      tmdbParams: {
        with_genres: "35,18",
        without_genres: "16,27,53",
        sort_by: "vote_average.desc",
        "vote_count.gte": "1200",
      },
      fallback: fallbackForMood("feel-good", 6),
      buildWhyWatch: (m) =>
        `Leaves you smiling with genuine warmth and charm (${m.genres
          .slice(0, 2)
          .join(" / ")}).`,
    },
    {
      page: "mood",
      id: "mind-bending",
      heading: "Mind-Bending Movies With Smart Twists",
      description:
        "Clever sci-fi and puzzle-box mysteries that reward close attention and spark late-night debates.",
      limit: 3,
      // The Score (2001), The Prestige (2006), Memento (2000)
      pinnedTmdbIds: [11371, 1124, 77],
      fallback: fallbackForMood("mind-bending", 6),
      buildWhyWatch: (m) =>
        `Built around an inventive concept that keeps you guessing (${m.genres
          .slice(0, 2)
          .join(" / ")}).`,
    },
    {
      page: "mood",
      id: "suspenseful",
      heading: "Suspenseful & Gripping Mysteries",
      description:
        "Slow-burn tension, razor-sharp whodunits, and edge-of-your-seat thrillers.",
      limit: 3,
      // Primal Fear (1996), Where the Crawdads Sing (2022), The Sixth Sense (1999)
      pinnedTmdbIds: [1592, 682507, 745],
      fallback: fallbackForMood("suspenseful", 6),
      buildWhyWatch: (m) =>
        `Tightly paced suspense that holds your attention from scene one (${m.genres
          .slice(0, 2)
          .join(" / ")}).`,
    },
    {
      page: "mood",
      id: "relaxing",
      heading: "Relaxing, Cozy Movies to Unwind With",
      description:
        "Gentle pacing, rich atmosphere, and low-stakes storytelling for a calm evening.",
      limit: 3,
      tmdbParams: {
        with_genres: "10751,14",
        without_genres: "27,53,10752",
        sort_by: "vote_average.desc",
        "vote_count.gte": "800",
      },
      fallback: fallbackForMood("relaxing", 6),
      buildWhyWatch: (m) =>
        `Unwinds the pace with soothing visuals and gentle storytelling (${m.genres
          .slice(0, 2)
          .join(" / ")}).`,
    },

    // =========================================================
    // PAGE 2: /hidden-gem-movies
    // =========================================================
    {
      page: "hidden-gems",
      id: "clever-and-tense-gems",
      heading: "Mind-Bending & Suspenseful Hidden Gems",
      description:
        "Tightly crafted sci-fi puzzles, international thrillers, and gripping mysteries that punch far above their mainstream profile.",
      limit: 6,
      // Coherence, The Invisible Guest, Blue Ruin, The Handmaiden, Timecrimes, Burning
      pinnedTmdbIds: [220289, 411088, 188166, 290098, 14139, 491584],
      fallback: fallbackTenseGems,
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        `An under-the-radar ${
          m.genres[0]?.toLowerCase() ?? "cinema"
        } standout with sharp craft and memorable payoff.`,
    },
    {
      page: "hidden-gems",
      id: "heartfelt-and-offbeat-gems",
      heading: "Offbeat Comedies & Acclaimed Indie Dramas",
      description:
        "Original voices, heartfelt sleeper favourites, and character-driven stories beyond typical streaming homepages.",
      limit: 6,
      // Hunt for the Wilderpeople, The Station Agent, Columbus, Shiva Baby, Another Round, Sing Street
      pinnedTmdbIds: [371645, 2056, 414453, 664300, 580175, 369557],
      fallback: fallbackWarmGems,
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        `A distinctive sleeper pick blending ${m.genres
          .slice(0, 2)
          .join(" and ")
          .toLowerCase()} with real personality.`,
    },

    // =========================================================
    // PAGE 3: /recent-movie-recommendations
    // =========================================================
    {
      page: "recent",
      id: "standout-2020s-entertainment",
      heading: "Latest Standout Releases",
      description:
        "Auto-updated from live releases over the past 12 months, highlighting the highest-rated new crowd-pleasers, sci-fi, and thrillers.",
      limit: 6,
      tmdbParams: {
        "primary_release_date.gte": oneYearAgoIso,
        "primary_release_date.lte": todayIso,
        without_genres: "16,99",
        sort_by: "popularity.desc",
        "vote_count.gte": "250",
        "vote_average.gte": "7.0",
      },
      fallback: fallbackRecent.slice(0, 8),
      buildWhyWatch: (m) =>
        `A standout ${m.releaseYear} release combining ${m.genres
          .slice(0, 2)
          .join(" and ")
          .toLowerCase()} with strong audience reception.`,
    },
    {
      page: "recent",
      id: "acclaimed-2020s-dramas",
      heading: "Acclaimed Modern 2020s Dramas",
      description:
        "Hand-picked, deeply human films from the 2020s that stay with you long after the credits roll.",
      limit: 6,
      // Past Lives (2023), Anatomy of a Fall (2023), Aftersun (2022), Sound of Metal (2020), The Worst Person in the World (2021), Drive My Car (2021)
      pinnedTmdbIds: [666277, 915935, 965150, 502033, 660120, 758866],
      fallback: fallbackRecent.slice(6, 16),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        `One of the most resonant ${m.releaseYear} films for an attentive, emotionally rich watch.`,
    },

    // =========================================================
    // PAGE 4: /action-movie-recommendations
    // =========================================================
    {
      page: "action",
      id: "essential-modern-action",
      heading: "High-Octane Action Standouts",
      description:
        "Kinetic chases, inventive set pieces, and big-screen momentum that never let the energy dip.",
      limit: 6,
      // Mad Max: Fury Road, RRR, Edge of Tomorrow, Baby Driver, Heat, Kingsman: The Secret Service
      pinnedTmdbIds: [76341, 579974, 137113, 339403, 949, 207703],
      fallback: fallbackAction.slice(0, 10),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        `Pairs relentless ${m.genres
          .slice(0, 2)
          .join(" / ")
          .toLowerCase()} momentum with crisp visual craft.`,
    },
    {
      page: "action",
      id: "under-the-radar-action",
      heading: "Gritty & Under-the-Radar Action Thrillers",
      description:
        "Lean, hard-hitting action cinema prized by genre fans for choreography, tension, and pace.",
      limit: 6,
      // The Raid, Upgrade, Green Room, The Man from Nowhere, Dredd, Run Lola Run
      pinnedTmdbIds: [94329, 500664, 313922, 51608, 49049, 104],
      fallback: fallbackAction.slice(6, 16),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "A fiercely paced action-thriller pick for viewers who want pure kinetic intensity.",
    },

    // =========================================================
    // PAGE 5: /movies-under-90-minutes
    // =========================================================
    {
      page: "under-90",
      id: "tight-thrillers-under-90",
      heading: "Tight Thrillers & Sci-Fi Under 90 Minutes",
      description:
        "Zero slow build-up — lean suspense and clever high-concept hooks that finish cleanly before midnight.",
      limit: 6,
      pinnedTmdbIds: [104, 220289, 210479, 8329, 1817, 447332],
      fallback: fallbackShort.slice(0, 8),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        `Delivers taut ${m.genres.slice(0, 2).join(" / ").toLowerCase()} tension without wasting a minute.`,
    },
    {
      page: "under-90",
      id: "feel-good-and-comedy-under-90",
      heading: "Breezy Comedies, Romance & Gems Under 90 Minutes",
      description:
        "Smart, warm, self-contained movies when you want a satisfying night watch without a 2.5-hour commitment.",
      limit: 6,
      pinnedTmdbIds: [80, 587792, 235, 10315, 8392, 862],
      fallback: fallbackShort.slice(4, 12),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "Complete storytelling and genuine warmth wrapped inside a tight 90-minute runtime.",
    },

    // =========================================================
    // PAGE 6: /thrillers-under-100-minutes
    // =========================================================
    {
      page: "thrillers-under-100",
      id: "relentless-survival-thrillers",
      heading: "Relentless Survival Thrillers Under 100 Minutes",
      description:
        "White-knuckle siege and survival movies that cut every ounce of exposition for pure forward drive.",
      limit: 6,
      pinnedTmdbIds: [313922, 300669, 376570, 511987, 567609, 26388],
      fallback: fallbackShort.slice(0, 8),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "High-urgency survival tension engineered to keep your eyes off your phone.",
    },
    {
      page: "thrillers-under-100",
      id: "sharp-mysteries-under-100",
      heading: "Sharp Mysteries & Mind-Benders Under 100 Minutes",
      description:
        "Tightly plotted crime, time-loop, and real-time puzzles you can start late and still finish tonight.",
      limit: 6,
      pinnedTmdbIds: [188166, 14139, 45612, 486947, 546121, 489999],
      fallback: fallbackShort.slice(4, 12),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "Compact, smartly constructed suspense with zero bloated subplots.",
    },

    // =========================================================
    // PAGE 7: /horror-movies-based-on-true-stories
    // =========================================================
    {
      page: "true-story-horror",
      id: "verified-hauntings-and-exorcisms",
      heading: "Hauntings & Cases Inspired by Real Investigations",
      description:
        "Supernatural horror rooted in documented case files — excluding fictional mockumentary hoaxes.",
      limit: 6,
      pinnedTmdbIds: [138843, 8643, 11013, 49017, 16991, 184346],
      fallback: fallbackHorror.slice(0, 8),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "Chilling case-file horror inspired by real paranormal investigations.",
    },
    {
      page: "true-story-horror",
      id: "real-life-crime-and-survival-terror",
      heading: "True-Crime & Real Survival Terror",
      description:
        "Grounded real-world nightmares and obsessive investigations where reality itself is scarier than fiction.",
      limit: 6,
      pinnedTmdbIds: [1949, 11423, 83, 9885, 291081, 65759],
      fallback: fallbackHorror.slice(4, 12),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "Harrowing true-case dread anchored in verified real events.",
    },

    // =========================================================
    // PAGE 8: /date-night-movies-neither-has-seen
    // =========================================================
    {
      page: "date-night",
      id: "smart-romcoms-and-feel-good",
      heading: "Smart Rom-Coms & Feel-Good Picks Beyond the Obvious",
      description:
        "Charismatic, genuinely funny date-night favorites that skip stale cliches.",
      limit: 6,
      pinnedTmdbIds: [122906, 416477, 921636, 76, 212778, 50646],
      fallback: fallbackDateNight.slice(0, 8),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "Smart, crowd-pleasing chemistry that makes agreeing on one pick easy.",
    },
    {
      page: "date-night",
      id: "conversation-starter-thrillers-and-mysteries",
      heading: "Date-Night Thrillers & Whodunits to Debrief Together",
      description:
        "Fun puzzles, mystery comedies, and gripping stories built to spark a debate on the couch afterward.",
      limit: 6,
      pinnedTmdbIds: [445571, 546554, 329865, 1124, 313369, 116745],
      fallback: fallbackDateNight.slice(4, 12),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        "Engaging two-person viewing designed to start an instant conversation when credits roll.",
    },
  ];
}

const CORE_DEDUPED_PAGES = new Set<CuratedPageKey>([
  "mood",
  "hidden-gems",
  "recent",
  "action",
]);

/**
 * Fetches curated guide sections and guarantees zero duplicate movies across sections.
 * Core 4 guides deduplicate globally together; specialized P1 decision guides deduplicate within their own page.
 */
export async function getCuratedGuideSectionsForPage(
  page: CuratedPageKey
): Promise<CuratedSectionData[]> {
  const allSpecs = buildSectionSpecs();
  const targetSpecs = CORE_DEDUPED_PAGES.has(page)
    ? allSpecs.filter((spec) => CORE_DEDUPED_PAGES.has(spec.page))
    : allSpecs.filter((spec) => spec.page === page);

  const rawPools = await Promise.all(
    targetSpecs.map(async (spec) => {
      const movies = spec.pinnedTmdbIds
        ? await fetchCuratedMoviesByIds(spec.pinnedTmdbIds, spec.fallback)
        : await fetchCuratedGuideList(spec.tmdbParams ?? {}, 20, spec.fallback);
      return { movies, limit: spec.limit };
    })
  );

  const dedupedPools = dedupeMoviesAcrossSections(rawPools);

  return targetSpecs
    .map((spec, idx) => ({
      spec,
      movies: dedupedPools[idx] ?? [],
    }))
    .filter(({ spec }) => spec.page === page)
    .map(({ spec, movies }) => ({
      id: spec.id,
      heading: spec.heading,
      description: spec.description,
      picks: movies.map((movie) => ({
        movie,
        whyWatch: spec.buildWhyWatch(movie),
      })),
    }));
}
