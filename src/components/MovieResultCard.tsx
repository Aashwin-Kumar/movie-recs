"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Clapperboard,
  Clock,
  Compass,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Gem,
  Heart,
  Popcorn,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsDown,
  Ticket,
  TrendingUp,
  X,
} from "lucide-react";
import type { RecommendedMovie } from "@/types/movie";
import {
  AI_MISS_REASON_LABELS,
  SPOT_ON_REASON_LABELS,
  type AiFeedbackRating,
  type AiMissReason,
  type SpotOnReason,
} from "@/lib/aiFeedback";
import { LANGUAGE_LABEL_MAP } from "@/lib/taxonomy";
import { MoviePoster } from "./MoviePoster";

const SPOT_ON_CHIP_META: Record<
  SpotOnReason,
  { Icon: typeof Flame; swatch: string }
> = {
  matched_mood: { Icon: Heart, swatch: "nb-swatch-pink" },
  fresh_discovery: { Icon: Gem, swatch: "nb-swatch-teal" },
  love_genre_era: { Icon: Film, swatch: "nb-swatch-gold" },
  watching_tonight: { Icon: Popcorn, swatch: "nb-swatch-lime" },
};

const MISS_CHIP_META: Record<
  AiMissReason,
  { Icon: typeof Compass; swatch: string }
> = {
  wrong_vibe: { Icon: Compass, swatch: "nb-swatch-pink" },
  too_mainstream: { Icon: TrendingUp, swatch: "nb-swatch-gold" },
  wrong_era_or_runtime: { Icon: Clock, swatch: "nb-swatch-teal" },
  already_seen: { Icon: Eye, swatch: "nb-swatch-lime" },
};

export interface CardFeedbackState {
  rating: AiFeedbackRating;
  spotOnReason?: SpotOnReason;
  missReason?: AiMissReason;
}

interface MovieResultCardProps {
  movie: RecommendedMovie;
  isSaved: boolean;
  onWatched: (movie: RecommendedMovie) => void;
  onNotInterested: (movie: RecommendedMovie) => void;
  onMoreLikeThis: (movie: RecommendedMovie) => void;
  onToggleSave: (movie: RecommendedMovie) => void;
  onCardDisplayed?: (movie: RecommendedMovie) => void;
  onCardMeaningfulView?: (movie: RecommendedMovie) => void;
  onTrailerClick?: (movie: RecommendedMovie) => void;
  onStreamProviderClick?: (movie: RecommendedMovie) => void;
  feedbackState?: CardFeedbackState | null;
  onFeedback?: (
    movie: RecommendedMovie,
    rating: AiFeedbackRating,
    detail?: { spotOnReason?: SpotOnReason; missReason?: AiMissReason }
  ) => void;
  onSwapOnMiss?: (movie: RecommendedMovie) => void;
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function MovieResultCard({
  movie,
  isSaved,
  onWatched,
  onNotInterested,
  onMoreLikeThis,
  onToggleSave,
  onCardDisplayed,
  onCardMeaningfulView,
  onTrailerClick,
  onStreamProviderClick,
  feedbackState,
  onFeedback,
  onSwapOnMiss,
}: MovieResultCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const displayedSentRef = useRef(false);
  const meaningfulSentRef = useRef(false);
  const [openTray, setOpenTray] = useState<AiFeedbackRating | null>(null);
  const [trayActivityTick, setTrayActivityTick] = useState(0);

  // Close follow-up tray whenever the card switches to a new movie
  useEffect(() => {
    setOpenTray(null);
  }, [movie.id]);

  // Auto-collapse the inline follow-up tray so it never obstructs browsing
  useEffect(() => {
    if (openTray === null) return;
    const delayMs =
      openTray === "spot_on" && feedbackState?.spotOnReason ? 1800 : 9000;
    const timer = setTimeout(() => {
      setOpenTray(null);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [openTray, feedbackState?.spotOnReason, feedbackState?.missReason, trayActivityTick]);

  // Track true viewport impressions (>= 50% visible) and meaningful views (>= 2.5s continuous)
  useEffect(() => {
    displayedSentRef.current = false;
    meaningfulSentRef.current = false;

    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let isVisible = false;

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const startMeaningfulTimer = () => {
      if (meaningfulSentRef.current || timer !== null) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        if (
          isVisible &&
          !meaningfulSentRef.current &&
          (typeof document === "undefined" || document.visibilityState === "visible")
        ) {
          meaningfulSentRef.current = true;
          onCardMeaningfulView?.(movie);
        }
      }, 2500);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.5;

        if (isVisible) {
          if (!displayedSentRef.current) {
            displayedSentRef.current = true;
            onCardDisplayed?.(movie);
          }
          startMeaningfulTimer();
        } else {
          clearTimer();
        }
      },
      { threshold: 0.5 }
    );

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        clearTimer();
      } else if (isVisible) {
        startMeaningfulTimer();
      }
    };

    observer.observe(el);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearTimer();
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [movie, onCardDisplayed, onCardMeaningfulView]);

