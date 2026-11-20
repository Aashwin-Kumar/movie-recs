"use client";

import { useEffect, useState } from "react";
import { Clapperboard, Film, Sparkles } from "lucide-react";

const STATUS_LINES = [
  "Scanning movies for your vibe...",
  "Skipping picks you've already seen...",
  "Checking trailers & streaming spots...",
  "Locking in your best matches...",
] as const;

interface CinemaLoaderProps {
  mode?: "main" | "similar";
  anchorTitle?: string;
}

export function CinemaLoader({
  mode = "main",
  anchorTitle,
}: CinemaLoaderProps) {
  const [lineIdx, setLineIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setLineIdx((prev) => (prev + 1) % STATUS_LINES.length);
    }, 950);
    return () => clearInterval(id);
  }, []);

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Finding movie recommendations"
      className="relative pt-3.5"
    >
      {/* Neo-brutalist top folder tab */}
      <div
        aria-hidden="true"
        className="absolute left-6 top-0 h-5 w-32 rounded-t-xl border-[3px] border-b-0 border-[#111111] bg-[#D0FF00]"
      />

      <div className="nb-card-lg relative overflow-hidden rounded-3xl bg-white px-6 py-10 text-center sm:py-14">
        {/* Top gliding cinema filmstrip */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-6 overflow-hidden border-b-2 border-[#111111] bg-[#111111]"
        >
          <div className="animate-filmstrip flex w-[200%] items-center gap-3 px-2 pt-1.5">
            {Array.from({ length: 32 }).map((_, i) => (
              <span
                key={i}
                className={`h-3 w-9 shrink-0 rounded-xs ${
                  i % 3 === 0
                    ? "bg-[#D0FF00]"
                    : i % 3 === 1
                    ? "bg-[#00BCC8]"
                    : "bg-[#FF5C8D]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Playful bouncing 3-poster mini deck */}
        <div
          aria-hidden="true"
          className="mt-4 flex items-center justify-center gap-3 sm:gap-4"
        >
          <div
            className="animate-ticket flex h-20 w-14 flex-col items-center justify-center rounded-xl border-[2.5px] border-[#111111] bg-[#00BCC8] shadow-[3px_3px_0px_#111111]"
            style={
              {
                "--ticket-rot": "-7deg",
                animationDelay: "0ms",
              } as React.CSSProperties
            }
          >
            <Film className="h-6 w-6 stroke-[2.5] text-[#111111]" />
          </div>

          <div
            className="animate-ticket flex h-24 w-16 flex-col items-center justify-center rounded-xl border-[2.5px] border-[#111111] bg-[#D0FF00] shadow-[4px_4px_0px_#111111]"
            style={
              {
                "--ticket-rot": "0deg",
                animationDelay: "150ms",
              } as React.CSSProperties
            }
          >
            <Clapperboard className="h-7 w-7 stroke-[2.5] text-[#111111]" />
          </div>

          <div
            className="animate-ticket flex h-20 w-14 flex-col items-center justify-center rounded-xl border-[2.5px] border-[#111111] bg-[#FF5C8D] shadow-[3px_3px_0px_#111111]"
            style={
              {
                "--ticket-rot": "7deg",
                animationDelay: "300ms",
              } as React.CSSProperties
            }
          >
            <Sparkles className="h-6 w-6 stroke-[2.5] text-white" />
          </div>
        </div>

        <h2 className="mt-7 font-display text-2xl uppercase tracking-tight text-[#111111] sm:text-3xl">
          {mode === "similar" && anchorTitle
            ? `Finding a match like ${anchorTitle}`
            : "Picking your movies..."}
        </h2>

        <p className="mt-2 text-sm font-bold text-[#4B4F58]">
          {STATUS_LINES[lineIdx]}
        </p>
      </div>
    </div>
  );
}
