import type { WorldCategoryId, WorldCategoryOption, WorldDecadeFilter } from "./types.ts";

/**
 * Centralized, configurable ranking & efficiency parameters for Cinema Around the World.
 * Every weight and threshold is documented here rather than scattered as magic numbers.
 */
export const WORLD_RANKING_CONFIG = {
  /**
   * Bayesian Weighted Rating: WR = (v / (v + m)) * R + (m / (v + m)) * C
   * - baselineMean (C): dataset/global prior mean on TMDB's 0-10 scale
   * - defaultMinVotes (m): confidence prior; movies with v << m regress toward C
   */
  bayesian: {
    baselineMean: 6.7,
    defaultMinVotes: 250,
    justReleasedMinVotes: 45,
    hiddenGemMinVotes: 160,
    acclaimedMinVotes: 400,
    /** Minimum absolute votes required to enter a ranked list (scaled by country.minVoteScale) */
    hardVoteFloor: 40,
    justReleasedHardVoteFloor: 12,
    hiddenGemHardVoteFloor: 55,
  },

  /**
   * Popularity normalization uses log10(1 + popularity) / log10(1 + popularityCeiling)
   * so massive blockbusters (popularity 500+) do not numerically crush ratings (0-10).
   */
  popularity: {
    logCeiling: 220,
    /** Hidden gem sweet-spot popularity band on TMDB's popularity scale */
    hiddenGemIdealMin: 4,
    hiddenGemIdealMax: 38,
    /** Above this popularity, mainstream exposure penalty ramps up for Hidden Gems */
    mainstreamPopularityCutoff: 65,
    /** Above this vote count, a film is considered broadly mainstream for Hidden Gems */
    mainstreamVoteCutoff: 3500,
  },

  /**
   * Mode-specific composite score weights (each row sums to ~1.0 before exposurePenalty).
   */
  weights: {
    popular: {
      ratingConfidence: 0.36,
      popularity: 0.34,
      hiddenGemPotential: 0.0,
      countryRelevance: 0.14,
      genreRelevance: 0.08,
      eraRelevance: 0.04,
      dataQuality: 0.04,
      exposurePenaltyScale: 0.0,
    },
    acclaimed: {
      ratingConfidence: 0.56,
      popularity: 0.08,
      hiddenGemPotential: 0.08,
      countryRelevance: 0.14,
      genreRelevance: 0.06,
      eraRelevance: 0.03,
      dataQuality: 0.05,
      exposurePenaltyScale: 0.0,
    },
    "hidden-gems": {
      ratingConfidence: 0.48,
      popularity: 0.03,
      hiddenGemPotential: 0.24,
      countryRelevance: 0.13,
      genreRelevance: 0.05,
      eraRelevance: 0.03,
      dataQuality: 0.04,
      exposurePenaltyScale: 0.14,
    },
    "modern-classics": {
      ratingConfidence: 0.5,
      popularity: 0.16,
      hiddenGemPotential: 0.06,
      countryRelevance: 0.14,
      genreRelevance: 0.05,
      eraRelevance: 0.05,
      dataQuality: 0.04,
      exposurePenaltyScale: 0.0,
    },
    genre: {
      ratingConfidence: 0.44,
      popularity: 0.18,
      hiddenGemPotential: 0.08,
      countryRelevance: 0.12,
      genreRelevance: 0.11,
      eraRelevance: 0.03,
      dataQuality: 0.04,
      exposurePenaltyScale: 0.0,
    },
  },

  /**
   * Stage 2 diversity-aware selection rules.
   * Caps prevent genre or decade monotony without forcing low-quality movies into top slots.
   */
  diversity: {
    maxSamePrimaryGenrePerPage: 4,
    maxSameDecadePerPage: 5,
    /** Small tie-break / diversity bonus only among candidates already within quality tolerance */
    newGenreBonus: 0.035,
    newDecadeBonus: 0.02,
    newCountryBonus: 0.045,
    /** Never let diversity override a quality gap larger than this score delta */
    maxQualitySacrifice: 0.08,
  },

  /**
   * Caching & request efficiency budgets.
   */
  cache: {
    discoverRevalidateSec: 3600 * 6, // 6 hours in Next.js Data Cache
    trendingRevalidateSec: 3600 * 3, // 3 hours in Next.js Data Cache
    warmMemoryTtlMs: 20 * 60 * 1000, // 20 minutes warm instance cache
    maxWarmEntries: 120,
    defaultPageSize: 12,
    maxPageNumber: 5,
  },
} as const;

