import type {
  BackdropMovie,
  CastMember,
  MovieRecord,
  RecommendationRequest,
  RetrievalCursorState,
  ServerAppliedFilters,
  WatchProvider,
} from "../types/movie.ts";
import {
  ENGINE_FEATURE_FLAGS,
  FAMILY_CERTIFICATION_BY_REGION,
} from "./engineConfig.ts";
import {
  GENRE_MAP,
  GENRE_NAME_TO_ID,
  getMoodById,
} from "./taxonomy.ts";
import { logStructuredError } from "./logger.ts";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

const DISCOVER_REVALIDATE_SEC = 3600; // 1 hour in Next.js Data Cache
const DETAIL_REVALIDATE_SEC = 86400; // 24 hours in Next.js Data Cache
const BACKDROP_REVALIDATE_SEC = 64800; // 18 hours in Next.js Data Cache

const WARM_DISCOVER_TTL_MS = 15 * 60 * 1000;
const WARM_DETAIL_TTL_MS = 60 * 60 * 1000;
const WARM_BACKDROP_TTL_MS = 18 * 60 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface DiscoverPagePayload {
  movies: MovieRecord[];
  totalPages: number;
}

interface EnrichedDetail {
  runtime: number | null;
  trailerUrl: string | null;
  watchProviders: WatchProvider[];
  watchLink: string | null;
  collectionId: number | null;
  keywords: string[];
  keywordIds: number[];
  certification: string | null;
  cast: CastMember[];
  director: string | null;
  tagline: string | null;
}

// Best-effort warm-instance caches & in-flight deduplication only.
// Durable cross-request caching on Vercel relies on Next.js 15's explicit
// `cache: "force-cache"` + `next: { revalidate }` Data Cache layer.
const discoverCache = new Map<string, CacheEntry<DiscoverPagePayload>>();
const detailCache = new Map<string, CacheEntry<EnrichedDetail>>();
const relatedCache = new Map<number, CacheEntry<MovieRecord[]>>();
const moreLikeCache = new Map<number, CacheEntry<MovieRecord[]>>();
let backdropCache: CacheEntry<BackdropMovie[]> | null = null;
const inFlightRequests = new Map<string, Promise<unknown>>();

// Circuit breaker for TMDB 429 rate-limit responses (respects Retry-After)
let tmdbCircuitOpenUntil = 0;

export const FALLBACK_BACKDROPS: BackdropMovie[] = [
  {
    id: 438631,
    title: "Dune",
    releaseYear: 2021,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/qVgZu5BTx6pu4owCvVOm4zjTfOi.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 324857,
    title: "Spider-Man: Into the Spider-Verse",
    releaseYear: 2018,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/1ntePsIqeklfmrQJqZPncCydsqY.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 335984,
    title: "Blade Runner 2049",
    releaseYear: 2017,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/gNdLJU9TxrpGx4dkZidjys3fyy0.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 27205,
    title: "Inception",
    releaseYear: 2010,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 120467,
    title: "The Grand Budapest Hotel",
    releaseYear: 2014,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/jK65srQczOKTpW62wPxwwKztGgE.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 76341,
    title: "Mad Max: Fury Road",
    releaseYear: 2015,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/gqrnQA6Xppdl8vIb2eJc58VC1tW.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 157336,
    title: "Interstellar",
    releaseYear: 2014,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/8sNiAPPYU14PUepFNeSNGUTiHW.jpg`,
    posterUrl: null,
    label: "Popular",
  },
  {
    id: 545611,
    title: "Everything Everywhere All at Once",
    releaseYear: 2022,
    backdropUrl: `${TMDB_IMAGE_BASE}/w1280/fIwiFha3WPu5nHkBeMQ4GzEk0Hv.jpg`,
    posterUrl: null,
    label: "Popular",
  },
];

interface TmdbDiscoverMovie {
  id: number;
  title?: string;
  release_date?: string;
  genre_ids?: number[];
  original_language?: string;
  origin_country?: string[];
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
}

interface TmdbDiscoverResponse {
  results?: TmdbDiscoverMovie[];
  total_pages?: number;
}

interface TmdbProviderItem {
  provider_id?: number;
  provider_name?: string;
  logo_path?: string | null;
}

interface TmdbRegionProviders {
  link?: string;
  flatrate?: TmdbProviderItem[];
  free?: TmdbProviderItem[];
  ads?: TmdbProviderItem[];
}

interface TmdbReleaseDatesEntry {
  iso_3166_1?: string;
  release_dates?: Array<{
    certification?: string;
    type?: number;
  }>;
}

interface TmdbDetailResponse {
  runtime?: number | null;
  tagline?: string | null;
  belongs_to_collection?: {
    id?: number;
    name?: string;
  } | null;
  keywords?: {
    keywords?: Array<{ id?: number; name?: string }>;
  };
  release_dates?: {
    results?: TmdbReleaseDatesEntry[];
  };
  credits?: {
    cast?: Array<{
      name?: string;
      character?: string;
      order?: number;
    }>;
    crew?: Array<{
      name?: string;
      job?: string;
    }>;
  };
  videos?: {
    results?: Array<{
      site?: string;
      type?: string;
      key?: string;
      official?: boolean;
    }>;
  };
  "watch/providers"?: {
    results?: Record<string, TmdbRegionProviders>;
  };
}

export function isTmdbConfigured(): boolean {
  return Boolean(
    process.env.TMDB_READ_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim()
  );
}

/**
 * Detects Cloudflare Workers (`workerd`) runtime where:
 * 1. `fetch(..., { cache: "force-cache" })` throws `TypeError` (unimplemented field).
 * 2. Sharing a `fetch` Promise across requests triggers
 *    `Cannot perform I/O on behalf of a different request`.
 */
function isCloudflareWorkerRuntime(): boolean {
  return (
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !==
    "undefined" ||
    (typeof navigator !== "undefined" &&
      navigator.userAgent === "Cloudflare-Workers")
  );
}

/**
 * Performs a cache-friendly TMDB GET request compatible with both Cloudflare Workers
 * and Vercel/Node runtimes.
 *
 * - On Cloudflare Workers: omits `cache: "force-cache"` (unsupported in `workerd`)
 *   and avoids sharing in-flight I/O Promises across request contexts.
 * - On Vercel/Node: opts into Next.js 15's Data Cache (`next: { revalidate }`) and
 *   deduplicates concurrent identical requests.
 * - Sends an explicit `User-Agent` to avoid Cloudflare-to-Cloudflare WAF 403s on TMDB.
 * - Respects HTTP 429 `Retry-After` via a short circuit breaker.
 */
async function tmdbFetchJson<T>(
  path: string,
  params: Record<string, string> = {},
  revalidateSec = DISCOVER_REVALIDATE_SEC
): Promise<T> {
  if (Date.now() < tmdbCircuitOpenUntil) {
    throw new Error("TMDB_RATE_LIMIT");
  }

  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();

  const url = new URL(`${TMDB_BASE_URL}${path}`);
  // Sort query params deterministically for stable cache keys
  for (const k of Object.keys(params).sort()) {
    const v = params[k];
    if (v !== "") url.searchParams.set(k, v);
  }
  if (!token && apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  const onCloudflare = isCloudflareWorkerRuntime();
  const cacheKey = url.toString();
  if (!onCloudflare) {
    const existingInFlight = inFlightRequests.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight as Promise<T>;
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "FilmRecommender/1.0 (+https://filmrecommender.com)",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const requestPromise = (async () => {
    try {
      // On Cloudflare Workers (`workerd`), `cache: "force-cache"` throws TypeError.
      // Passing `next: { revalidate }` without `cache: "force-cache"` keeps Next.js
      // revalidation working on Vercel/OpenNext without crashing `workerd` fetch.
      const fetchInit: RequestInit & { next?: { revalidate: number } } =
        onCloudflare
          ? {
            method: "GET",
            headers,
          }
          : {
            method: "GET",
            headers,
            next: { revalidate: revalidateSec },
          };

      const fetchPromise = fetch(url.toString(), fetchInit);

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("TMDB_TIMEOUT")), 5500)
      );

      const res = await Promise.race([fetchPromise, timeoutPromise]);

      if (res.status === 429) {
        const retryAfterSec = Number(res.headers.get("retry-after"));
        const backoffMs =
          !Number.isNaN(retryAfterSec) && retryAfterSec > 0
            ? Math.min(60, retryAfterSec) * 1000
            : 30_000;
        tmdbCircuitOpenUntil = Date.now() + backoffMs;
        throw new Error("TMDB_RATE_LIMIT");
      }
      if (!res.ok) {
        throw new Error(`TMDB_HTTP_${res.status}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const statusMatch = msg.match(/TMDB_HTTP_(\d{3})/);
      const statusCode =
        msg === "TMDB_RATE_LIMIT"
          ? 429
          : msg === "TMDB_TIMEOUT"
            ? 504
            : statusMatch
              ? Number(statusMatch[1])
              : 502;
      logStructuredError({
        requestId: "tmdb-internal",
        stage: `tmdb_fetch:${path}`,
        statusCode,
        errorMessage: msg,
        meta: { path },
      });
      throw err;
    } finally {
      if (!onCloudflare) {
        inFlightRequests.delete(cacheKey);
      }
    }
  })();

  if (!onCloudflare) {
    inFlightRequests.set(cacheKey, requestPromise);
  }
  return requestPromise;
}

