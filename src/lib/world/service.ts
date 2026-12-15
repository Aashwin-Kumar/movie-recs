import {
  fetchMovieProductionCountries,
  fetchWorldDiscoverPage,
} from "../tmdb.ts";
import { WORLD_RANKING_CONFIG } from "./config.ts";
import { getCountryByCode } from "./countries.ts";
import { buildWorldDiscoverQuery } from "./queryBuilder.ts";
import { rankAndSelectWorldMovies } from "./ranking.ts";
import type {
  WorldDiscoveryQuery,
  WorldDiscoveryResult,
  WorldMovieCandidate,
} from "./types.ts";
import { validateAndDedupeCandidates } from "./validation.ts";

interface WarmCacheEntry<T> {
  value: T;
  expiresAt: number;
}

const discoveryWarmCache = new Map<string, WarmCacheEntry<WorldDiscoveryResult>>();
const discoveryInFlight = new Map<string, Promise<WorldDiscoveryResult>>();

function getWarmCache(key: string): WorldDiscoveryResult | null {
  const entry = discoveryWarmCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    discoveryWarmCache.delete(key);
    return null;
  }
  return entry.value;
}

function setWarmCache(key: string, value: WorldDiscoveryResult): void {
  if (discoveryWarmCache.size >= WORLD_RANKING_CONFIG.cache.maxWarmEntries) {
    const oldestKey = discoveryWarmCache.keys().next().value;
    if (oldestKey) discoveryWarmCache.delete(oldestKey);
  }
  discoveryWarmCache.set(key, {
    value,
    expiresAt: Date.now() + WORLD_RANKING_CONFIG.cache.warmMemoryTtlMs,
  });
}

export function clearWorldDiscoveryWarmCache(): void {
  discoveryWarmCache.clear();
  discoveryInFlight.clear();
}

export interface DiscoverServiceDependencies {
  fetchDiscoverPage?: typeof fetchWorldDiscoverPage;
  fetchProductionCountries?: typeof fetchMovieProductionCountries;
}

/**
 * Verifies authoritative `production_countries` ONLY for ambiguous candidates
 * (films whose original language is not in the selected country's primary languages).
 * Cached 24h in Next.js Data Cache.
 */
async function enrichAmbiguousProductionCountries(
  candidates: WorldMovieCandidate[],
  country: ReturnType<typeof getCountryByCode>,
  fetcher: typeof fetchMovieProductionCountries
): Promise<WorldMovieCandidate[]> {
  if (!country || candidates.length === 0) return candidates;

  const needsCheck = candidates.filter((m) => {
    if (
      Array.isArray(m.productionCountries) &&
      m.productionCountries.length > 0
    ) {
      return false;
    }
    const lang = (m.language ?? "").toLowerCase();
    const isNative = country.primaryLanguages.includes(lang);
    return !isNative;
  });

  if (needsCheck.length === 0) return candidates;

  const toVerify = needsCheck.slice(0, 8);
  const verifiedMap = new Map<number, string[]>();

  await Promise.all(
    toVerify.map(async (movie) => {
      const prod = await fetcher(movie.id);
      verifiedMap.set(movie.id, prod);
    })
  );

  return candidates.map((movie) => {
    if (!verifiedMap.has(movie.id)) return movie;
    return {
      ...movie,
      productionCountries: verifiedMap.get(movie.id),
    };
  });
}

/**
 * Reusable server-side country discovery engine for Cinema Around the World.
 * Powers both `just-released` and `popular` collections across all 12 countries.
 */
