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
  EyeOff,
  Film,
  Flame,
  Gem,
  Heart,
  Play,
  Popcorn,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Ticket,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type { RecommendedMovie } from "@/types/movie";
import {
  SPOT_ON_REASON_LABELS,
  AI_MISS_REASON_LABELS,
  type AiFeedbackRating,
  type AiMissReason,
  type SpotOnReason,
} from "@/lib/aiFeedback";
import {
  afterLayoutPaint,
  focusWithoutScroll,
  scrollToElement,
} from "@/lib/scrollFocus";
import {
  buildMovieSocialProof,
  extractYouTubeVideoId,
  type LiveMovieSocialStats,
} from "@/lib/socialProof";
import { evaluateStreamingAvailability } from "@/lib/streamingPrefs";
import { formatSafeRating, formatSafeRuntime } from "@/lib/tiebreaker";
import {
  formatRoundedFinishTime,
  getTimeOfDayCopy,
  type TimeOfDayCopy,
} from "@/lib/timeContext";
import { LANGUAGE_LABEL_MAP } from "@/lib/taxonomy";
import { computeVibeMeter } from "@/lib/vibeMeter";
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
  isPulsing?: boolean;
  focusTitleOnMount?: boolean;
  isLockedIn?: boolean;
  onLockInTonight?: (movie: RecommendedMovie) => void;
  onOpenTicketStub?: (movie: RecommendedMovie) => void;
  onPreviewTrailer?: (movie: RecommendedMovie, videoId: string) => void;
  liveSocialStats?: LiveMovieSocialStats | null;
  region?: string;
  userSubscriptions?: string[];
  now?: Date;
  timeCopy?: TimeOfDayCopy;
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
  isPulsing = false,
  focusTitleOnMount = false,
  isLockedIn = false,
  onLockInTonight,
  onOpenTicketStub,
  onPreviewTrailer,
  liveSocialStats = null,
  region = "US",
  userSubscriptions = [],
  now,
  timeCopy,
}: MovieResultCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const spotOnDrawerRef = useRef<HTMLDivElement | null>(null);
  const missDrawerRef = useRef<HTMLDivElement | null>(null);
  const firstMissChipRef = useRef<HTMLButtonElement | null>(null);
  const displayedSentRef = useRef(false);
  const meaningfulSentRef = useRef(false);
  const [openTray, setOpenTray] = useState<AiFeedbackRating | null>(null);
  const [trayActivityTick, setTrayActivityTick] = useState(0);
  const [spotOnBounce, setSpotOnBounce] = useState(false);
  const [saveBounce, setSaveBounce] = useState(false);
  const [plotExpanded, setPlotExpanded] = useState(false);

  // Close follow-up tray & collapse expanded plot whenever card switches movie
  useEffect(() => {
    setOpenTray(null);
    setPlotExpanded(false);
  }, [movie.id]);

  // Focus & scroll card cleanly after a single-card swap
  useEffect(() => {
    if (!focusTitleOnMount) return;
    return afterLayoutPaint(() => {
      scrollToElement(cardRef.current, { align: "center" });
      focusWithoutScroll(titleRef.current);
    });
  }, [focusTitleOnMount, movie.id]);

  // Keep opened feedback drawer centered in view (& focus first reason chip on miss)
  useEffect(() => {
    if (openTray === null) return;
    return afterLayoutPaint(() => {
      if (openTray === "spot_on") {
        scrollToElement(spotOnDrawerRef.current, { align: "center" });
      } else {
        scrollToElement(missDrawerRef.current, { align: "center" });
        focusWithoutScroll(firstMissChipRef.current);
      }
    });
  }, [openTray]);

  useEffect(() => {
    if (!spotOnBounce) return;
    const timer = setTimeout(() => setSpotOnBounce(false), 260);
    return () => clearTimeout(timer);
  }, [spotOnBounce]);

  useEffect(() => {
    if (!saveBounce) return;
    const timer = setTimeout(() => setSaveBounce(false), 260);
    return () => clearTimeout(timer);
  }, [saveBounce]);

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
  const runtimeLabel = formatSafeRuntime(movie.runtime);
  const ratingLabel = formatSafeRating(movie.rating);
  const finishInfo = formatRoundedFinishTime(movie.runtime, now ?? new Date());
  const effectiveTimeCopy = timeCopy ?? getTimeOfDayCopy(now ?? new Date());
  const vibeMeter = computeVibeMeter(movie);
  const streamInfo = evaluateStreamingAvailability(
    movie,
    region,
    userSubscriptions
  );
  const languageLabel =
    LANGUAGE_LABEL_MAP[movie.language] ?? movie.language.toUpperCase();
  const hasLongOverview = (movie.overview || "").trim().length > 110;

  const renderFeedbackPills = (variant: "desktop" | "mobile") => {
    if (!onFeedback) return null;
    const spotActive = feedbackState?.rating === "spot_on";
    const missActive = feedbackState?.rating === "missed";
    const spotLabel =
      spotActive && feedbackState?.spotOnReason
        ? `Spot on · ${SPOT_ON_REASON_LABELS[feedbackState.spotOnReason]}`
        : "Spot on";

    const pillBase =
      variant === "desktop"
        ? "nb-feedback-pill inline-flex h-9 items-center justify-center gap-1.5 rounded-xl py-1 pl-1 pr-2.5 text-xs font-extrabold tracking-tight"
        : "nb-feedback-pill flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 text-xs font-extrabold tracking-tight";

    const swatchSize = variant === "desktop" ? "h-5 w-5" : "h-6 w-6";

    return (
      <div
        className={
          variant === "desktop"
            ? "hidden items-center gap-1.5 md:flex"
            : "grid w-full grid-cols-2 gap-2 md:hidden"
        }
        role="group"
        aria-label="Rate this match"
      >
        <button
          type="button"
          onClick={() => {
            setSpotOnBounce(true);
            if (!spotActive) {
              onFeedback(movie, "spot_on");
              setOpenTray("spot_on");
            } else {
              setOpenTray((prev) => (prev === "spot_on" ? null : "spot_on"));
            }
            setTrayActivityTick((t) => t + 1);
          }}
          aria-pressed={spotActive}
          className={`${pillBase} nb-spot-on-pill ${
            spotActive ? "nb-spot-on-active" : ""
          } ${spotOnBounce ? "nb-micro-bounce" : ""}`}
        >
          <span
            className={`inline-flex ${swatchSize} shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111] ${
              spotActive ? "bg-white/75" : "nb-swatch-lime"
            }`}
          >
            {spotActive ? (
              <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
            ) : (
              <Flame className="h-3.5 w-3.5 stroke-[2.4]" aria-hidden="true" />
            )}
          </span>
          <span className="truncate">{spotLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!missActive) {
              onFeedback(movie, "missed");
              setOpenTray("missed");
            } else {
              setOpenTray((prev) => (prev === "missed" ? null : "missed"));
            }
            setTrayActivityTick((t) => t + 1);
          }}
          aria-label="Off vibe - tune this pick"
          aria-pressed={missActive}
          className={`${pillBase} nb-off-vibe-pill ${
            missActive ? "nb-off-vibe-active" : ""
          }`}
        >
          <span
            className={`inline-flex ${swatchSize} shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111] ${
              missActive ? "bg-white/75" : "nb-swatch-pink"
            }`}
          >
            <SlidersHorizontal
              className="h-3.5 w-3.5 stroke-[2.3]"
              aria-hidden="true"
            />
          </span>
          <span>Off vibe</span>
        </button>
      </div>
    );
  };

  if (isPrimary) {
    return (
      <div
        ref={cardRef}
        className="nb-card-enter relative scroll-mt-16 overflow-visible pt-2.5"
      >
        {/* Neo-brutalist folder tab */}
        <div
          aria-hidden="true"
          className="absolute left-6 top-0 h-4 w-28 rounded-t-xl border-[3px] border-b-0 border-[#111111] bg-[#D0FF00]"
        />
        <article
          className={`nb-card-lg relative max-w-full overflow-visible rounded-3xl p-3.5 sm:p-4 lg:p-5 ${
            isPulsing ? "nb-card-pulse ring-4 ring-[#D0FF00]/75" : ""
          }`}
        >
          {/* Single compact header row: #1 MATCH left | (desktop Spot on / Off vibe + Rating) right */}
          <div className="mb-3 flex w-full items-center justify-between gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111] sm:text-xs">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              #1 MATCH
            </span>

            <div className="flex shrink-0 items-center gap-2">
              {renderFeedbackPills("desktop")}

              {ratingLabel && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#111111] bg-[#00BCC8] px-2.5 py-1 text-xs font-extrabold text-[#111111] sm:px-3">
                  <Star
                    className="h-3.5 w-3.5 fill-[#D0FF00] text-[#111111]"
                    aria-hidden="true"
                  />
                  {ratingLabel}
                </span>
              )}
            </div>
          </div>

          {/* Responsive body: mobile horizontal poster+meta header; desktop full poster left + details right */}
          <div className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-2.5 sm:grid-cols-[104px_1fr] md:grid-cols-[200px_1fr] md:grid-rows-[auto_1fr] md:items-stretch md:gap-x-5 md:gap-y-0 xl:grid-cols-[218px_1fr]">
            <div className="w-[88px] shrink-0 sm:w-[104px] md:row-span-2 md:w-full">
              <MoviePoster
                title={movie.title}
                releaseYear={movie.releaseYear}
                genres={movie.genres}
                posterUrl={movie.posterUrl}
                priority
                className="rounded-lg md:max-h-[300px] md:rounded-2xl xl:max-h-[330px]"
              />
            </div>

            <div className="flex min-w-0 flex-col justify-center gap-1.5 md:col-start-2 md:row-start-1 md:justify-start">
              <h2
                ref={titleRef}
                tabIndex={-1}
                className="break-words font-display text-lg uppercase leading-tight text-[#111111] outline-none sm:text-xl md:text-2xl lg:text-3xl"
              >
                {movie.title}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#111111] sm:text-xs">
                <span className="rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2 py-0.5">
                  {movie.releaseYear}
                </span>
                {runtimeLabel && (
                  <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2 py-0.5">
                    <Clock className="h-3 w-3 text-[#00BCC8]" aria-hidden="true" />
                    {runtimeLabel}
                  </span>
                )}
                <span className="rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2 py-0.5">
                  {languageLabel}
                </span>
                {movie.certification && (
                  <span className="rounded-lg border-2 border-[#111111] bg-[#FAFBF7] px-2 py-0.5">
                    {movie.certification}
                  </span>
                )}
                {movie.genres.slice(0, 3).map((g) => (
                  <span
                    key={g}
                    className="rounded-lg border-2 border-[#111111] bg-[#00BCC8]/20 px-2 py-0.5"
                  >
                    {g}
                  </span>
                ))}
              </div>

              {/* 3-Signal Deterministic Vibe Meter */}
              <div
                className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-[#4B4F58] sm:text-[11px]"
                aria-label="Mood and pacing signals"
              >
                <span className="nb-vibe-chip rounded-md border border-[#111111]/35 bg-[#FAFBF7] px-2 py-0.5 text-[#111111]">
                  Pace: {vibeMeter.pace}
                </span>
                <span className="nb-vibe-chip rounded-md border border-[#111111]/35 bg-[#FAFBF7] px-2 py-0.5 text-[#111111]">
                  Tone: {vibeMeter.tone}
                </span>
                <span className="nb-vibe-chip rounded-md border border-[#111111]/35 bg-[#FAFBF7] px-2 py-0.5 text-[#111111]">
                  Energy: {vibeMeter.energy}
                </span>
                {finishInfo && (
                  <span className="hidden text-[11px] font-bold normal-case tracking-normal text-[#008C96] sm:inline">
                    · {finishInfo.label}
                  </span>
                )}
              </div>
            </div>

            <div className="col-span-2 flex min-w-0 flex-col gap-2.5 md:col-span-1 md:col-start-2 md:row-start-2 md:mt-2.5">
              {/* "The Pitch" Callout + Progressive Social Proof */}
              {(() => {
                const socialProof = buildMovieSocialProof(movie, liveSocialStats);
                return (
                  <div className="rounded-xl border-2 border-[#111111] bg-[#FAFBF7] px-3 py-2 shadow-[2.5px_2.5px_0px_#111111]">
                    <div className="mb-0.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded border-[1.5px] border-[#111111] bg-[#D0FF00] text-[#111111]">
                          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                        WHY THIS MOVIE
                      </span>
                      {socialProof && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008C96]">
                          <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{socialProof.label}</span>
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-2 text-xs font-semibold leading-snug text-[#111111] sm:text-sm">
                      {movie.matchReason}
                    </p>
                  </div>
                );
              })()}

              {onFeedback && openTray === "spot_on" && (
                <div
                  ref={spotOnDrawerRef}
                  className="nb-feedback-tray-positive animate-step rounded-2xl px-3.5 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="nb-swatch-lime inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111]">
                          <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span className="font-display text-xs uppercase tracking-wide text-[#111111] sm:text-[13px]">
                          WHAT MADE IT FIT?
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold text-[#4B4F58]">
                        Optional — helps tune future picks
                      </p>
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
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                          className={`nb-feedback-chip flex min-h-[40px] w-full items-center justify-start gap-2.5 rounded-xl py-1.5 pl-2 pr-3 text-left text-xs font-extrabold tracking-tight ${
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
                  </div>
                  {feedbackState?.spotOnReason && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#008C96]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Saved — future picks will adapt.
                    </p>
                  )}
                </div>
              )}

              {onFeedback && openTray === "missed" && (
                <div
                  ref={missDrawerRef}
                  className="nb-feedback-tray-negative animate-step rounded-2xl px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="nb-swatch-pink inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111]">
                          <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span className="font-display text-xs uppercase tracking-wide text-[#111111] sm:text-[13px]">
                          NOT THE VIBE?
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold text-[#4B4F58]">
                        Tell us why to swap it instantly
                      </p>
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
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(
                      Object.entries(AI_MISS_REASON_LABELS) as Array<
                        [AiMissReason, string]
                      >
                    ).map(([reasonKey, label], idx) => {
                      const selected = feedbackState?.missReason === reasonKey;
                      const { Icon, swatch } = MISS_CHIP_META[reasonKey];
                      return (
                        <button
                          key={reasonKey}
                          ref={idx === 0 ? firstMissChipRef : undefined}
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
                          className={`nb-feedback-chip flex min-h-[40px] w-full items-center justify-start gap-2.5 rounded-xl py-2 pl-2 pr-3 text-left text-xs font-extrabold tracking-tight ${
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
                  </div>
                  {feedbackState?.rating === "missed" && onSwapOnMiss && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenTray(null);
                        onSwapOnMiss(movie);
                      }}
                      className="nb-btn mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#D0FF00] px-4 text-xs font-extrabold text-[#111111] sm:text-sm"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Swap this pick
                    </button>
                  )}
                </div>
              )}

              <div>
                <p
                  className={`${
                    plotExpanded ? "" : "line-clamp-2 md:line-clamp-3"
                  } text-xs leading-relaxed text-[#33363F] sm:text-sm`}
                >
                  {movie.overview || "Overview unavailable from metadata."}
                </p>
                {hasLongOverview && (
                  <button
                    type="button"
                    onClick={() => setPlotExpanded((v) => !v)}
                    className="mt-0.5 inline-flex items-center text-[11px] font-extrabold text-[#008C96] underline decoration-1 underline-offset-2 md:hidden"
                  >
                    {plotExpanded ? "Less" : "Read plot"}
                  </button>
                )}
              </div>

              {/* Regional Streaming Availability Row (never silently vanishes) */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4B4F58]">
                  Stream ({streamInfo.displayRegion})
                </span>
                {streamInfo.status === "unavailable" ? (
                  <span className="rounded-lg border border-dashed border-[#111111]/30 bg-[#FAFBF7] px-2.5 py-1 text-[11px] font-bold text-[#4B4F58]">
                    {streamInfo.fallbackText}
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {streamInfo.status === "other_apps" &&
                      userSubscriptions.length > 0 && (
                        <span className="text-[11px] font-bold text-[#4B4F58]">
                          {streamInfo.fallbackText}
                        </span>
                      )}
                    {[
                      ...streamInfo.matchingProviders.map((p) => ({
                        provider: p,
                        matched: true,
                      })),
                      ...streamInfo.otherProviders.map((p) => ({
                        provider: p,
                        matched: false,
                      })),
                    ]
                      .slice(0, 6)
                      .map(({ provider, matched }) => {
                        const badge = (
                          <img
                            src={provider.logoUrl}
                            alt={provider.name}
                            title={
                              matched
                                ? `${provider.name} (Your app)`
                                : provider.name
                            }
                            width={30}
                            height={30}
                            loading="lazy"
                            decoding="async"
                            className={`h-7 w-7 rounded-lg border-2 bg-white object-cover shadow-[2px_2px_0px_#111111] transition hover:-translate-y-0.5 sm:h-8 sm:w-8 ${
                              matched
                                ? "border-[#111111] ring-2 ring-[#D0FF00]"
                                : "border-[#111111]"
                            }`}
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
                )}
              </div>

              {renderFeedbackPills("mobile")}

              {/* Aligned Bottom Action Area: Primary CTA row (3 buttons max -> zero orphan wrap) + clean utility row */}
              <div className="mt-auto flex flex-col gap-2 pt-1">
                {isLockedIn && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#111111] bg-[#D0FF00]/55 px-3 py-2 text-xs font-extrabold text-[#111111]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] border-[#111111] bg-[#D0FF00] text-[#111111]">
                        <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                      </span>
                      <span>
                        {effectiveTimeCopy.lockedLabel}
                        {finishInfo ? ` · ${finishInfo.label}` : ""}
                      </span>
                    </span>
                    <div className="flex items-center gap-3">
                      {onOpenTicketStub && (
                        <button
                          type="button"
                          onClick={() => onOpenTicketStub(movie)}
                          className="text-[11px] font-extrabold underline decoration-2 underline-offset-2 hover:opacity-80"
                        >
                          Ticket
                        </button>
                      )}
                      {onLockInTonight && (
                        <button
                          type="button"
                          onClick={() => onLockInTonight(movie)}
                          className="text-[11px] font-extrabold underline decoration-2 underline-offset-2 hover:opacity-80"
                        >
                          Undo
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Primary CTA row: Watch / Trailer / Save on ONE straight horizontal desktop row */}
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-nowrap sm:items-center">
                  {(onOpenTicketStub || onLockInTonight) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenTray(null);
                        if (onOpenTicketStub) {
                          onOpenTicketStub(movie);
                        } else {
                          onLockInTonight?.(movie);
                        }
                      }}
                      className={`nb-btn col-span-2 inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-extrabold text-[#111111] sm:col-span-1 sm:text-sm ${
                        isLockedIn ? "bg-[#00BCC8]" : "bg-[#D0FF00]"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.75] sm:h-4 sm:w-4" aria-hidden="true" />
                      {isLockedIn
                        ? effectiveTimeCopy.lockedLabel
                        : effectiveTimeCopy.ctaLabel}
                    </button>
                  )}

                  {(() => {
                    const videoId = extractYouTubeVideoId(movie.trailerUrl);
                    if (videoId && onPreviewTrailer) {
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenTray(null);
                            onPreviewTrailer(movie, videoId);
                          }}
                          className={`nb-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold text-[#111111] sm:px-4 sm:text-sm ${
                            onOpenTicketStub || onLockInTonight
                              ? "bg-white"
                              : "col-span-2 bg-[#D0FF00] sm:col-span-1"
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" aria-hidden="true" />
                          Preview Trailer
                        </button>
                      );
                    }
                    if (!movie.trailerUrl) return null;
                    return (
                      <a
                        href={movie.trailerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          setOpenTray(null);
                          onTrailerClick?.(movie);
                        }}
                        className={`nb-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold text-[#111111] sm:px-4 sm:text-sm ${
                          onOpenTicketStub || onLockInTonight
                            ? "bg-white"
                            : "col-span-2 bg-[#D0FF00] sm:col-span-1"
                        }`}
                      >
                        Preview Trailer
                        <ExternalLink className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                      </a>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => {
                      setOpenTray(null);
                      setSaveBounce(true);
                      onToggleSave(movie);
                    }}
                    className={`nb-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-bold text-[#111111] sm:px-4 sm:text-sm ${
                      isSaved ? "bg-[#00BCC8]" : "bg-white"
                    } ${saveBounce ? "nb-micro-bounce" : ""}`}
                  >
                    {isSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                        Save for Later
                      </>
                    )}
                  </button>
                </div>

                {/* Secondary utility strip: More Like This + Seen It + Not Tonight cleanly aligned without orphan wrapping */}
                <div className="grid grid-cols-3 gap-1.5 border-t-2 border-dashed border-[#111111]/15 pt-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenTray(null);
                      onMoreLikeThis(movie);
                    }}
                    className="nb-action-chip inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold tracking-tight sm:min-h-[34px] sm:px-3 sm:text-xs"
                  >
                    <Sparkles className="h-3 w-3 shrink-0 text-[#008C96]" aria-hidden="true" />
                    <span className="truncate">More Like This</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Seen It - mark already watched"
                    onClick={() => {
                      setOpenTray(null);
                      onWatched(movie);
                    }}
                    className="nb-action-chip nb-action-chip-watched inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-[11px] font-extrabold tracking-tight sm:min-h-[34px] sm:px-3 sm:text-xs"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0 stroke-[2.3]" aria-hidden="true" />
                    <span>Seen It</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Not Tonight - hide this pick"
                    onClick={() => {
                      setOpenTray(null);
                      onNotInterested(movie);
                    }}
                    className="nb-action-chip nb-action-chip-dismiss inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-[11px] font-extrabold tracking-tight sm:min-h-[34px] sm:px-3 sm:text-xs"
                  >
                    <EyeOff className="h-3.5 w-3.5 shrink-0 stroke-[2.3]" aria-hidden="true" />
                    <span>Not Tonight</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // Alternative recommendation card (neo-brutalist folder style)
  return (
    <div
      ref={cardRef}
      className="nb-card-enter relative flex h-full scroll-mt-16 flex-col pt-3"
    >
      <div
        aria-hidden="true"
        className="absolute left-5 top-0 h-4 w-28 rounded-t-lg border-[2.5px] border-b-0 border-[#111111] bg-[#00BCC8]"
      />
      <article
        className={`nb-card flex max-w-full flex-1 flex-col justify-between rounded-3xl p-4 sm:p-5 ${
          isPulsing ? "nb-card-pulse ring-4 ring-[#D0FF00]/75" : ""
        }`}
      >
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
                <h3
                  ref={titleRef}
                  tabIndex={-1}
                  className="min-w-0 break-words font-display text-base uppercase leading-snug text-[#111111] outline-none sm:text-lg"
                >
                  {movie.title}
                </h3>
                {formatSafeRating(movie.rating) && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-2 py-0.5 text-xs font-extrabold text-[#111111]">
                    <Star className="h-3 w-3 fill-[#111111]" aria-hidden="true" />
                    {movie.rating!.toFixed(1)}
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
                WHY THIS MOVIE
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
          {(() => {
            const videoId = extractYouTubeVideoId(movie.trailerUrl);
            if (videoId && onPreviewTrailer) {
              return (
                <button
                  type="button"
                  onClick={() => onPreviewTrailer(movie, videoId)}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-1.5 text-xs font-extrabold text-[#111111] transition hover:bg-[#c2ef00]"
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  Trailer
                </button>
              );
            }
            if (!movie.trailerUrl) return null;
            return (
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
            );
          })()}
          <button
            type="button"
            onClick={() => {
              setSaveBounce(true);
              onToggleSave(movie);
            }}
            className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] px-2.5 py-1.5 text-xs font-bold text-[#111111] transition ${
              isSaved ? "bg-[#00BCC8]" : "bg-white hover:bg-[#FAFBF7]"
            } ${saveBounce ? "nb-micro-bounce" : ""}`}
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
            className="nb-action-chip nb-action-chip-watched inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold tracking-tight"
          >
            <Eye className="h-3.5 w-3.5 shrink-0 stroke-[2.4]" aria-hidden="true" />
            <span>Seen It</span>
          </button>
          <button
            type="button"
            onClick={() => onNotInterested(movie)}
            className="nb-action-chip nb-action-chip-dismiss inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold tracking-tight"
          >
            <EyeOff className="h-3.5 w-3.5 shrink-0 stroke-[2.4]" aria-hidden="true" />
            <span>Skip</span>
          </button>
        </div>
      </article>
    </div>
  );
}
