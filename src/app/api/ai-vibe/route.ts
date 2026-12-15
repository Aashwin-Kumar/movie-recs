import { NextResponse } from "next/server";
import { parseMovieVibeWithCloudflareAi } from "@/lib/cloudflareAi";

export async function POST(req: Request) {
  let prompt = "";
  try {
    const body = (await req.json()) as { prompt?: unknown };
    if (typeof body?.prompt === "string") {
      prompt = body.prompt.trim().slice(0, 180);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  if (prompt.length < 2) {
    return NextResponse.json(
      { error: "Please describe the vibe or movie mood you're looking for." },
      { status: 400 }
    );
  }

  const result = await parseMovieVibeWithCloudflareAi(prompt);

  return NextResponse.json(result, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=300",
    },
  });
}