function buildDiscoverParams(
  request: RecommendationRequest,
  page: number,
  strategyIndex: number,
  region: string,
  applyFamilyCert: boolean
): Record<string, string> {
  const mood = getMoodById(request.mood);

  const params: Record<string, string> = {
    include_adult: "false",
    include_video: "false",
    language: "en-US",
    page: String(Math.max(1, Math.min(20, page))),
  };

  const format = request.format ?? "movies";

  // Genre query
  if (request.genre) {
    const genreId = GENRE_NAME_TO_ID[request.genre.toLowerCase()];
    if (genreId) params.with_genres = String(genreId);
  } else if (request.moreLikeMovie && request.moreLikeMovie.genreIds.length > 0) {
    params.with_genres = request.moreLikeMovie.genreIds.slice(0, 2).join("|");
  } else {
    const baseMoodGenres =
      format === "movies"
        ? mood.tmdbGenreIds.filter((id) => id !== 16)
        : mood.tmdbGenreIds;
    const effectiveGenres =
      baseMoodGenres.length > 0 ? baseMoodGenres : [35, 18, 12];

    if (format === "animation") {
      // Require Animation (16) AND match mood genres when possible
      const nonAnimMood = effectiveGenres.filter((id) => id !== 16);
      params.with_genres =
        nonAnimMood.length > 0 ? `16,${nonAnimMood[0]}` : "16";
    } else {
      params.with_genres = effectiveGenres.join("|");
    }
  }

  // Strategy 1: add curated mood keywords (OR) to surface thematic matches genres miss
  if (
    strategyIndex % 3 === 1 &&
    !request.genre &&
    !request.moreLikeMovie &&
    format === "movies" &&
    mood.tmdbKeywordIds &&
    mood.tmdbKeywordIds.length > 0
  ) {
    params.with_keywords = mood.tmdbKeywordIds.join("|");
  }

  // Avoid explicit mood-incompatible genres (never blanket-ban Thriller/Crime/War for family!)
  const avoidIds = new Set<number>(mood.avoidGenreIds ?? []);
  if (format === "movies") {
    // Strictly separate regular movies from Anime & Cartoons (Animation genre = 16)
    avoidIds.add(16);
  }
  if (request.occasion === "family" && request.mood !== "horror") {
    avoidIds.add(27);
  }
  if (avoidIds.size > 0 && !request.genre) {
    params.without_genres = Array.from(avoidIds).join(",");
  }

  // Family Movie Night: use verified TMDB age certification thresholds rather than blanket genre bans
  if (applyFamilyCert && request.occasion === "family") {
    const certCfg =
      FAMILY_CERTIFICATION_BY_REGION[region] ?? FAMILY_CERTIFICATION_BY_REGION.US;
    params.certification_country = certCfg.country;
    params["certification.lte"] = certCfg.maxCertification;
  }

  if (request.language) {
    params.with_original_language = request.language;
  }

  if (request.runtime === "short") {
    params["with_runtime.gte"] = "60";
    params["with_runtime.lte"] = "95";
  } else if (request.runtime === "standard") {
    params["with_runtime.gte"] = "96";
    params["with_runtime.lte"] = "130";
  } else if (request.runtime === "epic") {
    params["with_runtime.gte"] = "131";
  } else {
    // Exclude short films & music videos (e.g. 13-min music clips) from feature movie recs
    params["with_runtime.gte"] = "60";
  }

  if (request.releasePeriod === "recent") {
    params["primary_release_date.gte"] = "2020-01-01";
  } else if (request.releasePeriod === "2010s") {
    params["primary_release_date.gte"] = "2010-01-01";
    params["primary_release_date.lte"] = "2019-12-31";
  } else if (request.releasePeriod === "2000s") {
    params["primary_release_date.gte"] = "2000-01-01";
    params["primary_release_date.lte"] = "2009-12-31";
  } else if (request.releasePeriod === "classic") {
    params["primary_release_date.lte"] = "1999-12-31";
  }

  // Strategy 2 alternates sort order within the discovery mode's quality/vote band
  const useAltSort = strategyIndex % 3 === 2;

  if (request.discoveryMode === "popular") {
    params.sort_by = useAltSort ? "vote_count.desc" : "popularity.desc";
    params["vote_count.gte"] = "400";
    params["vote_average.gte"] = "6.5";
  } else if (request.discoveryMode === "hidden-gems") {
    params.sort_by = useAltSort ? "popularity.desc" : "vote_average.desc";
    params["vote_count.gte"] = "80";
    params["vote_count.lte"] = "2500";
    params["vote_average.gte"] = "7.0";
  } else {
    params.sort_by = useAltSort ? "popularity.desc" : "vote_average.desc";
    params["vote_count.gte"] = "200";
    params["vote_average.gte"] = "6.6";
  }

  return params;
}

