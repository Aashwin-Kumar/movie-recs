"use client";

import { useEffect, useState } from "react";
import { Film } from "lucide-react";

interface MoviePosterProps {
  title: string;
  releaseYear: number;
  genres: string[];
  posterUrl: string | null;
  priority?: boolean;
  className?: string;
}

export function MoviePoster({
  title,
  releaseYear,
  genres,
  posterUrl,
  priority = false,
  className = "",
}: MoviePosterProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [posterUrl]);

  const showImage = Boolean(posterUrl) && !imgFailed;

  if (showImage && posterUrl) {
    return (
      <div
        className={`relative aspect-[2/3] w-full overflow-hidden rounded-2xl border-[2.5px] border-[#111111] bg-[#00BCC8] shadow-[4px_4px_0px_#111111] ${className}`}
      >
        <img
          src={posterUrl}
          alt={`${title} (${releaseYear}) official movie poster`}
          width={500}
          height={750}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  // Alternate between brand cyan & acid lime poster backgrounds deterministically by title length
  const isLime = (title.length + releaseYear) % 2 === 0;
  const bg = isLime ? "#D0FF00" : "#00BCC8";
  const ribbon = isLime ? "#00BCC8" : "#D0FF00";

  return (
    <div
      className={`relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-2xl border-[2.5px] border-[#111111] p-2 shadow-[4px_4px_0px_#111111] sm:p-3.5 ${className}`}
      style={{ backgroundColor: bg }}
      role="img"
      aria-label={`${title} (${releaseYear}) movie poster`}
    >
      {/* Decorative bold squiggle */}
      <svg
        viewBox="0 0 200 300"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
      >
        <path
          d="M-30 220 C 30 160, 75 260, 125 190 C 175 120, 130 65, 225 45"
          stroke={ribbon}
          strokeWidth="36"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border-2 border-[#111111] bg-white px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#111111] sm:px-2.5 sm:text-[11px]">
          <Film className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" aria-hidden="true" />
          <span className="truncate">{genres[0] ?? "Film"}</span>
        </span>
        <span className="rounded-full border-2 border-[#111111] bg-[#111111] px-1.5 py-0.5 text-[9px] font-bold text-[#D0FF00] sm:px-2 sm:text-[11px]">
          {releaseYear}
        </span>
      </div>

      <div className="relative z-10 my-auto rounded-lg border-2 border-[#111111] bg-white/95 p-1.5 shadow-[2px_2px_0px_#111111] sm:rounded-xl sm:p-2.5 sm:shadow-[3px_3px_0px_#111111]">
        <p className="line-clamp-3 break-words font-display text-xs uppercase leading-tight text-[#111111] sm:text-base lg:text-lg">
          {title}
        </p>
      </div>

      <div className="relative z-10 hidden flex-wrap gap-1 sm:flex">
        {genres.slice(0, 2).map((g) => (
          <span
            key={g}
            className="rounded-md border-2 border-[#111111] bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#111111]"
          >
            {g}
          </span>
        ))}
      </div>
    </div>
  );
}