export async function discoverWorldCinema(
  query: WorldDiscoveryQuery,
  deps: DiscoverServiceDependencies = {}
): Promise<WorldDiscoveryResult> {
  const country =
    query.country === "ALL" ? null : getCountryByCode(query.country);
  const decade = query.decade ?? "any";
  const safePage = Math.max(
    1,
    Math.min(
      WORLD_RANKING_CONFIG.cache.maxPageNumber,
      Math.floor(query.page || 1)
    )
  );
  const limit = Math.max(
    1,
    Math.min(20, query.limit ?? WORLD_RANKING_CONFIG.cache.defaultPageSize)
  );
  const excludeSet = new Set<number>(query.excludeIds ?? []);

  const built = buildWorldDiscoverQuery({
    country,
    category: query.category,
    decade,
    page: safePage,
  });

  const fullCacheKey = `${built.cacheKey}:l${limit}:ex${
    excludeSet.size > 0
      ? Array.from(excludeSet)
          .sort((a, b) => a - b)
          .slice(0, 60)
          .join(",")
      : "0"
  }`;

  const onCloudflare =
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !==
      "undefined" ||
    (typeof navigator !== "undefined" &&
      navigator.userAgent === "Cloudflare-Workers");

  const cached = getWarmCache(fullCacheKey);
  if (cached) {
    return { ...cached, cacheHit: true };
  }

  if (!onCloudflare) {
    const inFlight = discoveryInFlight.get(fullCacheKey);
    if (inFlight) {
      const shared = await inFlight;
      return { ...shared, cacheHit: true };
    }
  }

  const fetcher = deps.fetchDiscoverPage ?? fetchWorldDiscoverPage;
  const prodFetcher =
    deps.fetchProductionCountries ??
    (deps.fetchDiscoverPage ? async () => [] : fetchMovieProductionCountries);

  const task = (async (): Promise<WorldDiscoveryResult> => {
    try {
      const pageRes = await fetcher(
        built.params,
        WORLD_RANKING_CONFIG.cache.discoverRevalidateSec,
        country?.code
      );

      let rawCandidates: WorldMovieCandidate[] =
        await enrichAmbiguousProductionCountries(
          pageRes.movies,
          country,
          prodFetcher
        );
      let totalPages = pageRes.totalPages;

      let validation = validateAndDedupeCandidates(rawCandidates, {
        country,
        category: query.category,
        excludeIds: excludeSet,
      });

      if (validation.valid.length < 6 && rawCandidates.length > 0 && country) {
        validation = validateAndDedupeCandidates(rawCandidates, {
          country,
          category: query.category,
          excludeIds: excludeSet,
          minVoteOverride: query.category === "just-released" ? 5 : 15,
        });
      }

      if (
        validation.valid.length < limit &&
        totalPages > safePage &&
        safePage === 1
      ) {
        const page2Built = buildWorldDiscoverQuery({
          country,
          category: query.category,
          decade,
          page: 2,
        });
        try {
          const page2Res = await fetcher(
            page2Built.params,
            WORLD_RANKING_CONFIG.cache.discoverRevalidateSec,
            country?.code
          );
          const page2Enriched = await enrichAmbiguousProductionCountries(
            page2Res.movies,
            country,
            prodFetcher
          );
          rawCandidates = [...rawCandidates, ...page2Enriched];
          totalPages = Math.max(totalPages, page2Res.totalPages);
          validation = validateAndDedupeCandidates(rawCandidates, {
            country,
            category: query.category,
            excludeIds: excludeSet,
            minVoteOverride:
              validation.valid.length < 4 && country
                ? query.category === "just-released"
                  ? 5
                  : 15
                : undefined,
          });
        } catch {
          // Keep page 1 candidates on page 2 failure
        }
      }

      const ranked = rankAndSelectWorldMovies(validation.valid, {
        country,
        category: query.category,
        decade,
        limit,
      });

      const notice =
        ranked.length === 0
          ? country
            ? `No verified ${country.demonym} films matched this collection right now.`
            : "No verified films matched this collection."
          : ranked.length < Math.min(3, limit) && country
            ? `Showing ${ranked.length} verified ${country.demonym} ${
                ranked.length === 1 ? "title" : "titles"
              } without substituting unrelated films.`
            : null;

      const result: WorldDiscoveryResult = {
        movies: ranked,
        country,
        category: query.category,
        decade,
        page: safePage,
        hasMore:
          safePage <
            Math.min(totalPages, WORLD_RANKING_CONFIG.cache.maxPageNumber) &&
          ranked.length > 0,
        totalCandidates: validation.valid.length,
        cacheHit: false,
        notice,
      };

      setWarmCache(fullCacheKey, result);
      return result;
    } catch (err) {
      const code = err instanceof Error ? err.message : "UNKNOWN";
      console.error(`[WorldCinema] TMDB discovery failed (${fullCacheKey}): ${code}`);
      const notice =
        code === "TMDB_RATE_LIMIT"
          ? "The movie database is momentarily busy. Please retry in a few seconds."
          : code === "TMDB_NOT_CONFIGURED"
            ? "Live cinema discovery requires TMDB credentials on the server."
            : "Unable to load live cinema data right now. Please try again shortly.";

      return {
        movies: [],
        country,
        category: query.category,
        decade,
        page: safePage,
        hasMore: false,
        totalCandidates: 0,
        cacheHit: false,
        notice,
      };
    } finally {
      if (!onCloudflare) {
        discoveryInFlight.delete(fullCacheKey);
      }
    }
  })();

  if (!onCloudflare) {
    discoveryInFlight.set(fullCacheKey, task);
  }
  return task;
}