function mapTmdbMovie(
  raw: TmdbDiscoverMovie,
  retrievalSource: "discover" | "keywords" | "related"
): MovieRecord | null {
  if (!raw.id || !raw.title || !raw.overview) return null;
  const yearStr = raw.release_date?.slice(0, 4);
  const releaseYear = yearStr ? Number(yearStr) : 0;
  if (!releaseYear || Number.isNaN(releaseYear)) return null;

  const genreIds = raw.genre_ids ?? [];
  const genres = genreIds
    .map((id) => GENRE_MAP[id])
    .filter((name): name is string => Boolean(name));

  return {
    id: raw.id,
    title: raw.title,
    releaseYear,
    genres: genres.length > 0 ? genres : ["Film"],
    genreIds,
    runtime: null,
    language: raw.original_language ?? "en",
    overview: raw.overview,
    posterUrl: raw.poster_path ? `${TMDB_IMAGE_BASE}/w500${raw.poster_path}` : null,
    backdropUrl: raw.backdrop_path
      ? `${TMDB_IMAGE_BASE}/w780${raw.backdrop_path}`
      : null,
    rating:
      typeof raw.vote_average === "number" && raw.vote_average > 0
        ? Math.round(raw.vote_average * 10) / 10
        : null,
    voteCount: typeof raw.vote_count === "number" ? raw.vote_count : null,
    popularity: typeof raw.popularity === "number" ? raw.popularity : null,
    trailerUrl: null,
    retrievalSource,
    source: "tmdb",
  };
}

async function fetchDiscoverPage(
  params: Record<string, string>,
  retrievalSource: "discover" | "keywords"
): Promise<DiscoverPagePayload> {
  const cacheKey = `${retrievalSource}:${JSON.stringify(params)}`;
  const now = Date.now();
  const cached = discoverCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const data = await tmdbFetchJson<TmdbDiscoverResponse>(
    "/discover/movie",
    params,
    DISCOVER_REVALIDATE_SEC
  );
  const movies = (data.results ?? [])
    .map((m) => mapTmdbMovie(m, retrievalSource))
    .filter((m): m is MovieRecord => m !== null);
  const totalPages = Math.min(20, Math.max(1, data.total_pages ?? 1));

  const payload: DiscoverPagePayload = { movies, totalPages };
  discoverCache.set(cacheKey, {
    value: payload,
    expiresAt: now + WARM_DISCOVER_TTL_MS,
  });

  if (discoverCache.size > 120) {
    const firstKey = discoverCache.keys().next().value;
    if (firstKey) discoverCache.delete(firstKey);
  }

  return payload;
}

/**
 * Fetches related-movie candidates from TMDB's `/movie/{id}/recommendations` endpoint.
 * Treated accurately as an additional TMDB-provided related-movie source (cached 24h).
 */
async function fetchRelatedMovieCandidates(
  seedMovieId: number
): Promise<MovieRecord[]> {
  const now = Date.now();
  const cached = relatedCache.get(seedMovieId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const data = await tmdbFetchJson<TmdbDiscoverResponse>(
      `/movie/${seedMovieId}/recommendations`,
      { language: "en-US", page: "1" },
      DETAIL_REVALIDATE_SEC
    );
    const movies = (data.results ?? [])
      .map((m) => mapTmdbMovie(m, "related"))
      .filter((m): m is MovieRecord => m !== null);

    relatedCache.set(seedMovieId, {
      value: movies,
      expiresAt: now + WARM_DETAIL_TTL_MS,
    });
    if (relatedCache.size > 80) {
      const firstKey = relatedCache.keys().next().value;
      if (firstKey !== undefined) relatedCache.delete(firstKey);
    }
    return movies;
  } catch {
    return [];
  }
}

/**
 * Dedicated "More Like This" candidate fetcher fusing BOTH TMDB endpoints:
 * - `/movie/{id}/recommendations` (viewer co-preference matches)
 * - `/movie/{id}/similar` (shared plot keywords & genre DNA)
 *
 * Movies appearing in BOTH lists are prioritised first as high-confidence matches.
 * Both calls are cached 24h in Next.js Data Cache.
 */
async function fetchMoreLikeFusionCandidates(
  anchorId: number,
  page = 1
): Promise<MovieRecord[]> {
  const safePage = Math.max(1, Math.min(5, page));
  if (safePage === 1) {
    const cached = moreLikeCache.get(anchorId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const [recsResult, similarResult] = await Promise.allSettled([
    tmdbFetchJson<TmdbDiscoverResponse>(
      `/movie/${anchorId}/recommendations`,
      { language: "en-US", page: String(safePage) },
      DETAIL_REVALIDATE_SEC
    ),
    tmdbFetchJson<TmdbDiscoverResponse>(
      `/movie/${anchorId}/similar`,
      { language: "en-US", page: String(safePage) },
      DETAIL_REVALIDATE_SEC
    ),
  ]);

  const recs =
    recsResult.status === "fulfilled"
      ? (recsResult.value.results ?? [])
        .map((m) => mapTmdbMovie(m, "related"))
        .filter((m): m is MovieRecord => m !== null)
      : [];

  const similar =
    similarResult.status === "fulfilled"
      ? (similarResult.value.results ?? [])
        .map((m) => mapTmdbMovie(m, "keywords"))
        .filter((m): m is MovieRecord => m !== null)
      : [];

  const similarIds = new Set(similar.map((m) => m.id));
  const consensus: MovieRecord[] = [];
  const recsOnly: MovieRecord[] = [];
  const similarOnly: MovieRecord[] = [];
  const seen = new Set<number>();

  for (const m of recs) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    if (similarIds.has(m.id)) {
      consensus.push(m);
    } else {
      recsOnly.push(m);
    }
  }
  for (const m of similar) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    similarOnly.push(m);
  }

  const fused = [...consensus, ...recsOnly, ...similarOnly];

  if (safePage === 1 && fused.length > 0) {
    moreLikeCache.set(anchorId, {
      value: fused,
      expiresAt: Date.now() + WARM_DETAIL_TTL_MS,
    });
    if (moreLikeCache.size > 80) {
      const firstKey = moreLikeCache.keys().next().value;
      if (firstKey !== undefined) moreLikeCache.delete(firstKey);
    }
  }

  return fused;
}

