import type {
  CountryProfile,
  WorldCategoryId,
  WorldMovieCandidate,
} from "./types.ts";
import { WORLD_RANKING_CONFIG } from "./config.ts";

export interface ValidationOptions {
  country: CountryProfile | null;
  category: WorldCategoryId;
  excludeIds?: Set<number>;
  /** Override minimum vote floor for testing or sparse countries */
  minVoteOverride?: number;
}

export interface ValidationReport {
  valid: WorldMovieCandidate[];
  droppedDuplicates: number;
  droppedInvalidMetadata: number;
  droppedLowVotes: number;
  droppedOriginMismatch: number;
}

const MIN_VALID_YEAR = 1920;
const MAX_VALID_YEAR = new Date().getFullYear() + 1;

/**
 * Validates that a candidate movie has clean, reliable metadata, has not been seen before,
 * meets minimum vote reliability, and genuinely belongs to the requested country of origin
 * (preventing Hollywood films from leaking into non-US country catalogs).
 */
export function validateAndDedupeCandidates(
  candidates: WorldMovieCandidate[],
  options: ValidationOptions
): ValidationReport {
  const { country, category, excludeIds, minVoteOverride } = options;
  const seenIds = new Set<number>(excludeIds ? Array.from(excludeIds) : []);

  const baseFloor =
    category === "just-released"
      ? WORLD_RANKING_CONFIG.bayesian.justReleasedHardVoteFloor
      : category === "hidden-gems"
        ? WORLD_RANKING_CONFIG.bayesian.hiddenGemHardVoteFloor
        : WORLD_RANKING_CONFIG.bayesian.hardVoteFloor;

  const countryScale = country?.minVoteScale ?? 1.0;
  const minVotes =
    typeof minVoteOverride === "number"
      ? minVoteOverride
      : Math.max(
          category === "just-released" ? 6 : 15,
          Math.round(baseFloor * countryScale)
        );

  const todayIso = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getFullYear();

  const valid: WorldMovieCandidate[] = [];
  let droppedDuplicates = 0;
  let droppedInvalidMetadata = 0;
  let droppedLowVotes = 0;
  let droppedOriginMismatch = 0;

  for (const movie of candidates) {
    // 1. Unique ID & deduplication
    if (!Number.isInteger(movie.id) || movie.id <= 0) {
      droppedInvalidMetadata++;
      continue;
    }
    if (seenIds.has(movie.id)) {
      droppedDuplicates++;
      continue;
    }

    // 2. Core metadata integrity (title, poster, release year, genres, rating)
    const title = movie.title?.trim();
    const hasPoster =
      typeof movie.posterUrl === "string" && movie.posterUrl.startsWith("http");
    const validYear =
      Number.isInteger(movie.releaseYear) &&
      movie.releaseYear >= MIN_VALID_YEAR &&
      movie.releaseYear <= MAX_VALID_YEAR;
    const validRating =
      typeof movie.rating === "number" &&
      Number.isFinite(movie.rating) &&
      movie.rating > 0 &&
      movie.rating <= 10;
    const validGenres =
      Array.isArray(movie.genreIds) &&
      movie.genreIds.length > 0 &&
      Array.isArray(movie.genres) &&
      movie.genres.length > 0;

    if (!title || !hasPoster || !validYear || !validRating || !validGenres) {
      droppedInvalidMetadata++;
      continue;
    }

    // For Just Released: strictly validate release date is not in the future and is genuinely recent
    if (category === "just-released") {
      if (movie.releaseDate && movie.releaseDate > todayIso) {
        droppedInvalidMetadata++;
        continue;
      }
      if (movie.releaseYear < currentYear - 2 || movie.releaseYear > currentYear) {
        droppedInvalidMetadata++;
        continue;
      }
    }

    // 3. Minimum statistical vote floor
    const votes =
      typeof movie.voteCount === "number" && Number.isFinite(movie.voteCount)
        ? movie.voteCount
        : 0;
    if (votes < minVotes) {
      droppedLowVotes++;
      continue;
    }

    // 4. Exclude non-narrative concert films / TV movies (10402 Music, 10770 TV Movie)
    if (
      movie.genreIds.includes(10402) &&
      movie.genreIds.length === 1
    ) {
      droppedInvalidMetadata++;
      continue;
    }

    // 5. Country-of-origin & authoritative production-country guard
    if (country) {
      const originList = Array.isArray(movie.originCountries)
        ? movie.originCountries.map((c) => c.toUpperCase())
        : [];
      const productionList = Array.isArray(movie.productionCountries)
        ? movie.productionCountries.map((c) => c.toUpperCase())
        : [];
      const lang = (movie.language ?? "").toLowerCase();
      const isNativeLanguage = country.primaryLanguages.includes(lang);

      // Authoritative check: when production_countries has been verified from TMDB details,
      // the selected country MUST appear in production_countries (blocks mislabeled origin_country
      // entries like foreign concert tours while allowing genuine co-productions).
      if (productionList.length > 0 && !productionList.includes(country.code)) {
        droppedOriginMismatch++;
        continue;
      }

      // If TMDB returned explicit origin_country array and it excludes our target country, drop it
      if (originList.length > 0 && !originList.includes(country.code)) {
        droppedOriginMismatch++;
        continue;
      }

      // If the film's original language is NOT one of the country's primary cinema languages
      // (e.g. an English film inside Indian, Japanese, Korean, or French discovery):
      // ONLY allow it if `productionCountries` was explicitly verified to include `country.code`
      // (supporting legitimate co-productions like Gandhi while rejecting unverified foreign films).
      if (!isNativeLanguage) {
        if (country.enforceOriginalLanguage) {
          droppedOriginMismatch++;
          continue;
        }
        if (!productionList.includes(country.code)) {
          droppedOriginMismatch++;
          continue;
        }
      }
    }

    seenIds.add(movie.id);
    valid.push({
      ...movie,
      title,
      overview: movie.overview?.trim() ?? "",
    });
  }

  return {
    valid,
    droppedDuplicates,
    droppedInvalidMetadata,
    droppedLowVotes,
    droppedOriginMismatch,
  };
}
