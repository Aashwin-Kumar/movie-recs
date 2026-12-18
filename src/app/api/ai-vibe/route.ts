import { NextResponse } from "next/server";
import { runDeterministicAiPipeline } from "@/lib/aiPipeline";
import { validateVibeInput } from "@/lib/inputGate";
import { createRequestId, logStructuredError } from "@/lib/logger";
import type { WatchingWithMode } from "@/lib/vibeMeter";

const VALID_WATCHING_WITH = new Set<WatchingWithMode>([
  "solo",
  "date",
  "friends",
  "family",
]);

export async function POST(req: Request) {
  const requestId = createRequestId();

  let body: {
    prompt?: unknown;
    excludeTmdbIds?: unknown;
    excludeIds?: unknown;
    excludeTitles?: unknown;
    preferenceHints?: unknown;
    region?: unknown;
    watchingWith?: unknown;
  };
  try {
    body = (await req.json()) as {
      prompt?: unknown;
      excludeTmdbIds?: unknown;
      excludeIds?: unknown;
      excludeTitles?: unknown;
      preferenceHints?: unknown;
      region?: unknown;
      watchingWith?: unknown;
    };
  } catch {
    logStructuredError({
      requestId,
      stage: "ai_vibe_request_parse",
      statusCode: 400,
      level: "warn",
      errorMessage: "Invalid JSON request payload.",
    });
    return NextResponse.json(
      {
        error: "Invalid request payload.",
        code: "INVALID_JSON",
        requestId,
      },
      { status: 400 }
    );
  }

  // Zero-token input gate: reject before any LLM or TMDB call is made
  const gate = validateVibeInput(body.prompt);
  if (!gate.ok) {
    return NextResponse.json(
      {
        error: gate.message,
        code: gate.code,
        requestId,
      },
      { status: 400 }
    );
  }

  const rawIds = Array.isArray(body.excludeTmdbIds)
    ? body.excludeTmdbIds
    : Array.isArray(body.excludeIds)
    ? body.excludeIds
    : [];

  const excludeIds = Array.from(
    new Set(
      rawIds.filter(
        (id): id is number => typeof id === "number" && Number.isInteger(id)
      )
    )
  ).slice(0, 200);

  const excludeTitles = Array.isArray(body.excludeTitles)
    ? body.excludeTitles
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 120))
        .slice(0, 24)
    : [];

  const preferenceHints = Array.isArray(body.preferenceHints)
    ? body.preferenceHints
        .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
        .map((h) => h.trim().slice(0, 120))
        .slice(0, 3)
    : [];

  const cfCountry = req.headers.get("cf-ipcountry")?.trim().toUpperCase();
  const bodyRegion =
    typeof body.region === "string" && /^[A-Za-z]{2}$/.test(body.region.trim())
      ? body.region.trim().toUpperCase()
      : null;
  const region =
    bodyRegion ??
    (cfCountry &&
    cfCountry !== "XX" &&
    cfCountry !== "T1" &&
    /^[A-Z]{2}$/.test(cfCountry)
      ? cfCountry
      : null) ??
    "US";

  const watchingWith: WatchingWithMode =
    typeof body.watchingWith === "string" &&
    VALID_WATCHING_WITH.has(body.watchingWith as WatchingWithMode)
      ? (body.watchingWith as WatchingWithMode)
      : "solo";

  const result = await runDeterministicAiPipeline(gate.normalized, {
    excludeIds,
    excludeTitles,
    preferenceHints,
    region,
    watchingWith,
    requestId,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        code: result.code,
        requestId: result.requestId,
      },
      { status: result.statusCode }
    );
  }

  return NextResponse.json(
    {
      requestId: result.requestId,
      model: result.model,
      vibe_summary: result.vibe_summary,
      summary: result.vibe_summary,
      filters: result.filters,
      recommendations: result.recommendations,
      source: result.source,
      verifiedFromAiCount: result.verifiedFromAiCount,
      backfilledCount: result.backfilledCount,
      relaxation_notice: result.relaxation_notice,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "private, max-age=30",
      },
    }
  );
}
