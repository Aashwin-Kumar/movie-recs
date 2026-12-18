"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Play,
  RotateCcw,
  Share2,
  Star,
  Ticket,
  Tv,
  X,
} from "lucide-react";
import type { RecommendedMovie } from "@/types/movie";
import { evaluateStreamingAvailability } from "@/lib/streamingPrefs";
import { formatSafeRating, formatSafeRuntime } from "@/lib/tiebreaker";
import {
  formatRoundedFinishTime,
  type TimeOfDayCopy,
} from "@/lib/timeContext";
import { extractYouTubeVideoId } from "@/lib/socialProof";
import { MoviePoster } from "./MoviePoster";

interface TicketStubModalProps {
  movie: RecommendedMovie | null;
  region: string;
  userSubscriptions: string[];
  timeCopy: TimeOfDayCopy;
  now: Date;
  onClose: () => void;
  onPickAgain: (movie: RecommendedMovie) => void;
  onPreviewTrailer: (movie: RecommendedMovie, videoId: string) => void;
  onStreamProviderClick?: (movie: RecommendedMovie) => void;
}

export function TicketStubModal({
  movie,
  region,
  userSubscriptions,
  timeCopy,
  now,
  onClose,
  onPickAgain,
  onPreviewTrailer,
  onStreamProviderClick,
}: TicketStubModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!movie) return;
    setCopied(false);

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
  }, [movie, onClose]);

  if (!movie) return null;

  const runtimeLabel = formatSafeRuntime(movie.runtime);
  const ratingLabel = formatSafeRating(movie.rating);
  const finishInfo = formatRoundedFinishTime(movie.runtime, now);
  const streamInfo = evaluateStreamingAvailability(
    movie,
    region,
    userSubscriptions
  );
  const trailerVideoId = extractYouTubeVideoId(movie.trailerUrl);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?vibe=${encodeURIComponent(
          `${movie.title} ${movie.releaseYear}`
        )}`
      : `https://filmrecommender.com/?vibe=${encodeURIComponent(movie.title)}`;

  const shareText = `${timeCopy.lockedLabel}: ${movie.title} (${movie.releaseYear})${
    finishInfo ? ` — ${finishInfo.label}` : ""
  } ${shareUrl}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Movie ticket stub for ${movie.title}`}
      onClick={onClose}
    >
      <div
        className="nb-card-lg animate-step relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Perforated ticket top header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-dashed border-[#111111]/30 pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#111111]">
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              Decision Locked
            </span>
            <h2 className="mt-2 font-display text-lg uppercase leading-tight text-[#111111] sm:text-xl">
              {timeCopy.lockedLabel}
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close ticket stub"
            className="nb-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#111111]"
          >
            <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        {/* Main Stub Card */}
        <div className="mt-4 flex items-start gap-3.5 rounded-2xl border-2 border-[#111111] bg-[#FAFBF7] p-3.5 shadow-[3px_3px_0px_#111111]">
          <div className="w-24 shrink-0 sm:w-28">
            <MoviePoster
              title={movie.title}
              releaseYear={movie.releaseYear}
              genres={movie.genres}
              posterUrl={movie.posterUrl}
              className="rounded-xl"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-display text-lg uppercase leading-tight text-[#111111] sm:text-xl">
              {movie.title}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#111111]">
              <span className="rounded-md border border-[#111111] bg-white px-2 py-0.5">
                {movie.releaseYear}
              </span>
              {runtimeLabel && (
                <span className="rounded-md border border-[#111111] bg-white px-2 py-0.5">
                  {runtimeLabel}
                </span>
              )}
              {ratingLabel && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#111111] bg-[#00BCC8] px-2 py-0.5">
                  <Star className="h-3 w-3 fill-[#D0FF00]" aria-hidden="true" />
                  {ratingLabel}
                </span>
              )}
            </div>

            {finishInfo && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#111111] bg-[#D0FF00]/55 px-2.5 py-1 text-xs font-extrabold text-[#111111]">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{finishInfo.label}</span>
              </p>
            )}

            <p className="mt-2 text-xs font-semibold leading-snug text-[#33363F]">
              {movie.matchReason}
            </p>
          </div>
        </div>

        {/* Streaming Row */}
        <div className="mt-3.5 rounded-xl border-2 border-[#111111] bg-white px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#4B4F58]">
              <Tv className="h-3.5 w-3.5 text-[#008C96]" aria-hidden="true" />
              Where to watch ({streamInfo.displayRegion})
            </span>
            {movie.watchLink && streamInfo.status !== "unavailable" && (
              <a
                href={movie.watchLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onStreamProviderClick?.(movie)}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-[#008C96] underline decoration-2 underline-offset-2 hover:text-[#111111]"
              >
                Open streaming links
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {streamInfo.status !== "unavailable" ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {streamInfo.matchingProviders.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-1 text-xs font-extrabold text-[#111111]"
                >
                  <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                  {p.name}
                </span>
              ))}
              {streamInfo.otherProviders.slice(0, 4).map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#111111] bg-[#FAFBF7] px-2 py-1 text-xs font-bold text-[#111111]"
                >
                  {p.name}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-xs font-bold text-[#4B4F58]">
              {streamInfo.fallbackText}
            </p>
          )}
        </div>

        {/* Action Grid: Trailer / Copy / WhatsApp */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {trailerVideoId ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onPreviewTrailer(movie, trailerVideoId);
              }}
              className="nb-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#D0FF00] px-3 text-xs font-extrabold text-[#111111]"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Preview Trailer
            </button>
          ) : movie.trailerUrl ? (
            <a
              href={movie.trailerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nb-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#D0FF00] px-3 text-xs font-extrabold text-[#111111]"
            >
              Trailer
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="nb-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#111111]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Link
              </>
            )}
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="nb-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#00BCC8] px-3 text-xs font-extrabold text-[#111111]"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            WhatsApp Share
          </a>
        </div>

        {/* Escape hatch */}
        <div className="mt-3.5 border-t border-dashed border-[#111111]/20 pt-3 text-center">
          <button
            type="button"
            onClick={() => onPickAgain(movie)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 text-xs font-bold text-[#4B4F58] underline decoration-1 underline-offset-4 hover:text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Not feeling it? Pick again
          </button>
        </div>
      </div>
    </div>
  );
}
