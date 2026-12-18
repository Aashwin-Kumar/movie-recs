import { NextResponse } from "next/server";
import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import { createRequestId, logStructuredError } from "@/lib/logger";
import {
  rankRecommendations,
  refreshExplanationsAfterEnrichment,
} from "@/lib/engine";
import {
  enrichTopTmdbMovies,
  fetchMultiSourceCandidates,
  isTmdbConfigured,
} from "@/lib/tmdb";
import type {
  ContentFormat,
  DiscoveryMode,
  ExposurePenaltyInput,
  MoodId,
  OccasionId,
  RecommendationRequest,
  RecommendationResponse,
  ReleasePeriod,
  RetrievalCursorState,
  RuntimePreference,
  TasteFeatureInput,
} from "@/types/movie";

const VALID_MOODS = new Set<MoodId>([
  "funny",
  "feel-good",
  "mind-bending",
  "emotional",
  "suspenseful",
  "action",
  "relaxing",
  "adventurous",
  "horror",
  "romantic",
  "crime",
  "mystery",
]);

const VALID_OCCASIONS = new Set<OccasionId>([
  "alone",
  "partner",
  "friends",
  "family",
]);

const VALID_DISCOVERY = new Set<DiscoveryMode>([
  "popular",
  "balanced",
  "hidden-gems",
]);

const VALID_RUNTIME = new Set<RuntimePreference>([
  "any",
  "short",
  "standard",
  "epic",
]);

const VALID_PERIOD = new Set<ReleasePeriod>([
  "any",
  "recent",
  "2010s",
  "2000s",
  "classic",
]);

const VALID_FORMAT = new Set<ContentFormat>([
  "movies",
  "animation",
  "all",
]);

function sanitizeExposurePenalties(raw: unknown): ExposurePenaltyInput[] {
  if (!Array.isArray(raw)) return [];
  const out: ExposurePenaltyInput[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as ExposurePenaltyInput).movieId === "number"
    ) {
      const ep = item as ExposurePenaltyInput;
      out.push({
        movieId: ep.movieId,
        softHardCooldown: Boolean(ep.softHardCooldown),
        passivePenalty:
          typeof ep.passivePenalty === "number" && Number.isFinite(ep.passivePenalty)
            ? Math.max(0, Math.min(0.4, ep.passivePenalty))
            : 0,
      });
    }
    if (out.length >= 150) break;
  }
  return out;
}

function sanitizeTasteVector(raw: unknown): TasteFeatureInput[] {
  if (!Array.isArray(raw)) return [];
  const out: TasteFeatureInput[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as TasteFeatureInput).key === "string" &&
      typeof (item as TasteFeatureInput).weight === "number" &&
      Number.isFinite((item as TasteFeatureInput).weight)
    ) {
      const tf = item as TasteFeatureInput;
      out.push({
        key: tf.key.slice(0, 48),
        weight: Math.max(-10, Math.min(10, tf.weight)),
      });
    }
    if (out.length >= 40) break;
  }
  return out;
}

function sanitizeCursor(raw: unknown): RetrievalCursorState | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<RetrievalCursorState>;
  if (typeof c.nextPage !== "number" || typeof c.strategyIndex !== "number") {
    return null;
  }
  return {
    nextPage: Math.max(1, Math.min(20, Math.floor(c.nextPage))),
    strategyIndex: Math.max(0, Math.min(10, Math.floor(c.strategyIndex))),
    totalPagesKnown:
      typeof c.totalPagesKnown === "number"
        ? Math.max(1, Math.min(20, Math.floor(c.totalPagesKnown)))
        : 10,
  };
}

