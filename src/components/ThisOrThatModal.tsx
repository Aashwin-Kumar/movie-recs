"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  Tv,
  X,
} from "lucide-react";
import type { RecommendedMovie } from "@/types/movie";
import {
  buildContentIntensityCue,
  buildTiebreakerMatchup,
  buildVibeForkLabel,
  formatRuntimeDelta,
  formatSafeRating,
  formatSafeRuntime,
} from "@/lib/tiebreaker";
import { formatRoundedFinishTime } from "@/lib/timeContext";
import { evaluateStreamingAvailability } from "@/lib/streamingPrefs";
import { MoviePoster } from "./MoviePoster";

interface ThisOrThatModalProps {
  open: boolean;
  activeMovie: RecommendedMovie | null;
  activeSet: RecommendedMovie[];
  sessionPool: RecommendedMovie[];
  excludedIds?: Set<number>;
  region: string;
  userSubscriptions: string[];
  now?: Date;
  onClose: () => void;
  onSelectWinner: (winner: RecommendedMovie) => void;
}

export function ThisOrThatModal({
  open,
  activeMovie,
  activeSet,
  sessionPool,
  excludedIds,
  region,
  userSubscriptions,
  now,
  onClose,
  onSelectWinner,
}: ThisOrThatModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [challengerOffset, setChallengerOffset] = useState(0);

  const matchup = useMemo(
    () =>
      buildTiebreakerMatchup({
        activeMovie,
        activeSet,
        sessionPool,
        excludedIds,
      }),
    [activeMovie, activeSet, sessionPool, excludedIds]
  );

  useEffect(() => {
    if (!open) return;
    setChallengerOffset(0);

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
  }, [open, activeMovie?.id, onClose]);

  const challengers = useMemo(() => {
    if (!matchup.optionB) return [];
    return [matchup.optionB, ...matchup.remainingChallengers];
  }, [matchup.optionB, matchup.remainingChallengers]);

  if (!open || !matchup.optionA || challengers.length === 0) return null;

  const optionA = matchup.optionA;
  const optionB = challengers[challengerOffset % challengers.length];
  const hasMoreChallengers = challengers.length > 1;
  const currentTime = now ?? new Date();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Instant A vs B Tiebreaker"
      onClick={onClose}
    >
      <div
        className="nb-card-lg animate-step relative max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b-2 border-[#111111] pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#111111]">
              <Swords className="h-3.5 w-3.5" aria-hidden="true" />
              Instant Tiebreaker
            </span>
            <h2 className="mt-2 font-display text-xl uppercase leading-tight text-[#111111] sm:text-2xl">
              Compare Pick A vs B
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#4B4F58]">
              1 quick side-by-side: keep your current #1 match or switch instantly.
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close tiebreaker"
            className="nb-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#111111]"
          >
            <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          {[optionA, optionB].map((contender, idx) => {
            const isCurrentPick = idx === 0;
            const rt = formatSafeRuntime(contender.runtime);
            const ratingLabel = formatSafeRating(contender.rating);
            const runtimeDelta = !isCurrentPick
              ? formatRuntimeDelta(optionA.runtime, contender.runtime)
              : null;
            const finishTime = formatRoundedFinishTime(
              contender.runtime,
              currentTime
            );
            const vibeFork = buildVibeForkLabel(contender);
            const intensityCue = buildContentIntensityCue(contender);
            const streamInfo = evaluateStreamingAvailability(
              contender,
              region,
              userSubscriptions
            );

            return (
              <div
                key={contender.id}
                className="flex flex-col justify-between rounded-2xl border-2 border-[#111111] bg-[#FAFBF7] p-3.5 shadow-[3px_3px_0px_#111111] sm:p-4"
              >
                <div>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border-[1.5px] border-[#111111] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111] ${
                        isCurrentPick ? "bg-[#D0FF00]" : "bg-[#00BCC8]"
                      }`}
                    >
                      {isCurrentPick ? "CURRENT PICK" : "ALTERNATIVE"}
                    </span>
                    {runtimeDelta && (
                      <span className="rounded-md border-[1.5px] border-[#111111] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#111111]">
                        {runtimeDelta}
                      </span>
                    )}
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-20 shrink-0 sm:w-24">
                      <MoviePoster
                        title={contender.title}
                        releaseYear={contender.releaseYear}
                        genres={contender.genres}
                        posterUrl={contender.posterUrl}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-display text-base uppercase leading-snug text-[#111111] sm:text-lg">
                        {contender.title}
                      </h3>
                      <p className="mt-0.5 text-xs font-bold text-[#4B4F58]">
                        {contender.releaseYear}
                        {rt ? ` · ${rt}` : ""}
                        {ratingLabel ? ` · ${ratingLabel}` : ""}
                      </p>
                      {finishTime && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#008C96]">
                          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{finishTime.label}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Decisive A vs B cues instead of paragraph blurbs */}
                  <div className="mt-3 space-y-1.5 rounded-xl border-2 border-[#111111] bg-white p-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-extrabold text-[#111111]">
                      <Sparkles
                        className="h-3.5 w-3.5 shrink-0 text-[#008C96]"
                        aria-hidden="true"
                      />
                      <span>{vibeFork}</span>
                    </div>

                    <div className="flex items-center gap-1.5 font-bold text-[#33363F]">
                      <ShieldAlert
                        className="h-3.5 w-3.5 shrink-0 text-[#FF5C8D]"
                        aria-hidden="true"
                      />
                      <span>{intensityCue}</span>
                    </div>

                    <div className="flex items-center gap-1.5 font-bold text-[#33363F]">
                      <Tv
                        className="h-3.5 w-3.5 shrink-0 text-[#008C96]"
                        aria-hidden="true"
                      />
                      {streamInfo.status === "on_your_apps" ? (
                        <span className="truncate text-[#111111]">
                          On your apps:{" "}
                          {streamInfo.matchingProviders
                            .slice(0, 2)
                            .map((p) => p.name)
                            .join(", ")}
                        </span>
                      ) : streamInfo.status === "other_apps" ? (
                        <span className="truncate">
                          Streams ({streamInfo.displayRegion}):{" "}
                          {streamInfo.otherProviders
                            .slice(0, 2)
                            .map((p) => p.name)
                            .join(", ")}
                        </span>
                      ) : (
                        <span>{streamInfo.fallbackText}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectWinner(contender)}
                    className={`nb-btn flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[#111111] sm:text-sm ${
                      isCurrentPick ? "bg-[#D0FF00]" : "bg-[#00BCC8]"
                    }`}
                  >
                    <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                    {isCurrentPick ? "Keep This One" : "Switch to This"}
                  </button>

                  {!isCurrentPick && hasMoreChallengers && (
                    <button
                      type="button"
                      onClick={() => setChallengerOffset((n) => n + 1)}
                      className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 text-xs font-bold text-[#4B4F58] underline decoration-1 underline-offset-4 hover:text-[#111111]"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      See another challenger
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
