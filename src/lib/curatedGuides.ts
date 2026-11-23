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
      tmdbParams: {
        with_genres: "53|9648|878",
        without_genres: "16",
        sort_by: "vote_average.desc",
        "vote_count.gte": "150",
        "vote_count.lte": "1800",
        "vote_average.gte": "7.4",
      },
      fallback: fallbackTenseGems,
      buildWhyWatch: (m) =>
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
      tmdbParams: {
        with_genres: "35|18",
        without_genres: "16,27,53",
        sort_by: "vote_average.desc",
        "vote_count.gte": "150",
        "vote_count.lte": "1800",
        "vote_average.gte": "7.5",
      },
      fallback: fallbackWarmGems,
      buildWhyWatch: (m) =>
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
      tmdbParams: {
        "primary_release_date.gte": "2022-01-01",
        with_genres: "28|12|878|35",
        without_genres: "16",
        sort_by: "popularity.desc",
        "vote_count.gte": "500",
        "vote_average.gte": "7.0",
      },
      fallback: fallbackRecent.slice(0, 8),
      buildWhyWatch: (m) =>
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
      tmdbParams: {
        "primary_release_date.gte": "2021-01-01",
        with_genres: "18",
        without_genres: "16,28",
        sort_by: "vote_average.desc",
        "vote_count.gte": "400",
        "vote_average.gte": "7.3",
      },
      fallback: fallbackRecent.slice(6, 16),
      buildWhyWatch: (m) =>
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
      tmdbParams: {
        with_genres: "28",
        without_genres: "16",
        sort_by: "popularity.desc",
        "vote_count.gte": "1500",
        "vote_average.gte": "7.2",
      },
      fallback: fallbackAction.slice(0, 10),
      buildWhyWatch: (m) =>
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
      tmdbParams: {
        with_genres: "28,53",
        without_genres: "16",
        sort_by: "vote_average.desc",
        "vote_count.gte": "200",
        "vote_count.lte": "2500",
        "vote_average.gte": "7.2",
      },
      fallback: fallbackAction.slice(6, 16),
      buildWhyWatch: () =>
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