function sanitizeRequest(raw: Partial<RecommendationRequest>): RecommendationRequest {
  return {
    mood: VALID_MOODS.has(raw.mood as MoodId) ? (raw.mood as MoodId) : "feel-good",
    occasion: VALID_OCCASIONS.has(raw.occasion as OccasionId)
      ? (raw.occasion as OccasionId)
      : "alone",
    discoveryMode: VALID_DISCOVERY.has(raw.discoveryMode as DiscoveryMode)
      ? (raw.discoveryMode as DiscoveryMode)
      : "balanced",
    format: VALID_FORMAT.has(raw.format as ContentFormat)
      ? (raw.format as ContentFormat)
      : (raw.format as string) === "anime" || (raw.format as string) === "cartoons"
      ? "animation"
      : "movies",
    genre: typeof raw.genre === "string" ? raw.genre.trim().slice(0, 40) : "",
    language:
      typeof raw.language === "string" ? raw.language.trim().slice(0, 10) : "en",
    runtime: VALID_RUNTIME.has(raw.runtime as RuntimePreference)
      ? (raw.runtime as RuntimePreference)
      : "any",
    releasePeriod: VALID_PERIOD.has(raw.releasePeriod as ReleasePeriod)
      ? (raw.releasePeriod as ReleasePeriod)
      : "any",
    excludeIds: Array.isArray(raw.excludeIds)
      ? raw.excludeIds.filter((n): n is number => typeof n === "number").slice(0, 500)
      : [],
    previouslyShownIds: Array.isArray(raw.previouslyShownIds)
      ? raw.previouslyShownIds
          .filter((n): n is number => typeof n === "number")
          .slice(0, 200)
      : [],
    moreLikeMovie: raw.moreLikeMovie ?? null,
    personalInterests: raw.personalInterests,
    seed: typeof raw.seed === "number" ? raw.seed : 0,
    region:
      typeof raw.region === "string" && /^[a-zA-Z]{2}$/.test(raw.region.trim())
        ? raw.region.trim().toUpperCase()
        : undefined,
    exposurePenalties: sanitizeExposurePenalties(raw.exposurePenalties),
    tasteVector: sanitizeTasteVector(raw.tasteVector),
    sessionNegativeFeatures: Array.isArray(raw.sessionNegativeFeatures)
      ? raw.sessionNegativeFeatures
          .filter((s): s is string => typeof s === "string")
          .map((s) => s.slice(0, 48))
          .slice(0, 30)
      : [],
    cursor: sanitizeCursor(raw.cursor),
    relatedSeedMovie:
      raw.relatedSeedMovie &&
      typeof raw.relatedSeedMovie.id === "number" &&
      typeof raw.relatedSeedMovie.title === "string"
        ? {
            id: raw.relatedSeedMovie.id,
            title: raw.relatedSeedMovie.title.slice(0, 120),
            genreIds: Array.isArray(raw.relatedSeedMovie.genreIds)
              ? raw.relatedSeedMovie.genreIds
                  .filter((n): n is number => typeof n === "number")
                  .slice(0, 6)
              : [],
          }
        : null,
    noveltyBias:
      typeof raw.noveltyBias === "number" && Number.isFinite(raw.noveltyBias)
        ? Math.max(-0.06, Math.min(0.06, raw.noveltyBias))
        : undefined,
  };
}

export async function POST(req: Request) {
  const requestId = createRequestId();
  let body: Partial<RecommendationRequest> = {};
  try {
    body = (await req.json()) as Partial<RecommendationRequest>;
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const request = sanitizeRequest(body);

  // Detect region: explicit user choice -> Cloudflare geo header -> US fallback
  const cfCountry = req.headers.get("cf-ipcountry")?.trim().toUpperCase();
  const region =
    request.region ??
    (cfCountry &&
    cfCountry !== "XX" &&
    cfCountry !== "T1" &&
    /^[A-Z]{2}$/.test(cfCountry)
      ? cfCountry
      : null) ??
    "US";

  let pool = FALLBACK_MOVIES;
  let source: "tmdb" | "curated" = "curated";
  let apiNotice: string | null = null;
  let nextCursor: RetrievalCursorState | undefined;

  if (isTmdbConfigured()) {
    try {
      const fetched = await fetchMultiSourceCandidates(request, region);
      nextCursor = fetched.nextCursor;
      request.serverAppliedFilters = fetched.serverAppliedFilters;

      if (fetched.movies.length >= 3) {
        pool = fetched.movies;
        source = "tmdb";
      } else if (fetched.movies.length > 0) {
        pool = [...fetched.movies, ...FALLBACK_MOVIES];
        source = "tmdb";
      } else {
        apiNotice =
          "Live catalog had few exact matches, so we're showing picks from our curated collection.";
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : "UNKNOWN";
      const statusMatch = code.match(/TMDB_HTTP_(\d{3})/);
      logStructuredError({
        requestId,
        stage: "recommendations_tmdb_fetch",
        statusCode:
          code === "TMDB_RATE_LIMIT"
            ? 429
            : code === "TMDB_TIMEOUT"
            ? 504
            : statusMatch
            ? Number(statusMatch[1])
            : 502,
        errorMessage: code,
      });
      apiNotice =
        code === "TMDB_RATE_LIMIT"
          ? "Movie database is momentarily busy, so we are using our fast offline catalog to keep you discovering."
          : "Live movie API is temporarily unreachable. Showing curated offline recommendations.";
    }
  }

  const ranked = rankRecommendations(pool, request);

  // Enrich ONLY the final 3 TMDB picks (cached 24h in Next.js Data Cache)
  const enriched =
    source === "tmdb"
      ? await enrichTopTmdbMovies(ranked.recommendations, region)
      : ranked.recommendations;

  // Refresh explanations with newly enriched runtime & verified certification
  const recommendations = refreshExplanationsAfterEnrichment(enriched, request);

  const payload: RecommendationResponse = {
    recommendations,
    source,
    relaxationNotice: ranked.relaxationNotice,
    apiNotice,
    totalCandidates: ranked.totalCandidates,
    nextCursor,
    rankingMs: ranked.rankingMs,
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=30",
    },
  });
}
