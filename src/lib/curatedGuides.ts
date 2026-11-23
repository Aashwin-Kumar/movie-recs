import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import {
  dedupeMoviesAcrossSections,
  fetchCuratedGuideList,
  fetchCuratedMoviesByIds,
} from "@/lib/tmdb";
import type { MoodId, MovieRecord } from "@/types/movie";

export type CuratedPageKey = "mood" | "hidden-gems" | "recent" | "action";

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

  // Recent (2025-2026): Modern Crowd-Pleasers, Sci-Fi & Adventures
  687163:
    "Inventive, big-hearted deep-space sci-fi survival adventure with sharp humor and genuine wonder.",
  1368337:
    "Sweeping, big-screen mythic epic built for immersive spectacle and grand adventure.",
  969681:
    "Energetic, crowd-pleasing superhero chapter packed with fresh momentum and heart.",
  1419406:
    "Slick, critically praised Hong Kong crime-action thriller with razor-sharp set pieces.",
  1087192:
    "Soaring live-action fantasy adventure with real emotional warmth and big-screen craft.",
  1375646:
    "Gripping South Korean sci-fi thriller that delivers relentless modern tension.",

  // Recent (2025-2026): Acclaimed Modern Dramas
  858024:
    "Deeply moving, richly crafted drama about love, loss, and the stories that outlive us.",
  1208348:
    "Warm, quietly funny, and unexpectedly tender Tokyo-set drama about human connection.",
  1330021:
    "Heartfelt, offbeat drama blending gentle charm, grief, and an unlikely friendship.",
  1317149:
    "Inspiring, fiercely human British biographical drama packed with grit and warmth.",
  1356670:
    "Taut, empathetic Swiss drama that plays with the gripping urgency of a thriller.",
  936075:
    "Ambitious, electric musical biopic capturing the artistry and intensity of a pop icon.",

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
      heading: "New Crowd-Pleasers, Sci-Fi & Adventures (2025-2026)",
      description:
        "Fresh 2025 and 2026 releases bringing big energy, bold sci-fi, and unforgettable world-building to your screen.",
      limit: 6,
      // Project Hail Mary (2026), The Odyssey (2026), Spider-Man: Brand New Day (2026), The Shadow's Edge (2025), How to Train Your Dragon (2025), Colony (2026)
      pinnedTmdbIds: [687163, 1368337, 969681, 1419406, 1087192, 1375646],
      fallback: fallbackRecent.slice(0, 8),
      buildWhyWatch: (m) =>
        BESPOKE_WHY_WATCH[m.id] ??
        `A standout ${m.releaseYear} release combining ${m.genres
          .slice(0, 2)
          .join(" and ")
          .toLowerCase()} with modern pacing.`,
    },
    {
      page: "recent",
      id: "acclaimed-2020s-dramas",
      heading: "Acclaimed New Dramas (2025-2026)",
      description:
        "Thoughtful, deeply human recent films from 2025 and 2026 that stay with you long after the credits roll.",
      limit: 6,
      // Hamnet (2025), Rental Family (2025), Remarkably Bright Creatures (2026), I Swear (2025), Late Shift (2025), Michael (2026)
      pinnedTmdbIds: [858024, 1208348, 1330021, 1317149, 1356670, 936075],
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
  ];
}

/**
 * Fetches and globally deduplicates movies across ALL 4 curated guide pages
 * so no movie ever repeats on the same page OR across different curated pages.
 */
export async function getCuratedGuideSectionsForPage(
  page: CuratedPageKey
): Promise<CuratedSectionData[]> {
  const specs = buildSectionSpecs();

  const rawPools = await Promise.all(
    specs.map(async (spec) => {
      const movies = spec.pinnedTmdbIds
        ? await fetchCuratedMoviesByIds(spec.pinnedTmdbIds, spec.fallback)
        : await fetchCuratedGuideList(spec.tmdbParams ?? {}, 20, spec.fallback);
      return { movies, limit: spec.limit };
    })
  );

  // One global pass across all 4 pages guarantees 0 duplicates site-wide
  const globallyUniquePools = dedupeMoviesAcrossSections(rawPools);

  return specs
    .map((spec, idx) => ({
      spec,
      movies: globallyUniquePools[idx] ?? [],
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
