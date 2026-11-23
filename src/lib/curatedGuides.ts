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

  // Recent (2020s): Modern Crowd-Pleasers, Sci-Fi & Adventures
  587792:
    "Smart, endlessly rewatchable sci-fi rom-com that reinvents the time-loop formula.",
  840430:
    "Instant modern classic blending dry wit, snowy 1970s nostalgia, and genuine warmth.",
  718930:
    "Neon-soaked, hyper-kinetic action comedy aboard a Japanese bullet train.",
  493529:
    "Surprisingly witty, big-hearted fantasy heist that plays like a classic adventure romp.",
  940721:
    "Sweeping, emotionally grounded monster spectacle that put big-budget blockbusters on notice.",
  746036:
    "Breezy, practical-stunt-powered action rom-com built purely for a fun night in.",

  // Recent (2020s): Acclaimed Modern Dramas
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
      heading: "Modern Crowd-Pleasers, Sci-Fi & Adventures",
      description:
        "Fresh 2020s releases bringing big energy, sharp humour, and unforgettable world-building to your screen.",
      limit: 6,
      // Palm Springs, The Holdovers, Bullet Train, D&D: Honor Among Thieves, Godzilla Minus One, The Fall Guy
      pinnedTmdbIds: [587792, 840430, 718930, 493529, 940721, 746036],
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
      heading: "Acclaimed Modern Dramas",
      description:
        "Thoughtful, deeply human contemporary films that stay with you long after the credits roll.",
      limit: 6,
      // Past Lives, Anatomy of a Fall, Aftersun, Sound of Metal, The Worst Person in the World, Drive My Car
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