export interface MultiSourceCandidateResult {
  movies: MovieRecord[];
  serverAppliedFilters: ServerAppliedFilters;
  nextCursor: RetrievalCursorState;
}

/**
 * Cache-friendly multi-source candidate generation (target: 35-60 candidates in 1-2 calls).
 * Walks deeper pages and rotates deterministic strategies across visits to avoid repetition
 * without making unnecessary API calls.
 */
export async function fetchMultiSourceCandidates(
  request: RecommendationRequest,
  region = "US"
): Promise<MultiSourceCandidateResult> {
  const normalizedRegion = /^[A-Z]{2}$/.test(region.toUpperCase())
    ? region.toUpperCase()
    : "US";

  // Dedicated path for explicit "More Like This": fuse /recommendations + /similar directly
  if (request.moreLikeMovie) {
    const page = request.seed && request.seed > 0 ? (request.seed % 3) + 1 : 1;
    const fused = await fetchMoreLikeFusionCandidates(
      request.moreLikeMovie.id,
      page
    );
    if (fused.length >= 6) {
      return {
        movies: fused,
        serverAppliedFilters: {},
        nextCursor: {
          nextPage: (page % 3) + 1,
          strategyIndex: 0,
          totalPagesKnown: 3,
        },
      };
    }
  }

  const cursor: RetrievalCursorState = request.cursor ?? {
    nextPage: request.seed && request.seed > 0 ? (request.seed % 5) + 1 : 1,
    strategyIndex: 0,
    totalPagesKnown: 10,
  };

  const applyFamilyCert =
    request.occasion === "family" &&
    (!request.language || request.language === "en");

  const primarySource: "discover" | "keywords" =
    cursor.strategyIndex % 3 === 1 ? "keywords" : "discover";

  let primaryParams = buildDiscoverParams(
    request,
    cursor.nextPage,
    cursor.strategyIndex,
    normalizedRegion,
    applyFamilyCert
  );

  let primary = await fetchDiscoverPage(primaryParams, primarySource);
  let familyCertApplied = applyFamilyCert;

  // If keyword strategy or regional family certification returned too few films (< 8),
  // fall back cleanly to standard Discover on page 1 without losing relevance.
  if (primary.movies.length < 8) {
    if (applyFamilyCert && normalizedRegion !== "US") {
      // Retry with US certification coverage before relaxing certification
      primaryParams = buildDiscoverParams(request, 1, 0, "US", true);
      primary = await fetchDiscoverPage(primaryParams, "discover");
    }
    if (primary.movies.length < 8) {
      familyCertApplied = false;
      primaryParams = buildDiscoverParams(request, 1, 0, normalizedRegion, false);
      primary = await fetchDiscoverPage(primaryParams, "discover");
    }
  }

  const secondaryLists: MovieRecord[][] = [];

  if (ENGINE_FEATURE_FLAGS.ENABLE_MULTI_SOURCE) {
    // At most ONE secondary call: either a related-movie seed (for More Like This / saved anchor)
    // OR the adjacent Discover page so we have 35-40 candidates for cooldowns & MMR diversity.
    const anchorId =
      request.moreLikeMovie?.id ?? request.relatedSeedMovie?.id ?? null;

    if (anchorId !== null && (request.moreLikeMovie || cursor.strategyIndex % 2 === 1)) {
      const related = await fetchRelatedMovieCandidates(anchorId);
      if (related.length > 0) secondaryLists.push(related);
    } else if (cursor.nextPage < primary.totalPages) {
      try {
        const nextPageParams = buildDiscoverParams(
          request,
          cursor.nextPage + 1,
          0,
          normalizedRegion,
          familyCertApplied
        );
        const page2 = await fetchDiscoverPage(nextPageParams, "discover");
        secondaryLists.push(page2.movies);
      } catch {
        // Non-fatal: proceed with primary page
      }
    }
  }

  // Deduplicate merged pool while preserving source priority
  const seen = new Set<number>();
  const merged: MovieRecord[] = [];
  for (const movie of [...primary.movies, ...secondaryLists.flat()]) {
    if (!seen.has(movie.id)) {
      seen.add(movie.id);
      merged.push(movie);
    }
  }

  const totalPagesKnown = Math.max(1, primary.totalPages);
  const nextStrategy = (cursor.strategyIndex + 1) % 3;
  const wrappedPage =
    cursor.nextPage >= totalPagesKnown ? 1 : cursor.nextPage + 1;

  return {
    movies: merged,
    serverAppliedFilters: {
      runtime: request.runtime !== "any",
      language: Boolean(request.language),
      releasePeriod: request.releasePeriod !== "any",
      familyCertification: familyCertApplied,
    },
    nextCursor: {
      nextPage: wrappedPage,
      strategyIndex: nextStrategy,
      totalPagesKnown,
    },
  };
}

function extractRegionalCertification(
  releaseDates: TmdbReleaseDatesEntry[] | undefined,
  region: string
): string | null {
  if (!releaseDates || releaseDates.length === 0) return null;

  const findForCountry = (country: string): string | null => {
    const entry = releaseDates.find((r) => r.iso_3166_1 === country);
    if (!entry?.release_dates) return null;
    for (const rd of entry.release_dates) {
      const cert = rd.certification?.trim();
      if (cert) return cert;
    }
    return null;
  };

  return findForCountry(region) ?? findForCountry("US") ?? null;
}

/**
 * Enrich ONLY the final 3 selected TMDB movies with runtime, official YouTube trailer,
 * regional watch providers, franchise `collectionId`, keywords, and age certification —
 * ALL in a single `append_to_response` request cached for 24h in Next.js Data Cache.
 */
