import { NextRequest, NextResponse } from "next/server";
import {
  VALID_WORLD_CATEGORIES,
  VALID_WORLD_DECADES,
  WORLD_RANKING_CONFIG,
} from "@/lib/world/config";
import { getCountryByCode } from "@/lib/world/countries";
import { discoverWorldCinema } from "@/lib/world/service";
import type {
  WorldCategoryId,
  WorldCountryCode,
  WorldDecadeFilter,
} from "@/lib/world/types";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const rawCountry = (searchParams.get("country") ?? "JP").toUpperCase();
  const country: WorldCountryCode | "ALL" =
    rawCountry === "ALL"
      ? "ALL"
      : (getCountryByCode(rawCountry)?.code ?? "JP");

  const rawCategory = (searchParams.get("category") ?? "popular").toLowerCase();
  const category: WorldCategoryId = VALID_WORLD_CATEGORIES.has(
    rawCategory as WorldCategoryId
  )
    ? (rawCategory as WorldCategoryId)
    : "popular";

  const rawDecade = (searchParams.get("decade") ?? "any").toLowerCase();
  const decade: WorldDecadeFilter = VALID_WORLD_DECADES.has(
    rawDecade as WorldDecadeFilter
  )
    ? (rawDecade as WorldDecadeFilter)
    : "any";

  const rawPage = Number(searchParams.get("page") ?? "1");
  const page = Number.isFinite(rawPage)
    ? Math.max(1, Math.min(WORLD_RANKING_CONFIG.cache.maxPageNumber, Math.floor(rawPage)))
    : 1;

  const rawLimit = Number(
    searchParams.get("limit") ?? String(WORLD_RANKING_CONFIG.cache.defaultPageSize)
  );
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(18, Math.floor(rawLimit)))
    : WORLD_RANKING_CONFIG.cache.defaultPageSize;

  const rawExclude = searchParams.get("excludeIds") ?? "";
  const excludeIds = rawExclude
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 120);

  const result = await discoverWorldCinema({
    country,
    category,
    decade,
    page,
    limit,
    excludeIds,
  });

  return NextResponse.json(result, {
    status: 200,
    headers: {
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
    },
  });
}
