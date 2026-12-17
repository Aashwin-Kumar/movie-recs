"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Clock, RotateCcw, Sparkles, Star, Swords, X } from "lucide-react";
import type { RecommendedMovie } from "@/types/movie";
import { formatCreditsRollTime } from "@/lib/socialProof";
import { MoviePoster } from "./MoviePoster";

interface ThisOrThatModalProps {
  open: boolean;
  candidates: RecommendedMovie[];
  onClose: () => void;
  onSelectWinner: (winner: RecommendedMovie) => void;
}

function formatShortRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function ThisOrThatModal({
  open,
  candidates,
  onClose,
  onSelectWinner,
}: ThisOrThatModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const uniquePool = useMemo(() => {
    const seen = new Set<number>();
    const out: RecommendedMovie[] = [];
    for (const movie of candidates) {
      if (seen.has(movie.id)) continue;
      seen.add(movie.id);
      out.push(movie);
      if (out.length >= 6) break;
    }
    return out;
  }, [candidates]);

  const [champion, setChampion] = useState<RecommendedMovie | null>(null);
  const [challenger, setChallenger] = useState<RecommendedMovie | null>(null);
  const [queue, setQueue] = useState<RecommendedMovie[]>([]);
  const [round, setRound] = useState(1);
  const [winner, setWinner] = useState<RecommendedMovie | null>(null);

  const resetBracket = () => {
    if (uniquePool.length < 2) {
      setChampion(uniquePool[0] ?? null);
      setChallenger(null);
      setQueue([]);
      setWinner(uniquePool[0] ?? null);
      setRound(1);
      return;
    }
    setChampion(uniquePool[0]);
    setChallenger(uniquePool[1]);
    setQueue(uniquePool.slice(2));
    setWinner(null);
    setRound(1);
  };

  useEffect(() => {
    if (!open) return;
    resetBracket();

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, uniquePool]);

  if (!open || uniquePool.length === 0) return null;

  const totalRounds = Math.max(1, uniquePool.length - 1);

  const handleChoose = (picked: RecommendedMovie) => {
    if (queue.length === 0) {
      setWinner(picked);
      setChampion(picked);
      setChallenger(null);
      return;
    }
    const [nextMovie, ...rest] = queue;
    setChampion(picked);
    setChallenger(nextMovie);
    setQueue(rest);
    setRound((r) => r + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Quick tie-breaker: This or That"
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
              {winner
                ? "Decision Settled"
                : `Quick Face-Off · Round ${Math.min(round, totalRounds)} of ${totalRounds}`}
            </span>
            <h2 className="mt-2 font-display text-xl uppercase leading-tight text-[#111111] sm:text-2xl">
              {winner ? "Tonight's Winner Is Ready" : "Which vibe wins tonight?"}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#4B4F58]">
              {winner
                ? "No more scrolling. Lock this in and press play."
                : "Go with your gut — two fast picks instead of overthinking."}
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close tie-breaker"
            className="nb-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#111111]"
          >
            <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        {winner ? (
          <div className="rounded-2xl border-2 border-[#111111] bg-[#FAFBF7] p-4 shadow-[4px_4px_0px_#111111] sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="mx-auto w-28 shrink-0 sm:mx-0 sm:w-32">
                <MoviePoster
                  title={winner.title}
                  releaseYear={winner.releaseYear}
                  genres={winner.genres}
                  posterUrl={winner.posterUrl}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-[#111111]">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Winner
                  </span>
                  {winner.rating !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-[#00BCC8] px-2.5 py-0.5 text-xs font-extrabold text-[#111111]">
                      <Star className="h-3 w-3 fill-[#D0FF00]" aria-hidden="true" />
                      {winner.rating.toFixed(1)}
                    </span>
                  )}
                </div>
                <h3 className="mt-2 font-display text-2xl uppercase leading-tight text-[#111111]">
                  {winner.title} ({winner.releaseYear})
                </h3>
                {formatCreditsRollTime(winner.runtime) && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#008C96]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatShortRuntime(winner.runtime)} ·{" "}
                    {formatCreditsRollTime(winner.runtime)}
                  </p>
                )}
                <p className="mt-2 text-xs font-semibold leading-snug text-[#33363F] sm:text-sm">
                  {winner.matchReason}
                </p>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => onSelectWinner(winner)}
                    className="nb-btn inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D0FF00] px-4 text-xs font-extrabold text-[#111111] sm:text-sm"
                  >
                    <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                    Watch This Tonight
                  </button>
                  <button
                    type="button"
                    onClick={resetBracket}
                    className="nb-btn inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-[#111111] sm:text-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    Rematch
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          champion &&
          challenger && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              {[champion, challenger].map((contender, idx) => {
                const rt = formatShortRuntime(contender.runtime);
                return (
                  <div
                    key={contender.id}
                    className="flex flex-col justify-between rounded-2xl border-2 border-[#111111] bg-[#FAFBF7] p-3.5 shadow-[3px_3px_0px_#111111] sm:p-4"
                  >
                    <div>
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
                          <span className="inline-block rounded-md border border-[#111111] bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                            Option {idx === 0 ? "A" : "B"}
                          </span>
                          <h3 className="mt-1.5 break-words font-display text-base uppercase leading-snug text-[#111111] sm:text-lg">
                            {contender.title}
                          </h3>
                          <p className="mt-1 text-xs font-bold text-[#4B4F58]">
                            {contender.releaseYear}
                            {rt ? ` · ${rt}` : ""}
                            {contender.rating !== null
                              ? ` · ★ ${contender.rating.toFixed(1)}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-3 text-xs font-semibold leading-snug text-[#33363F]">
                        {contender.matchReason}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleChoose(contender)}
                      className={`nb-btn mt-4 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[#111111] sm:text-sm ${
                        idx === 0 ? "bg-[#D0FF00]" : "bg-[#00BCC8]"
                      }`}
                    >
                      <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                      This One Wins
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
    </div>
  );
}