export async function enrichTopTmdbMovies<T extends MovieRecord>(
  movies: T[],
  region = "US"
): Promise<T[]> {
  if (!isTmdbConfigured() || Date.now() < tmdbCircuitOpenUntil) return movies;

  const normalizedRegion = /^[A-Z]{2}$/.test(region.toUpperCase())
    ? region.toUpperCase()
    : "US";
  const now = Date.now();

  return Promise.all(
    movies.map(async (movie) => {
      if (movie.source !== "tmdb") return movie;

      const cacheKey = `${movie.id}:${normalizedRegion}`;
      const cached = detailCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return {
          ...movie,
          runtime: movie.runtime ?? cached.value.runtime,
          trailerUrl: movie.trailerUrl ?? cached.value.trailerUrl,
          watchProviders: cached.value.watchProviders,
          watchLink: cached.value.watchLink,
          collectionId: movie.collectionId ?? cached.value.collectionId,
          keywords:
            movie.keywords && movie.keywords.length > 0
              ? movie.keywords
              : cached.value.keywords,
          keywordIds:
            movie.keywordIds && movie.keywordIds.length > 0
              ? movie.keywordIds
              : cached.value.keywordIds,
          certification: cached.value.certification,
          cast: cached.value.cast,
          director: cached.value.director,
          tagline: cached.value.tagline,
        };
      }

      try {
        const detail = await tmdbFetchJson<TmdbDetailResponse>(
          `/movie/${movie.id}`,
          {
            append_to_response:
              "videos,watch/providers,keywords,release_dates,credits",
          },
          DETAIL_REVALIDATE_SEC
        );
        const runtime =
          typeof detail.runtime === "number" && detail.runtime > 0
            ? detail.runtime
            : null;
        const videos = detail.videos?.results ?? [];
        const trailer =
          videos.find(
            (v) => v.site === "YouTube" && v.type === "Trailer" && v.official && v.key
          ) ??
          videos.find(
            (v) => v.site === "YouTube" && v.type === "Trailer" && v.key
          ) ??
          videos.find((v) => v.site === "YouTube" && v.key);

        const trailerUrl = trailer?.key
          ? `https://www.youtube.com/watch?v=${trailer.key}`
          : null;

        const regionData = detail["watch/providers"]?.results?.[normalizedRegion];
        const rawProviders = [
          ...(regionData?.flatrate ?? []),
          ...(regionData?.free ?? []),
          ...(regionData?.ads ?? []),
        ];

        const seenIds = new Set<number>();
        const watchProviders: WatchProvider[] = [];
        for (const p of rawProviders) {
          if (!p.provider_id || !p.provider_name || !p.logo_path) continue;
          if (seenIds.has(p.provider_id)) continue;
          seenIds.add(p.provider_id);
          watchProviders.push({
            id: p.provider_id,
            name: p.provider_name,
            logoUrl: `${TMDB_IMAGE_BASE}/w92${p.logo_path}`,
          });
          if (watchProviders.length >= 6) break;
        }

        const watchLink = regionData?.link ?? null;
        const collectionId =
          typeof detail.belongs_to_collection?.id === "number"
            ? detail.belongs_to_collection.id
            : null;
        const rawKeywords = detail.keywords?.keywords ?? [];
        const keywordIds = rawKeywords
          .map((k) => k.id)
          .filter((id): id is number => typeof id === "number" && Number.isInteger(id))
          .slice(0, 50);
        const keywords = rawKeywords
          .map((k) => k.name?.trim().toLowerCase())
          .filter((n): n is string => Boolean(n))
          .slice(0, 40);
        const certification = extractRegionalCertification(
          detail.release_dates?.results,
          normalizedRegion
        );
        const cast: CastMember[] = (detail.credits?.cast ?? [])
          .filter((c): c is { name: string; character?: string; order?: number } =>
            Boolean(c.name?.trim())
          )
          .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
          .slice(0, 4)
          .map((c) => ({
            name: c.name.trim(),
            character: c.character?.trim() || undefined,
          }));
        const director =
          detail.credits?.crew
            ?.find((c) => c.job === "Director" && c.name?.trim())
            ?.name?.trim() ?? null;
        const tagline = detail.tagline?.trim() || null;

        detailCache.set(cacheKey, {
          value: {
            runtime,
            trailerUrl,
            watchProviders,
            watchLink,
            collectionId,
            keywords,
            keywordIds,
            certification,
            cast,
            director,
            tagline,
          },
          expiresAt: now + WARM_DETAIL_TTL_MS,
        });

        if (detailCache.size > 300) {
          const firstKey = detailCache.keys().next().value;
          if (firstKey !== undefined) detailCache.delete(firstKey);
        }

        return {
          ...movie,
          runtime: movie.runtime ?? runtime,
          trailerUrl: movie.trailerUrl ?? trailerUrl,
          watchProviders,
          watchLink,
          collectionId: movie.collectionId ?? collectionId,
          keywords:
            movie.keywords && movie.keywords.length > 0 ? movie.keywords : keywords,
          keywordIds:
            movie.keywordIds && movie.keywordIds.length > 0
              ? movie.keywordIds
              : keywordIds,
          certification,
          cast,
          director,
          tagline,
        };
      } catch {
        return movie;
      }
    })
  );
}

/**
 * Fetch 10 dynamic trending/popular/recent movie backdrops for the welcome screen.
 * Cached for 18 hours in Next.js Data Cache so rotations never trigger API calls.
 */
export async function fetchBackdropMovies(): Promise<BackdropMovie[]> {
  const now = Date.now();
  if (backdropCache && backdropCache.expiresAt > now) {
    return backdropCache.value;
  }

  if (!isTmdbConfigured()) {
    return FALLBACK_BACKDROPS;
  }

  try {
    const [trendingRes, popularRes] = await Promise.all([
      tmdbFetchJson<TmdbDiscoverResponse>(
        "/trending/movie/week",
        { language: "en-US" },
        BACKDROP_REVALIDATE_SEC
      ),
      tmdbFetchJson<TmdbDiscoverResponse>(
        "/movie/popular",
        { language: "en-US", page: "1" },
        BACKDROP_REVALIDATE_SEC
      ),
    ]);

    const currentYear = new Date().getFullYear();
    const seen = new Set<number>();
    const collected: BackdropMovie[] = [];

    const addFromList = (
      items: TmdbDiscoverMovie[],
      defaultLabel: "Trending" | "Popular",
      maxToAdd: number
    ) => {
      let added = 0;
      for (const raw of items) {
        if (added >= maxToAdd) break;
        if (!raw.id || !raw.title || !raw.backdrop_path || !raw.poster_path) {
          continue;
        }
        if (seen.has(raw.id)) continue;
        const year = Number(raw.release_date?.slice(0, 4));
        if (!year || Number.isNaN(year)) continue;

        seen.add(raw.id);
        const label: "Trending" | "Popular" | "Recent" =
          year >= currentYear && defaultLabel === "Popular"
            ? "Recent"
            : defaultLabel;

        collected.push({
          id: raw.id,
          title: raw.title,
          releaseYear: year,
          backdropUrl: `${TMDB_IMAGE_BASE}/w1280${raw.backdrop_path}`,
          posterUrl: `${TMDB_IMAGE_BASE}/w154${raw.poster_path}`,
          label,
        });
        added++;
      }
    };

    addFromList(trendingRes.results ?? [], "Trending", 6);
    addFromList(popularRes.results ?? [], "Popular", 4);

    if (collected.length >= 6) {
      backdropCache = {
        value: collected,
        expiresAt: now + WARM_BACKDROP_TTL_MS,
      };
      return collected;
    }
  } catch {
    // Graceful fallback if TMDB is temporarily unavailable
  }

  return FALLBACK_BACKDROPS;
}