export const WORLD_CATEGORIES: WorldCategoryOption[] = [
  {
    id: "just-released",
    label: "Just Released",
    shortLabel: "Just Released",
    description: "Recently released films originating from this country, sorted by release date.",
  },
  {
    id: "popular",
    label: "Popular Cinema",
    shortLabel: "Popular",
    description: "Widely loved films that define the country's modern and classic appeal.",
  },
  {
    id: "acclaimed",
    label: "Critically Acclaimed",
    shortLabel: "Acclaimed",
    description: "Highest confidence-adjusted ratings backed by strong audience consensus.",
  },
  {
    id: "hidden-gems",
    label: "Hidden Gems",
    shortLabel: "Hidden Gems",
    description: "High-quality discoveries with lower mainstream exposure and reliable ratings.",
  },
  {
    id: "modern-classics",
    label: "Modern Classics",
    shortLabel: "Classics",
    description: "Enduring landmarks from the 1960s through the 2010s that still hold up today.",
  },
  {
    id: "drama",
    label: "Drama",
    shortLabel: "Drama",
    description: "Character-driven stories and emotional cinema.",
    genreId: 18,
  },
  {
    id: "thriller",
    label: "Thriller",
    shortLabel: "Thriller",
    description: "High-tension suspense, crime, and edge-of-your-seat pacing.",
    genreId: 53,
  },
  {
    id: "horror",
    label: "Horror",
    shortLabel: "Horror",
    description: "Atmospheric dread, psychological terror, and genre standouts.",
    genreId: 27,
  },
  {
    id: "comedy",
    label: "Comedy",
    shortLabel: "Comedy",
    description: "Sharp wit, satire, and crowd-pleasing comedies.",
    genreId: 35,
  },
  {
    id: "sci-fi",
    label: "Sci-Fi",
    shortLabel: "Sci-Fi",
    description: "Speculative worlds, bold concepts, and visionary sci-fi.",
    genreId: 878,
  },
  {
    id: "romance",
    label: "Romance",
    shortLabel: "Romance",
    description: "Intimate love stories and unforgettable chemistry.",
    genreId: 10749,
  },
  {
    id: "animation",
    label: "Animation",
    shortLabel: "Animation",
    description: "Feature-length animated cinema from hand-drawn classics to modern masterpieces.",
    genreId: 16,
  },
];

export const WORLD_CATEGORY_MAP: Record<WorldCategoryId, WorldCategoryOption> =
  Object.fromEntries(WORLD_CATEGORIES.map((c) => [c.id, c])) as Record<
    WorldCategoryId,
    WorldCategoryOption
  >;

export const WORLD_DECADE_OPTIONS: Array<{
  id: WorldDecadeFilter;
  label: string;
  gte?: string;
  lte?: string;
}> = [
  { id: "any", label: "All Eras" },
  { id: "2020s", label: "2020s", gte: "2020-01-01" },
  { id: "2010s", label: "2010s", gte: "2010-01-01", lte: "2019-12-31" },
  { id: "2000s", label: "2000s", gte: "2000-01-01", lte: "2009-12-31" },
  { id: "1990s", label: "1990s", gte: "1990-01-01", lte: "1999-12-31" },
  { id: "classic", label: "Pre-1990", lte: "1989-12-31" },
];

export const VALID_WORLD_CATEGORIES = new Set<WorldCategoryId>(
  WORLD_CATEGORIES.map((c) => c.id)
);

export const VALID_WORLD_DECADES = new Set<WorldDecadeFilter>(
  WORLD_DECADE_OPTIONS.map((d) => d.id)
);
