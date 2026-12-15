import type { MovieRecord } from "../../types/movie.ts";

export type WorldCountryCode =
  | "JP"
  | "KR"
  | "IN"
  | "FR"
  | "GB"
  | "US"
  | "IT"
  | "ES"
  | "DE"
  | "MX"
  | "IR"
  | "SE";

export type WorldCategoryId =
  | "just-released"
  | "popular"
  | "acclaimed"
  | "hidden-gems"
  | "modern-classics"
  | "drama"
  | "thriller"
  | "horror"
  | "comedy"
  | "sci-fi"
  | "romance"
  | "animation";

export type WorldDecadeFilter =
  | "any"
  | "2020s"
  | "2010s"
  | "2000s"
  | "1990s"
  | "classic";

export interface CountryProfile {
  code: WorldCountryCode;
  slug: string;
  name: string;
  demonym: string;
  flag: string;
  /** Primary cinema language(s) (ISO 639-1) used to guard against Hollywood co-production leakage */
  primaryLanguages: string[];
  /** Whether strict original-language filtering should be applied when querying TMDB */
  enforceOriginalLanguage: boolean;
  seoTitle: string;
  seoDescription: string;
  editorialEyebrow: string;
  editorialIntro: string;
  /** Short 1-line cinema identity shown on the country selection card */
  cardTagline: string;
  /** Accent color matching FilmRecommender brand palette (#D0FF00, #00BCC8, #FFD400, #FF5C8D) */
  accentColor: string;
  /** High-res widescreen film still (TMDB w780) for country card visual */
  cardBackdropUrl: string;
  /** Full-bleed widescreen film still (TMDB w1280) for dedicated country page hero */
  heroBackdropUrl: string;
  /** Responsive CSS object-position focal points so subjects are never cropped awkwardly */
  heroFocalDesktop: string;
  heroFocalMobile: string;
  /** Title of the iconic film featured in the hero visual */
  heroFilmTitle: string;
  /** Minimum vote floor adjusted for smaller or larger national film industries */
  minVoteScale: number;
}

export interface WorldCategoryOption {
  id: WorldCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  genreId?: number;
}

export interface WorldMovieCandidate extends MovieRecord {
  /** Exact ISO release date (YYYY-MM-DD) when returned by TMDB */
  releaseDate?: string;
  /** ISO-3166-1 origin country codes if known */
  originCountries: string[];
  /** Authoritative ISO-3166-1 production_countries verified from TMDB movie details */
  productionCountries?: string[];
}

export interface WorldScoreBreakdown {
  bayesianRating: number; // Raw Bayesian WR on 0-10 scale
  ratingConfidence: number; // Normalized 0-1
  popularityScore: number; // Normalized 0-1
  hiddenGemPotential: number; // Normalized 0-1
  countryRelevance: number; // Normalized 0-1
  genreRelevance: number; // Normalized 0-1
  eraRelevance: number; // Normalized 0-1
  exposurePenalty: number; // 0-1 penalty
  dataQuality: number; // 0-1 completeness signal
  finalScore: number; // Composite 0-1 score
}

export interface RankedWorldMovie extends WorldMovieCandidate {
  bayesianRating: number;
  discoveryScore: number;
  scoreBreakdown: WorldScoreBreakdown;
  highlightTag: string;
}

export interface WorldDiscoveryQuery {
  country: WorldCountryCode | "ALL";
  category: WorldCategoryId;
  decade?: WorldDecadeFilter;
  page: number;
  limit?: number;
  excludeIds?: number[];
}

export interface WorldDiscoveryResult {
  movies: RankedWorldMovie[];
  country: CountryProfile | null;
  category: WorldCategoryId;
  decade: WorldDecadeFilter;
  page: number;
  hasMore: boolean;
  totalCandidates: number;
  cacheHit: boolean;
  notice: string | null;
}