const GUIDE_REVALIDATE_SEC = 43200; // 12 hours in Next.js Data Cache

/**
 * Fetches live TMDB movies for the curated SEO guide pages (cached 12h in Next.js Data Cache),
 * gracefully falling back to the provided curated list if TMDB is unconfigured or unavailable.
 */
export async function fetchCuratedGuideList(
  params: Record<string, string>,
  limit: number,
  fallback: MovieRecord[]
): Promise<MovieRecord[]> {
  if (!isTmdbConfigured() || Date.now() < tmdbCircuitOpenUntil) {
    return fallback.slice(0, limit);
  }

  try {
    const query: Record<string, string> = {
      include_adult: "false",
      include_video: "false",
      language: "en-US",
      "with_runtime.gte": "60",
      page: "1",
      ...params,
    };

    const data = await tmdbFetchJson<TmdbDiscoverResponse>(
      "/discover/movie",
      query,
      GUIDE_REVALIDATE_SEC
    );

    const mapped = (data.results ?? [])
      .map((m) => mapTmdbMovie(m, "discover"))
      .filter(
        (m): m is MovieRecord =>
          m !== null && Boolean(m.posterUrl) && Boolean(m.overview)
      )
      .slice(0, limit);

    if (mapped.length >= Math.min(3, limit)) {
      return mapped.map((m) => ({
        ...m,
        trailerUrl:
          m.trailerUrl ??
          `https://www.youtube.com/results?search_query=${encodeURIComponent(
            `${m.title} ${m.releaseYear} official trailer`
          )}`,
      }));
    }
  } catch {
    // Graceful fallback
  }

  return fallback.slice(0, limit);
}

interface TmdbMovieByIdResponse {
  id: number;
  title: string;
  overview: string;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  original_language?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  runtime?: number | null;
  genres?: Array<{ id: number; name: string }>;
  videos?: {
    results?: Array<{
      key: string;
      site: string;
      type: string;
      official?: boolean;
    }>;
  };
}

/**
 * Fetches specific hand-picked TMDB movies by ID in exact order (cached 24h in Next.js Data Cache),
 * including real posters, runtimes, ratings, and official YouTube trailers.
 */
export async function fetchCuratedMoviesByIds(
  ids: number[],
  fallback: MovieRecord[]
): Promise<MovieRecord[]> {
  if (!isTmdbConfigured() || Date.now() < tmdbCircuitOpenUntil || ids.length === 0) {
    return fallback.slice(0, ids.length || 3);
  }

  try {
    const fetched = await Promise.all(
      ids.map(async (id): Promise<MovieRecord | null> => {
        try {
          const data = await tmdbFetchJson<TmdbMovieByIdResponse>(
            `/movie/${id}`,
            {
              language: "en-US",
              append_to_response: "videos",
            },
            DETAIL_REVALIDATE_SEC
          );

          if (!data?.id || !data.title) return null;
          const releaseYear = Number(data.release_date?.slice(0, 4)) || 2000;
          const genreIds = (data.genres ?? []).map((g) => g.id);
          const genres = (data.genres ?? []).map((g) => g.name);

          const videos = data.videos?.results ?? [];
          const ytTrailer =
            videos.find(
              (v) => v.site === "YouTube" && v.type === "Trailer" && v.official
            ) ??
            videos.find((v) => v.site === "YouTube" && v.type === "Trailer") ??
            videos.find((v) => v.site === "YouTube");

          const trailerUrl = ytTrailer
            ? `https://www.youtube.com/watch?v=${ytTrailer.key}`
            : `https://www.youtube.com/results?search_query=${encodeURIComponent(
              `${data.title} ${releaseYear} official trailer`
            )}`;

          return {
            id: data.id,
            title: data.title,
            releaseYear,
            runtime: typeof data.runtime === "number" && data.runtime > 0 ? data.runtime : null,
            genres: genres.length > 0 ? genres : ["Drama"],
            genreIds,
            language: data.original_language || "en",
            rating:
              typeof data.vote_average === "number" && data.vote_average > 0
                ? Math.round(data.vote_average * 10) / 10
                : null,
            voteCount: data.vote_count ?? 0,
            popularity: data.popularity ?? 0,
            overview: data.overview || "",
            posterUrl: data.poster_path
              ? `${TMDB_IMAGE_BASE}/w500${data.poster_path}`
              : null,
            backdropUrl: data.backdrop_path
              ? `${TMDB_IMAGE_BASE}/w1280${data.backdrop_path}`
              : null,
            trailerUrl,
            source: "tmdb",
          };
        } catch {
          return null;
        }
      })
    );

    const valid = fetched.filter((m): m is MovieRecord => m !== null);
    if (valid.length > 0) {
      return valid;
    }
  } catch {
    // Graceful fallback
  }

  return fallback.slice(0, ids.length);
}

/**
 * Guarantees zero duplicate movies across multiple sections on the same curated guide page.
 * Preserves section order and skips any movie ID already shown in an earlier section.
 */
export function dedupeMoviesAcrossSections(
  sectionPools: Array<{ movies: MovieRecord[]; limit: number }>
): MovieRecord[][] {
  const seenIds = new Set<number>();
  return sectionPools.map(({ movies, limit }) => {
    const unique: MovieRecord[] = [];
    for (const movie of movies) {
      if (unique.length >= limit) break;
      if (seenIds.has(movie.id)) continue;
      seenIds.add(movie.id);
      unique.push(movie);
    }
    return unique;
  });
}

