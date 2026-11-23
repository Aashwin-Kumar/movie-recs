import {
  WORLD_CATEGORY_MAP,
  WORLD_DECADE_OPTIONS,
} from "./config.ts";
import type {
  CountryProfile,
  WorldCategoryId,
  WorldDecadeFilter,
} from "./types.ts";

export interface BuiltTmdbWorldQuery {
  params: Record<string, string>;
  cacheKey: string;
}

/**
 * Constructs clean, deterministic TMDB `/discover/movie` query parameters
 * using `with_origin_country`, `with_original_language`, quality/vote gates,
 * release date bounds, genre IDs, and sort mode.
 */
export function buildWorldDiscoverQuery(options: {
  country: CountryProfile | null;
  category: WorldCategoryId;
  decade: WorldDecadeFilter;
  page: number;
}): BuiltTmdbWorldQuery {
  const { country, category, decade, page } = options;
  const safePage = Math.max(1, Math.min(5, Math.floor(page)));
  const categorySpec = WORLD_CATEGORY_MAP[category];
  const decadeSpec = WORLD_DECADE_OPTIONS.find((d) => d.id === decade);
  const scale = country?.minVoteScale ?? 1.0;

  const params: Record<string, string> = {
    include_adult: "false",
    include_video: "false",
    language: "en-US",
    "with_runtime.gte": "60",
    page: String(safePage),
  };

  // Country of origin (NEVER confused with filming location or release region)
  if (country) {
    params.with_origin_country = country.code;
    if (country.enforceOriginalLanguage && country.primaryLanguages.length === 1) {
      params.with_original_language = country.primaryLanguages[0];
    }
  }

  // Decade filter
  if (decadeSpec?.gte) params["primary_release_date.gte"] = decadeSpec.gte;
  if (decadeSpec?.lte) params["primary_release_date.lte"] = decadeSpec.lte;

  // Category-specific discovery strategy
  // Always exclude Documentary (99), TV Movie (10770), and Music/Concert films (10402)
  // so concert tours and TV specials never pollute narrative cinema collections.
  switch (category) {
    case "just-released": {
      const now = new Date();
      const todayIso = now.toISOString().slice(0, 10);
      const recentStart = new Date(now);
      recentStart.setMonth(now.getMonth() - 18);
      const recentStartIso = recentStart.toISOString().slice(0, 10);

      params.sort_by = "primary_release_date.desc";
      params["primary_release_date.lte"] = todayIso;
      params["primary_release_date.gte"] = recentStartIso;
      params["vote_count.gte"] = String(Math.max(8, Math.round(16 * scale)));
      params["vote_average.gte"] = "5.5";
      params.without_genres = "99,10770,10402";
      break;
    }
    case "popular": {
      params.sort_by = "popularity.desc";
      params["vote_count.gte"] = String(Math.max(40, Math.round(120 * scale)));
      params["vote_average.gte"] = "6.2";
      params.without_genres = "99,10770,10402";
      break;
    }
    case "acclaimed": {
      params.sort_by = "vote_average.desc";
      params["vote_count.gte"] = String(Math.max(60, Math.round(280 * scale)));
      params["vote_average.gte"] = "7.2";
      params.without_genres = "99,10770,10402";
      break;
    }
    case "hidden-gems": {
      params.sort_by = "vote_average.desc";
      params["vote_count.gte"] = String(Math.max(45, Math.round(80 * scale)));
      params["vote_count.lte"] = String(Math.max(800, Math.round(2400 * scale)));
      params["vote_average.gte"] = "7.1";
      params.without_genres = "99,10770,10402";
      break;
    }
    case "modern-classics": {
      params.sort_by = "vote_average.desc";
      params["vote_count.gte"] = String(Math.max(60, Math.round(220 * scale)));
      params["vote_average.gte"] = "7.2";
      if (!decadeSpec?.lte) {
        params["primary_release_date.lte"] = "2015-12-31";
      }
      if (!decadeSpec?.gte) {
        params["primary_release_date.gte"] = "1955-01-01";
      }
      params.without_genres = "99,10770,10402";
      break;
    }
    default: {
      // Genre-focused discovery (Drama, Thriller, Horror, Comedy, Sci-Fi, Romance, Animation)
      if (categorySpec?.genreId) {
        params.with_genres = String(categorySpec.genreId);
      }
      params.sort_by = "vote_average.desc";
      params["vote_count.gte"] = String(Math.max(35, Math.round(110 * scale)));
      params["vote_average.gte"] = "6.5";
      if (category !== "animation") {
        params.without_genres = "99,10770,10402,16";
      } else {
        params.without_genres = "99,10770,10402";
      }
      break;
    }
  }

  const cacheKey = [
    country?.code ?? "ALL",
    category,
    decade,
    `p${safePage}`,
  ].join(":");

  return { params, cacheKey };
}
