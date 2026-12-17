"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

const STATUS_LINES = [
  "Skipping movies you've already watched...",
  "Filtering out filler below your quality bar...",
  "Checking where each pick streams tonight...",
  "Locking in tonight's best match...",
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
      className="relative pt-2.5"
    >
      {/* Neo-brutalist top folder tab */}
      <div
        aria-hidden="true"
        className="absolute left-6 top-0 h-4 w-28 rounded-t-xl border-[3px] border-b-0 border-[#111111] bg-[#D0FF00]"
      />

      <div className="nb-card-lg relative min-h-[380px] overflow-hidden rounded-3xl bg-white p-3.5 sm:min-h-[395px] sm:p-4 lg:p-5">
        {/* Card top status header */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111]">
            <Sparkles className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
            <span>
              {mode === "similar" && anchorTitle
                ? `Matching ${anchorTitle}`
                : "Finding your #1 match"}
            </span>
          </div>
          <span className="h-7 w-20 rounded-full border-2 border-[#111111]/20 nb-skeleton-shimmer" />
        </div>

        {/* Mobile compact 2-column skeleton matching #1 MATCH card */}
        <div className="flex flex-col gap-3 md:hidden">
          <div className="flex items-start gap-3">
            <div className="nb-skeleton-shimmer aspect-[2/3] w-[92px] shrink-0 rounded-lg border-2 border-[#111111]/20 sm:w-[108px]" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="nb-skeleton-shimmer h-6 w-4/5 rounded-lg" />
              <div className="nb-skeleton-shimmer h-4 w-2/3 rounded-lg" />
              <div className="mt-1 flex flex-wrap gap-1.5">
                <span className="nb-skeleton-shimmer h-5 w-12 rounded-md" />
                <span className="nb-skeleton-shimmer h-5 w-16 rounded-md" />
                <span className="nb-skeleton-shimmer h-5 w-14 rounded-md" />
              </div>
            </div>
          </div>
          <div className="nb-skeleton-shimmer h-16 w-full rounded-xl border-2 border-[#111111]/15" />
          <div className="nb-skeleton-shimmer h-10 w-full rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <div className="nb-skeleton-shimmer h-9 rounded-xl" />
            <div className="nb-skeleton-shimmer h-9 rounded-xl" />
          </div>
          <div className="flex gap-2">
            <div className="nb-skeleton-shimmer h-10 flex-1 rounded-xl" />
            <div className="nb-skeleton-shimmer h-10 w-24 rounded-xl" />
          </div>
        </div>

        {/* Desktop 2-column skeleton matching #1 MATCH card */}
        <div className="hidden gap-5 md:grid md:grid-cols-[200px_1fr] md:items-stretch lg:grid-cols-[215px_1fr]">
          <div className="nb-skeleton-shimmer aspect-[2/3] max-h-[300px] w-full rounded-2xl border-2 border-[#111111]/20" />
          <div className="flex min-w-0 flex-col gap-2.5">
            <div className="nb-skeleton-shimmer h-8 w-3/5 rounded-xl" />
            <div className="flex flex-wrap gap-2">
              <span className="nb-skeleton-shimmer h-6 w-14 rounded-lg" />
              <span className="nb-skeleton-shimmer h-6 w-16 rounded-lg" />
              <span className="nb-skeleton-shimmer h-6 w-20 rounded-lg" />
              <span className="nb-skeleton-shimmer h-6 w-16 rounded-lg" />
            </div>
            <div className="nb-skeleton-shimmer h-20 w-full rounded-2xl border-2 border-[#111111]/15" />
            <div className="nb-skeleton-shimmer h-12 w-full rounded-xl" />
            <div className="mt-auto flex gap-2.5 pt-1">
              <span className="nb-skeleton-shimmer h-10 w-36 rounded-xl" />
              <span className="nb-skeleton-shimmer h-10 w-28 rounded-xl" />
              <span className="nb-skeleton-shimmer h-10 w-32 rounded-xl" />
            </div>
          </div>
        </div>

        <p className="mt-3 text-center text-xs font-extrabold uppercase tracking-wider text-[#4B4F58]">
          {STATUS_LINES[lineIdx]}
        </p>
      </div>
    </div>
  );
}