export interface WorldDiscoverPageResult {
  movies: Array<
    MovieRecord & { originCountries: string[]; releaseDate?: string }
  >;
  totalPages: number;
}

/**
 * List-level TMDB `/discover/movie` fetcher for Cinema Around the World.
 * Reuses `tmdbFetchJson` (Next.js Data Cache, in-flight deduplication, 5.5s timeout, 429 circuit breaker)
 * and deliberately avoids per-movie detail calls to keep API usage minimal.
 */
export async function fetchWorldDiscoverPage(
  params: Record<string, string>,
  revalidateSec = 21600,
  inferredOriginCountry?: string
): Promise<WorldDiscoverPageResult> {
  if (!isTmdbConfigured()) {
    throw new Error("TMDB_NOT_CONFIGURED");
  }

  const data = await tmdbFetchJson<TmdbDiscoverResponse>(
    "/discover/movie",
    params,
    revalidateSec
  );

  const movies: Array<
    MovieRecord & { originCountries: string[]; releaseDate?: string }
  > = [];
  for (const raw of data.results ?? []) {
    const mapped = mapTmdbMovie(raw, "discover");
    if (!mapped) continue;
    const rawOrigins = Array.isArray(raw.origin_country)
      ? raw.origin_country.filter((c): c is string => typeof c === "string" && c.length === 2)
      : [];
    const originCountries =
      rawOrigins.length > 0
        ? rawOrigins.map((c) => c.toUpperCase())
        : inferredOriginCountry
          ? [inferredOriginCountry.toUpperCase()]
          : [];
    const releaseDate =
      typeof raw.release_date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(raw.release_date)
        ? raw.release_date
        : undefined;
    movies.push({
      ...mapped,
      releaseDate,
      trailerUrl:
        mapped.trailerUrl ??
        `https://www.youtube.com/results?search_query=${encodeURIComponent(
          `${mapped.title} ${mapped.releaseYear} official trailer`
        )}`,
      originCountries,
    });
  }

  return {
    movies,
    totalPages: Math.max(1, data.total_pages ?? 1),
  };
}

/**
 * Fetches TMDB's Global Trending Movies (week) — strictly labeled as global trending,
 * never misrepresented as country-specific trending.
 */
export async function fetchGlobalTrendingWeek(
  revalidateSec = 10800
): Promise<Array<MovieRecord & { originCountries: string[] }>> {
  if (!isTmdbConfigured()) {
    throw new Error("TMDB_NOT_CONFIGURED");
  }

  const data = await tmdbFetchJson<TmdbDiscoverResponse>(
    "/trending/movie/week",
    { language: "en-US", page: "1" },
    revalidateSec
  );

  const movies: Array<MovieRecord & { originCountries: string[] }> = [];
  for (const raw of data.results ?? []) {
    const mapped = mapTmdbMovie(raw, "discover");
    if (!mapped) continue;
    const originCountries = Array.isArray(raw.origin_country)
      ? raw.origin_country.map((c) => c.toUpperCase())
      : [];
    movies.push({
      ...mapped,
      trailerUrl:
        mapped.trailerUrl ??
        `https://www.youtube.com/results?search_query=${encodeURIComponent(
          `${mapped.title} ${mapped.releaseYear} official trailer`
        )}`,
      originCountries,
    });
  }

  return movies;
}

interface TmdbProductionCountriesResponse {
  production_countries?: Array<{ iso_3166_1?: string; name?: string }>;
  origin_country?: string[];
}

/**
 * Fetches authoritative ISO-3166-1 `production_countries` for a single movie (cached 24h).
 * Used ONLY for ambiguous candidates (e.g. non-native-language titles or UK/US overlap)
 * to guarantee foreign films like concert movies never leak into a country's cinema catalog.
 */
export async function fetchMovieProductionCountries(
  movieId: number
): Promise<string[]> {
  if (!isTmdbConfigured() || Date.now() < tmdbCircuitOpenUntil) {
    return [];
  }

  try {
    const data = await tmdbFetchJson<TmdbProductionCountriesResponse>(
      `/movie/${movieId}`,
      { language: "en-US" },
      DETAIL_REVALIDATE_SEC
    );
    const prod = (data.production_countries ?? [])
      .map((c) => c.iso_3166_1?.toUpperCase())
      .filter((code): code is string => Boolean(code && code.length === 2));
    return Array.from(new Set(prod));
  } catch {
    return [];
  }
}

export interface StrictDiscoveryFilters {
  year_min: number | null;
  year_max: number | null;
  genres: string[];
  min_rating: number;
  hidden_gem: boolean;
  max_runtime?: number | null;
  min_runtime?: number | null;
  exclude_animation?: boolean;
  language?: string | null;
  excluded_genres?: string[];
  family_friendly?: boolean;
  max_certification?: "G" | "PG" | "PG-13" | null;
  seed_title?: string | null;
  keyword_ids?: number[];
  based_on_true_story?: boolean;
  excluded_terms?: string[];
}

const NON_ENGLISH_DISCOVER_LANGUAGES =
  "es|fr|ko|ja|hi|zh|it|de|pt|cn|da|sv|ru|ta|te|ml";

const GENRE_ALIAS_TO_ID: Record<string, number> = {
  ...GENRE_NAME_TO_ID,
  "sci-fi": 878,
  scifi: 878,
  "science fiction": 878,
  "rom-com": 10749,
  romcom: 10749,
  "film noir": 80,
  noir: 80,
  "psychological thriller": 53,
  suspense: 53,
  heist: 80,
  anime: 16,
  animated: 16,
  "coming of age": 18,
  biopic: 36,
  historical: 36,
  martial: 28,
  superhero: 28,
};

export function resolveGenreNameToTmdbId(genreName: string): number | null {
  const key = genreName.trim().toLowerCase();
  if (!key) return null;
  if (GENRE_ALIAS_TO_ID[key]) return GENRE_ALIAS_TO_ID[key];
  // Partial match against canonical GENRE_NAME_TO_ID keys
  for (const [name, id] of Object.entries(GENRE_NAME_TO_ID)) {
    if (key.includes(name) || name.includes(key)) {
      return id;
    }
  }
  return null;
}

function normalizeTitleForComparison(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Resolves a single LLM movie candidate against TMDB using BOTH `title` and
 * `primary_release_year`. Never blindly returns `results[0]`: verifies that the
 * resolved movie's actual release year strictly matches `year` (preventing
 * remake/original decade mismatches such as 1962 vs 1991 Cape Fear).
 */
