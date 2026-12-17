import { NextResponse } from "next/server";
import { createRequestId } from "@/lib/logger";
import {
  VALID_SOCIAL_SIGNAL_ACTIONS,
  getLiveSocialProofStats,
  recordSocialProofSignal,
  type SocialSignalAction,
} from "@/lib/socialProofStore";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawIds = searchParams.get("ids") ?? "";

  const ids = rawIds
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 12);

  if (ids.length === 0) {
    return NextResponse.json(
      { stats: {}, source: "memory" },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  }

  const { stats, source } = await getLiveSocialProofStats(ids);
  return NextResponse.json(
    { stats, source },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
      },
    }
  );
}

export async function POST(req: Request) {
  const requestId = createRequestId();

  let body: {
    tmdbId?: unknown;
    action?: unknown;
    sessionId?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload.", code: "INVALID_JSON", requestId },
      { status: 400 }
    );
  }

  const tmdbId =
    typeof body.tmdbId === "number" && Number.isInteger(body.tmdbId) && body.tmdbId > 0
      ? body.tmdbId
      : null;
  if (tmdbId === null) {
    return NextResponse.json(
      { error: "tmdbId must be a positive integer.", code: "INVALID_TMDB_ID", requestId },
      { status: 400 }
    );
  }

  if (
    typeof body.action !== "string" ||
    !VALID_SOCIAL_SIGNAL_ACTIONS.has(body.action as SocialSignalAction)
  ) {
    return NextResponse.json(
      { error: "Invalid action.", code: "INVALID_ACTION", requestId },
      { status: 400 }
    );
  }

  const sessionId =
    typeof body.sessionId === "string" && body.sessionId.trim().length > 0
      ? body.sessionId.trim().slice(0, 128)
      : "anonymous";

  const result = await recordSocialProofSignal({
    tmdbId,
    action: body.action as SocialSignalAction,
    sessionId,
  });

  return NextResponse.json(
    { ok: true, ...result, requestId },
    { status: 200 }
  );
}
