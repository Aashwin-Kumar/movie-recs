"use client";

import { useEffect, useState } from "react";
import type { BackdropMovie } from "@/types/movie";

const ROTATION_INTERVAL_MS = 9500;

interface CinematicBackdropProps {
  movies: BackdropMovie[];
  children: React.ReactNode;
}

export function CinematicBackdrop({
  movies,
  children,
}: CinematicBackdropProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadedIndices, setLoadedIndices] = useState<Set<number>>(
    () => new Set(movies.length > 1 ? [0, 1] : [0])
  );

  useEffect(() => {
    if (movies.length <= 1) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % movies.length;
        const preloadNext = (next + 1) % movies.length;
        setLoadedIndices((current) => {
          if (current.has(next) && current.has(preloadNext)) return current;
          const updated = new Set(current);
          updated.add(next);
          updated.add(preloadNext);
          return updated;
        });
        return next;
      });
    }, ROTATION_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [movies.length]);

  const activeMovie = movies[activeIndex] ?? movies[0];

  return (
    <div className="relative flex min-h-0 w-full flex-col overflow-hidden border-b-[3px] border-[#111111] bg-[#0B0C10] md:min-h-[86dvh]">
      {/* Rotating Cinematic Movie Backdrops (zero runtime API calls) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {movies.map((movie, idx) => {
          if (!loadedIndices.has(idx)) return null;
          const isActive = idx === activeIndex;
          return (
            <img
              key={movie.id}
              src={movie.backdropUrl}
              alt=""
              loading={idx === 0 ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={idx === 0 ? "high" : "low"}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-in-out ${
                isActive ? "opacity-100" : "opacity-0"
              }`}
            />
          );
        })}

        {/* Dark cinematic gradient overlay for crisp text readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#090A0F]/85 via-[#090A0F]/68 to-[#090A0F]/92" />
        <div className="absolute inset-0 bg-[radial-gradient(65%_55%_at_50%_40%,transparent_0%,rgba(9,10,15,0.65)_100%)]" />
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 flex flex-1 flex-col">{children}</div>

      {/* Subtle tiny movie title only */}
      {activeMovie && (
        <div className="pointer-events-none relative z-10 mx-auto flex w-full max-w-5xl justify-end px-4 pb-3 sm:px-6 lg:px-8">
          <p className="text-[11px] font-medium tracking-wide text-white/55">
            {activeMovie.title}
          </p>
        </div>
      )}
    </div>
  );
}
