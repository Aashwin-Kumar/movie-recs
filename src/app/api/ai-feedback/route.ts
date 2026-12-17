import { NextResponse } from "next/server";
import { createRequestId } from "@/lib/logger";

const VALID_MISS_REASONS = new Set([
  "wrong_vibe",
  "too_mainstream",
  "wrong_era_or_runtime",
  "already_seen",
]);

export async function POST(req: Request) {
  const requestId = createRequestId();

  let body: {
    prompt?: unknown;
    rating?: unknown;
    missReason?: unknown;
    movieIds?: unknown;
    movieTitles?: unknown;
    filters?: unknown;
    requestId?: unknown;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload.", requestId },
      { status: 400 }
    );
  }

  if (body.rating !== "spot_on" && body.rating !== "missed") {
    return NextResponse.json(
      {
        error: "rating must be 'spot_on' or 'missed'.",
        code: "INVALID_RATING",
        requestId,
      },
      { status: 400 }
    );
  }

  const prompt =
    typeof body.prompt === "string" ? body.prompt.trim().slice(0, 260) : "";
  const missReason =
    typeof body.missReason === "string" && VALID_MISS_REASONS.has(body.missReason)
      ? body.missReason
      : null;
  const movieIds = Array.isArray(body.movieIds)
    ? body.movieIds
        .filter((id): id is number => typeof id === "number" && Number.isInteger(id))
        .slice(0, 6)
    : [];
  const movieTitles = Array.isArray(body.movieTitles)
    ? body.movieTitles
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 120))
        .slice(0, 6)
    : [];
  const aiRequestId =
    typeof body.requestId === "string" ? body.requestId.slice(0, 80) : null;

  // Structured single-line JSON telemetry for Cloudflare Workers Logs / analytics
  console.info(
    JSON.stringify({
      level: "info",
      timestamp: new Date().toISOString(),
      requestId,
      aiRequestId,
      stage: "ai_feedback",
      rating: body.rating,
      missReason,
      prompt,
      movieIds,
      movieTitles,
      filters: body.filters ?? null,
    })
  );

  return NextResponse.json({ ok: true, requestId }, { status: 200 });
}
