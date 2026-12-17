import { NextResponse } from "next/server";
import { createRequestId } from "@/lib/logger";

const VALID_MISS_REASONS = new Set([
  "wrong_vibe",
  "too_mainstream",
  "wrong_era_or_runtime",
  "already_seen",
]);

const VALID_SPOT_ON_REASONS = new Set([
  "matched_mood",
  "fresh_discovery",
  "love_genre_era",
  "watching_tonight",
]);

const VALID_MODES = new Set(["3step", "ai_vibe", "similar"]);

function sanitizeScoreTrace(raw: unknown): Record<string, number | string> | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const numericFields = [
    "mood",
    "quality",
    "occasion",
    "discovery",
    "intentScore",
    "personalTaste",
    "noveltyBonus",
    "finalScore",
  ] as const;

  const out: Record<string, number | string> = {};
  for (const field of numericFields) {
    const val = obj[field];
    if (typeof val === "number" && Number.isFinite(val)) {
      out[field] = Math.round(val * 1000) / 1000;
    }
  }
  if (typeof obj.retrievalSource === "string" && obj.retrievalSource.trim()) {
    out.retrievalSource = obj.retrievalSource.trim().slice(0, 24);
  }
  return Object.keys(out).length > 0 ? out : null;
}

export async function POST(req: Request) {
  const requestId = createRequestId();

  let body: {
    prompt?: unknown;
    rating?: unknown;
    missReason?: unknown;
    spotOnReason?: unknown;
    mode?: unknown;
    mood?: unknown;
    occasion?: unknown;
    discoveryMode?: unknown;
    slotRole?: unknown;
    primaryMovieId?: unknown;
    timeToFeedbackMs?: unknown;
    scoreTrace?: unknown;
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
  const spotOnReason =
    typeof body.spotOnReason === "string" &&
    VALID_SPOT_ON_REASONS.has(body.spotOnReason)
      ? body.spotOnReason
      : null;
  const mode =
    typeof body.mode === "string" && VALID_MODES.has(body.mode)
      ? body.mode
      : null;
  const mood =
    typeof body.mood === "string" ? body.mood.trim().slice(0, 32) || null : null;
  const occasion =
    typeof body.occasion === "string"
      ? body.occasion.trim().slice(0, 32) || null
      : null;
  const discoveryMode =
    typeof body.discoveryMode === "string"
      ? body.discoveryMode.trim().slice(0, 32) || null
      : null;
  const slotRole =
    typeof body.slotRole === "string"
      ? body.slotRole.trim().slice(0, 24) || null
      : null;
  const primaryMovieId =
    typeof body.primaryMovieId === "number" && Number.isInteger(body.primaryMovieId)
      ? body.primaryMovieId
      : null;
  const timeToFeedbackMs =
    typeof body.timeToFeedbackMs === "number" &&
    Number.isFinite(body.timeToFeedbackMs) &&
    body.timeToFeedbackMs >= 0
      ? Math.min(3_600_000, Math.round(body.timeToFeedbackMs))
      : null;
  const scoreTrace = sanitizeScoreTrace(body.scoreTrace);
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
      stage: "recommendation_feedback",
      mode,
      rating: body.rating,
      missReason,
      spotOnReason,
      mood,
      occasion,
      discoveryMode,
      slotRole,
      primaryMovieId,
      timeToFeedbackMs,
      prompt,
      movieIds,
      movieTitles,
      scoreTrace,
      filters: body.filters ?? null,
    })
  );

  return NextResponse.json({ ok: true, requestId }, { status: 200 });
}