export async function searchTmdbMovieByTitleAndYear(
  title: string,
  year: number,
  requestId = "ai-pipeline"
): Promise<MovieRecord | null> {
  if (!isTmdbConfigured()) {
    throw new Error("TMDB_NOT_CONFIGURED");
  }

  const cleanTitle = title.trim();
  if (!cleanTitle || !Number.isInteger(year) || year < 1900 || year > 2100) {
    return null;
  }

  try {
    const data = await tmdbFetchJson<TmdbDiscoverResponse>(
      "/search/movie",
      {
        query: cleanTitle,
        primary_release_year: String(year),
        include_adult: "false",
        language: "en-US",
        page: "1",
      },
      DETAIL_REVALIDATE_SEC
    );

    const mapped = (data.results ?? [])
      .map((raw) => mapTmdbMovie(raw, "discover"))
      .filter((m): m is MovieRecord => m !== null && m.releaseYear === year);

    if (mapped.length === 0) {
      return null;
    }

    const targetNorm = normalizeTitleForComparison(cleanTitle);
    const exactTitleMatch = mapped.find(
      (m) => normalizeTitleForComparison(m.title) === targetNorm
    );
    if (exactTitleMatch) {
      return exactTitleMatch;
    }

    // Prefer highest voteCount among year-verified matches
    mapped.sort((a, b) => (b.voteCount ?? 0) - (a.voteCount ?? 0));
    return mapped[0] ?? null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "TMDB_HTTP_404") {
      logStructuredError({
        requestId,
        stage: "tmdb_candidate_search",
        statusCode: 404,
        level: "warn",
        errorMessage: `TMDB returned 404 for candidate "${cleanTitle}" (${year})`,
        meta: { title: cleanTitle, year },
      });
      return null;
    }
    throw err;
  }
}

/**
 * Deterministic `/discover/movie` fallback strictly bound to `filters`.
 * Enforces exact `primary_release_date.gte`, `primary_release_date.lte`,
 * `with_genres`, `vote_average.gte`, and `vote_count.lte` (when `hidden_gem` is true).
 */
export async function discoverMoviesByStrictFilters(
  filters: StrictDiscoveryFilters,
  options?: {
    excludeIds?: number[];
    page?: number;
    requestId?: string;
  }
): Promise<MovieRecord[]> {
  if (!isTmdbConfigured()) {
    throw new Error("TMDB_NOT_CONFIGURED");
  }

  const params: Record<string, string> = {
    include_adult: "false",
    include_video: "false",
    language: "en-US",
    page: String(Math.max(1, Math.min(5, options?.page ?? 1))),
    sort_by: filters.hidden_gem ? "vote_average.desc" : "popularity.desc",
  };

  if (filters.year_min !== null) {
    params["primary_release_date.gte"] = `${filters.year_min}-01-01`;
  }
  if (filters.year_max !== null) {
    params["primary_release_date.lte"] = `${filters.year_max}-12-31`;
  }

  const genreIds = Array.from(
    new Set(
      filters.genres
        .map(resolveGenreNameToTmdbId)
        .filter((id): id is number => id !== null)
    )
  );
  if (genreIds.length > 0) {
    params.with_genres = genreIds.join("|");
  }

  if (filters.keyword_ids && filters.keyword_ids.length > 0) {
    params.with_keywords = filters.keyword_ids.join("|");
    if (!filters.hidden_gem) {
      params.sort_by = "vote_count.desc";
    }
  } else if (filters.based_on_true_story) {
    params.with_keywords = "9672|33722|5565";
    if (!filters.hidden_gem) {
      params.sort_by = "vote_count.desc";
    }
  }

  const withoutGenreIds = new Set<number>();
  if (filters.exclude_animation === true && !genreIds.includes(16)) {
    withoutGenreIds.add(16);
  }
  if (filters.based_on_true_story === true && !genreIds.includes(99)) {
    withoutGenreIds.add(99);
  }
  for (const excludedName of filters.excluded_genres ?? []) {
    const excludedId = resolveGenreNameToTmdbId(excludedName);
    if (excludedId !== null && !genreIds.includes(excludedId)) {
      withoutGenreIds.add(excludedId);
    }
  }
  if (
    (filters.max_certification === "G" || filters.max_certification === "PG") &&
    !genreIds.includes(27)
  ) {
    withoutGenreIds.add(27);
  }
  if (withoutGenreIds.size > 0) {
    params.without_genres = Array.from(withoutGenreIds).join(",");
  }

  const isNonEnglishQuery = Boolean(filters.language) && filters.language !== "en";
  if (filters.language === "non-en") {
    params.with_original_language = NON_ENGLISH_DISCOVER_LANGUAGES;
  } else if (filters.language) {
    params.with_original_language = filters.language;
  }

  if (filters.max_certification) {
    params.certification_country = "US";
    params["certification.lte"] = filters.max_certification;
  }

  let minRating = Math.max(5.0, Math.min(8.5, filters.min_rating || 6.5));
  if (filters.based_on_true_story) {
    minRating = genreIds.includes(27)
      ? Math.min(minRating, 6.0)
      : Math.min(minRating, 6.5);
  }
  params["vote_average.gte"] = minRating.toFixed(1);

  if (filters.hidden_gem) {
    params["vote_count.gte"] = isNonEnglishQuery ? "20" : "80";
    params["vote_count.lte"] = "2500";
  } else if (filters.based_on_true_story) {
    params["vote_count.gte"] = isNonEnglishQuery
      ? "40"
      : genreIds.includes(27)
      ? "120"
      : "150";
  } else {
    params["vote_count.gte"] = isNonEnglishQuery ? "50" : "250";
  }

  if (typeof filters.max_runtime === "number" && filters.max_runtime > 0) {
    params["with_runtime.lte"] = String(Math.round(filters.max_runtime));
    const minRuntime =
      typeof filters.min_runtime === "number" && filters.min_runtime > 0
        ? filters.min_runtime
        : 60;
    params["with_runtime.gte"] = String(Math.round(minRuntime));
  } else if (typeof filters.min_runtime === "number" && filters.min_runtime > 0) {
    params["with_runtime.gte"] = String(Math.round(filters.min_runtime));
  }

  const data = await tmdbFetchJson<TmdbDiscoverResponse>(
    "/discover/movie",
    params,
    DISCOVER_REVALIDATE_SEC
  );

  const excludeSet = new Set(options?.excludeIds ?? []);
  return (data.results ?? [])
    .map((raw) => mapTmdbMovie(raw, "discover"))
    .filter((m): m is MovieRecord => {
      if (m === null || excludeSet.has(m.id)) return false;
      if (filters.language === "non-en" && m.language === "en") return false;
      return true;
    });
}
