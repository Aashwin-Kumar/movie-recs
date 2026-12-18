"use client";

import { useEffect, useRef } from "react";
import { Check, Clock, ExternalLink, RefreshCw, Sparkles, X } from "lucide-react";
import type { RecommendedMovie } from "@/types/movie";

interface TrailerModalProps {
  movie: RecommendedMovie | null;
  videoId: string | null;
  isLockedIn: boolean;
  ctaLabel?: string;
  lockedLabel?: string;
  onClose: () => void;
  onLockIn: (movie: RecommendedMovie) => void;
  onSwapPick: (movie: RecommendedMovie) => void;
  onStreamProviderClick?: (movie: RecommendedMovie) => void;
}

function formatModalRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function TrailerModal({
  movie,
  videoId,
  isLockedIn,
  ctaLabel = "Watch This Tonight",
  lockedLabel = "Selected for Tonight",
  onClose,
  onLockIn,
  onSwapPick,
  onStreamProviderClick,
}: TrailerModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!movie || !videoId) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [movie, videoId, onClose]);

  if (!movie || !videoId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${movie.title} trailer preview`}
      onClick={onClose}
    >
      <div
        className="nb-card-lg animate-step relative w-full max-w-3xl overflow-hidden rounded-3xl bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#111111] bg-[#FAFBF7] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Official Trailer
              </span>
              {formatModalRuntime(movie.runtime) && (
                <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#111111]">
                  <Clock className="h-3 w-3 text-[#008C96]" aria-hidden="true" />
                  {formatModalRuntime(movie.runtime)}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 truncate font-display text-lg uppercase text-[#111111] sm:text-2xl">
              {movie.title} ({movie.releaseYear})
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close trailer preview"
            className="nb-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#111111]"
          >
            <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        {/* 16:9 Inline Player */}
        <div className="aspect-video w-full bg-[#0b0d14]">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
            title={`${movie.title} official trailer`}
            className="h-full w-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>

        {/* Decision-Closing Footer Bar */}
        <div className="flex flex-col gap-3 border-t-2 border-[#111111] bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {movie.watchProviders && movie.watchProviders.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4B4F58]">
                  Stream:
                </span>
                {movie.watchProviders.slice(0, 4).map((provider) => {
                  const badge = (
                    <img
                      src={provider.logoUrl}
                      alt={provider.name}
                      title={provider.name}
                      width={28}
                      height={28}
                      className="h-7 w-7 rounded-lg border-2 border-[#111111] bg-white object-cover"
                    />
                  );
                  return movie.watchLink ? (
                    <a
                      key={provider.id}
                      href={movie.watchLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Stream on ${provider.name}`}
                      onClick={() => onStreamProviderClick?.(movie)}
                    >
                      {badge}
                    </a>
                  ) : (
                    <span key={provider.id}>{badge}</span>
                  );
                })}
              </div>
            )}

            {movie.trailerUrl && (
              <a
                href={movie.trailerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#4B4F58] underline decoration-1 underline-offset-2 hover:text-[#111111]"
              >
                Open on YouTube
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwapPick(movie);
              }}
              className="nb-btn inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-[#111111] sm:text-sm"
            >
              <RefreshCw className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              Swap Pick
            </button>

            <button
              type="button"
              onClick={() => {
                onLockIn(movie);
                onClose();
              }}
              className={`nb-btn inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[#111111] sm:text-sm ${
                isLockedIn ? "bg-[#00BCC8]" : "bg-[#D0FF00]"
              }`}
            >
              <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
              {isLockedIn ? lockedLabel : ctaLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