  const isPrimary = movie.role === "primary";
  const runtimeLabel = formatRuntime(movie.runtime);
  const languageLabel =
    LANGUAGE_LABEL_MAP[movie.language] ?? movie.language.toUpperCase();

  if (isPrimary) {
    return (
      <div ref={cardRef} className="relative pt-3.5">
        {/* Neo-brutalist folder tab */}
        <div
          aria-hidden="true"
          className="absolute left-6 top-0 h-5 w-36 rounded-t-xl border-[3px] border-b-0 border-[#111111] bg-[#D0FF00]"
        />
        <article className="nb-card-lg relative max-w-full rounded-3xl p-4 sm:p-7">
          <div className="mb-4 space-y-2.5 sm:mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111] sm:px-3.5 sm:text-xs">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                TOP PICK
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {onFeedback && (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    role="group"
                    aria-label="Rate this pick"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (feedbackState?.rating !== "spot_on") {
                          onFeedback(movie, "spot_on");
                          setOpenTray("spot_on");
                        } else {
                          setOpenTray((prev) =>
                            prev === "spot_on" ? null : "spot_on"
                          );
                        }
                        setTrayActivityTick((t) => t + 1);
                      }}
                      aria-pressed={feedbackState?.rating === "spot_on"}
                      className={`nb-feedback-pill nb-spot-on-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                        feedbackState?.rating === "spot_on"
                          ? "nb-spot-on-active"
                          : ""
                      }`}
                    >
                      <Flame
                        className={`h-3.5 w-3.5 shrink-0 ${
                          feedbackState?.rating === "spot_on"
                            ? "fill-current"
                            : "stroke-[2.4]"
                        }`}
                        aria-hidden="true"
                      />
                      <span>Spot on</span>
                      {feedbackState?.rating === "spot_on" &&
                        feedbackState.spotOnReason && (
                          <span className="hidden items-center gap-1 text-[10px] font-bold opacity-85 sm:inline-flex">
                            <span aria-hidden="true">·</span>
                            {SPOT_ON_REASON_LABELS[feedbackState.spotOnReason]}
                          </span>
                        )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (feedbackState?.rating !== "missed") {
                          onFeedback(movie, "missed");
                          setOpenTray("missed");
                        } else {
                          setOpenTray((prev) =>
                            prev === "missed" ? null : "missed"
                          );
                        }
                        setTrayActivityTick((t) => t + 1);
                      }}
                      aria-label="Off vibe - tune this pick"
                      title="Off vibe"
                      aria-pressed={feedbackState?.rating === "missed"}
                      className={`nb-feedback-pill nb-off-vibe-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold sm:px-3 ${
                        feedbackState?.rating === "missed"
                          ? "nb-off-vibe-active font-extrabold"
                          : ""
                      }`}
                    >
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 shrink-0 stroke-[2.3]"
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline">Off vibe</span>
                    </button>
                  </div>
                )}

                {movie.rating !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-[#00BCC8] px-2.5 py-1 text-xs font-extrabold text-[#111111] sm:px-3">
                    <Star
                      className="h-3.5 w-3.5 fill-[#D0FF00] text-[#111111]"
                      aria-hidden="true"
                    />
                    {movie.rating.toFixed(1)} / 10
                  </span>
                )}
              </div>
            </div>

            {onFeedback && openTray === "spot_on" && (
              <div className="nb-feedback-tray-positive animate-step rounded-2xl px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="nb-swatch-lime inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111]">
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-xs uppercase tracking-wide text-[#111111] sm:text-[13px]">
                      WHAT HIT THE MARK?
                    </span>
                    <span className="text-[11px] font-semibold text-[#4B4F58]">
                      Tap a vibe so Luma remembers
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenTray(null)}
                    aria-label="Dismiss feedback options"
                    className="nb-feedback-close inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {(
                    Object.entries(SPOT_ON_REASON_LABELS) as Array<
                      [SpotOnReason, string]
                    >
                  ).map(([reasonKey, label]) => {
                    const selected = feedbackState?.spotOnReason === reasonKey;
                    const { Icon, swatch } = SPOT_ON_CHIP_META[reasonKey];
                    return (
                      <button
                        key={reasonKey}
                        type="button"
                        onClick={() => {
                          onFeedback(movie, "spot_on", {
                            spotOnReason: reasonKey,
                          });
                          setTrayActivityTick((t) => t + 1);
                        }}
                        className={`nb-feedback-chip inline-flex items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 text-xs font-bold ${
                          selected ? "nb-feedback-chip-selected-positive" : ""
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111] ${
                            selected ? "" : swatch
                          }`}
                        >
                          {selected ? (
                            <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                          ) : (
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                  {feedbackState?.spotOnReason && (
                    <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-[#008C96]">
                      <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                      Noted! Luma will remember this.
                    </span>
                  )}
                </div>
              </div>
            )}

            {onFeedback && openTray === "missed" && (
              <div className="nb-feedback-tray-negative animate-step rounded-2xl px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="nb-swatch-pink inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111]">
                      <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-xs uppercase tracking-wide text-[#111111] sm:text-[13px]">
                      WHAT FELT OFF?
                    </span>
                    <span className="text-[11px] font-semibold text-[#4B4F58]">
                      Pick one and swap it out
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenTray(null)}
                    aria-label="Dismiss feedback options"
                    className="nb-feedback-close inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {(
                    Object.entries(AI_MISS_REASON_LABELS) as Array<
                      [AiMissReason, string]
                    >
                  ).map(([reasonKey, label]) => {
                    const selected = feedbackState?.missReason === reasonKey;
                    const { Icon, swatch } = MISS_CHIP_META[reasonKey];
                    return (
                      <button
                        key={reasonKey}
                        type="button"
                        onClick={() => {
                          onFeedback(movie, "missed", {
                            missReason: reasonKey,
                          });
                          if (reasonKey === "already_seen") {
                            setOpenTray(null);
                          } else {
                            setTrayActivityTick((t) => t + 1);
                          }
                        }}
                        className={`nb-feedback-chip inline-flex items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 text-xs font-bold ${
                          selected ? "nb-feedback-chip-selected-negative" : ""
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111] ${
                            selected ? "" : swatch
                          }`}
                        >
                          {selected ? (
                            <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                          ) : (
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                  {feedbackState?.rating === "missed" && onSwapOnMiss && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenTray(null);
                        onSwapOnMiss(movie);
                      }}
                      className="nb-btn ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#D0FF00] px-3 py-1.5 text-xs font-extrabold text-[#111111]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Swap this pick
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-[230px_1fr] md:items-start md:gap-6">
            <MoviePoster
              title={movie.title}
              releaseYear={movie.releaseYear}
              genres={movie.genres}
              posterUrl={movie.posterUrl}
              priority
              className="mx-auto max-w-[165px] sm:max-w-[220px] md:mx-0 md:max-w-none"
            />

            <div className="flex min-w-0 flex-col gap-3.5 sm:gap-4">
              <div>
                <h2 className="break-words font-display text-xl uppercase leading-snug text-[#111111] sm:text-4xl sm:leading-tight">
                  {movie.title}
                </h2>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-bold text-[#111111] sm:text-sm">
                  <span className="rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-0.5">
                    {movie.releaseYear}
                  </span>
                  {runtimeLabel && (
                    <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-0.5">
                      <Clock className="h-3.5 w-3.5 text-[#00BCC8]" aria-hidden="true" />
                      {runtimeLabel}
                    </span>
                  )}
                  <span className="rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-0.5">
                    {languageLabel}
                  </span>
                  {movie.certification && (
                    <span className="rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-0.5">
                      {movie.certification}
                    </span>
                  )}
                  {movie.genres.slice(0, 3).map((g) => (
                    <span
                      key={g}
                      className="rounded-lg border-2 border-[#111111] bg-[#00BCC8]/20 px-2.5 py-0.5"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>

              {/* "Why We Picked This" Curator Note */}
              <div className="rounded-2xl border-2 border-[#111111] bg-[#FAFBF7] p-3.5 shadow-[3px_3px_0px_#111111] sm:p-4">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#111111]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md border-[1.5px] border-[#111111] bg-[#D0FF00] text-[#111111]">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    </span>
                    WHY THIS FITS YOUR MOOD
                  </span>
                </div>
                <p className="text-sm font-semibold leading-snug text-[#111111]">
                  {movie.matchReason}
                </p>
              </div>

              <p className="text-sm leading-relaxed text-[#33363F] sm:text-base">
                {movie.overview}
              </p>

              {movie.watchProviders && movie.watchProviders.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#4B4F58]">
                    Stream on
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {movie.watchProviders.map((provider) => {
                      const badge = (
                        <img
                          src={provider.logoUrl}
                          alt={provider.name}
                          title={provider.name}
                          width={36}
                          height={36}
                          loading="lazy"
                          decoding="async"
                          className="h-9 w-9 rounded-xl border-2 border-[#111111] bg-white object-cover shadow-[2px_2px_0px_#111111] transition hover:-translate-y-0.5"
                        />
                      );
                      return movie.watchLink ? (
                        <a
                          key={provider.id}
                          href={movie.watchLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Stream on ${provider.name}`}
                          onClick={() => {
                            setOpenTray(null);
                            onStreamProviderClick?.(movie);
                          }}
                        >
                          {badge}
                        </a>
                      ) : (
                        <span key={provider.id}>{badge}</span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-1 flex flex-wrap items-center gap-2 pt-1 sm:gap-2.5">
                {movie.trailerUrl && (
                  <a
                    href={movie.trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      setOpenTray(null);
                      onTrailerClick?.(movie);
                    }}
                    className="nb-btn inline-flex items-center gap-1.5 rounded-xl bg-[#D0FF00] px-3.5 py-2 text-xs font-extrabold text-[#111111] sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
                  >
                    Watch Trailer
                    <ExternalLink className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenTray(null);
                    onToggleSave(movie);
                  }}
                  className={`nb-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-[#111111] sm:px-4 sm:py-2.5 sm:text-sm ${
                    isSaved ? "bg-[#00BCC8]" : "bg-white"
                  }`}
                >
                  {isSaved ? (
                    <>
                      <BookmarkCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                      Watchlist
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenTray(null);
                    onMoreLikeThis(movie);
                  }}
                  className="nb-btn inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#111111] hover:bg-[#FAFBF7] sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#00BCC8] sm:h-4 sm:w-4" aria-hidden="true" />
                  More Like This
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t-2 border-dashed border-[#111111]/15 pt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpenTray(null);
                    onWatched(movie);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#FAFBF7] px-3 py-2 text-xs font-bold text-[#111111] transition hover:bg-[#D0FF00] sm:flex-none sm:px-3.5"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Already Watched
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenTray(null);
                    onNotInterested(movie);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#FAFBF7] px-3 py-2 text-xs font-bold text-[#111111] transition hover:bg-[#FF5C8D] hover:text-white sm:flex-none sm:px-3.5"
                >
                  <ThumbsDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Not Interested
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // Alternative recommendation card (neo-brutalist folder style)
  return (
    <div ref={cardRef} className="relative flex h-full flex-col pt-3">
      <div
        aria-hidden="true"
        className="absolute left-5 top-0 h-4 w-28 rounded-t-lg border-[2.5px] border-b-0 border-[#111111] bg-[#00BCC8]"
      />
      <article className="nb-card flex max-w-full flex-1 flex-col justify-between rounded-3xl p-4 sm:p-5">
        <div>
          <div className="grid grid-cols-[92px_1fr] gap-3.5 sm:grid-cols-[124px_1fr] sm:gap-4">
            <MoviePoster
              title={movie.title}
              releaseYear={movie.releaseYear}
              genres={movie.genres}
              posterUrl={movie.posterUrl}
            />
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 break-words font-display text-base uppercase leading-snug text-[#111111] sm:text-lg">
                  {movie.title}
                </h3>
                {movie.rating !== null && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-2 py-0.5 text-xs font-extrabold text-[#111111]">
                    <Star className="h-3 w-3 fill-[#111111]" aria-hidden="true" />
                    {movie.rating.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-[#4B4F58]">
                <span className="text-[#111111]">{movie.releaseYear}</span>
                {runtimeLabel && <span>· {runtimeLabel}</span>}
                <span>· {languageLabel}</span>
                {movie.certification && <span>· {movie.certification}</span>}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {movie.genres.slice(0, 3).map((g) => (
                  <span
                    key={g}
                    className="rounded-md border border-[#111111] bg-[#FAFBF7] px-2 py-0.5 text-[11px] font-bold text-[#111111]"
                  >
                    {g}
                  </span>
                ))}
              </div>
              <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#33363F] sm:text-sm">
                {movie.overview}
              </p>
            </div>
          </div>

          {/* "Why We Picked This" Curator Note */}
          <div className="mt-4 rounded-xl border-2 border-[#111111] bg-[#FAFBF7] p-3 shadow-[2.5px_2.5px_0px_#111111]">
            <div className="mb-1 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-[#111111] bg-[#D0FF00] text-[#111111]">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                </span>
                WHY THIS FITS YOUR MOOD
              </span>
            </div>
            <p className="text-xs font-semibold leading-snug text-[#111111]">
              {movie.matchReason}
            </p>
          </div>

          {movie.watchProviders && movie.watchProviders.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4B4F58]">
                Stream on
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {movie.watchProviders.slice(0, 5).map((provider) => {
                  const badge = (
                    <img
                      src={provider.logoUrl}
                      alt={provider.name}
                      title={provider.name}
                      width={28}
                      height={28}
                      loading="lazy"
                      decoding="async"
                      className="h-7 w-7 rounded-lg border-2 border-[#111111] bg-white object-cover shadow-[2px_2px_0px_#111111]"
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
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t-2 border-dashed border-[#111111]/15 pt-3.5">
          {movie.trailerUrl && (
            <a
              href={movie.trailerUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onTrailerClick?.(movie)}
              className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-1.5 text-xs font-extrabold text-[#111111] transition hover:bg-[#c2ef00]"
            >
              Trailer
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => onToggleSave(movie)}
            className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] px-2.5 py-1.5 text-xs font-bold text-[#111111] transition ${
              isSaved ? "bg-[#00BCC8]" : "bg-white hover:bg-[#FAFBF7]"
            }`}
          >
            {isSaved ? (
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isSaved ? "Saved" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => onMoreLikeThis(movie)}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-white px-2.5 py-1.5 text-xs font-bold text-[#111111] transition hover:bg-[#00BCC8]/20"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Similar
          </button>
          <button
            type="button"
            onClick={() => onWatched(movie)}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-1.5 text-xs font-bold text-[#111111] transition hover:bg-[#D0FF00]"
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Watched
          </button>
          <button
            type="button"
            onClick={() => onNotInterested(movie)}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-1.5 text-xs font-bold text-[#111111] transition hover:bg-[#FF5C8D] hover:text-white"
          >
            <ThumbsDown className="h-3 w-3" aria-hidden="true" />
            Skip
          </button>
        </div>
      </article>
    </div>
  );
}
