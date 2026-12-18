"use client";

import { useEffect, useMemo, useState } from "react";
import { Clapperboard, Film, Sparkles } from "lucide-react";
import {
  fetchNewsFactsOnce,
  pickLoaderFact,
  type LoaderFact,
} from "@/data/loaderFacts";

// Track shown IDs in memory across the session so the user never sees back-to-back repeats
const sessionShownFactIds = new Set<string>();
let lastSessionFactId: string | null = null;

interface CinemaLoaderProps {
  mode?: "main" | "similar";
  anchorTitle?: string;
  vibePrompt?: string | null;
  region?: string;
  selectedAppLabels?: string[];
  watchingWith?: string;
}

function summarizePromptSnippet(prompt: string | null | undefined): string | null {
  if (!prompt) return null;
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > 42 ? `${clean.slice(0, 39).trim()}…` : clean;
}

export function CinemaLoader({
  mode = "main",
  anchorTitle,
  vibePrompt = null,
  region = "US",
  selectedAppLabels = [],
  watchingWith = "solo",
}: CinemaLoaderProps) {
  const [stage, setStage] = useState(0);
  const [slowFact, setSlowFact] = useState<LoaderFact | null>(null);

  // Advance Luma's projection-booth RPG dialogue stages deterministically
  useEffect(() => {
    setStage(0);
    const t1 = setTimeout(() => setStage(1), 2100);
    const t2 = setTimeout(() => setStage(2), 4500);
    const t3 = setTimeout(() => setStage(3), 7200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [mode, anchorTitle, vibePrompt]);

  // Lazy fetch `/news-facts.json` + 3000ms threshold micro-fact reveal (clean teardown on unmount)
  useEffect(() => {
    let cancelled = false;
    let liveNewsSnapshot: LoaderFact[] = [];

    void fetchNewsFactsOnce().then((items) => {
      if (!cancelled) {
        liveNewsSnapshot = items;
      }
    });

    const factTimer = setTimeout(() => {
      if (cancelled) return;
      const picked = pickLoaderFact({
        liveNews: liveNewsSnapshot,
        shownIds: sessionShownFactIds,
        lastShownId: lastSessionFactId,
      });
      sessionShownFactIds.add(picked.id);
      lastSessionFactId = picked.id;
      setSlowFact(picked);
    }, 3000);

    return () => {
      cancelled = true;
      clearTimeout(factTimer);
    };
  }, []);

  const promptSnippet = useMemo(
    () => summarizePromptSnippet(vibePrompt),
    [vibePrompt]
  );

  const streamingTarget =
    selectedAppLabels.length > 0
      ? `${selectedAppLabels.slice(0, 2).join(" / ")} (${region})`
      : `${region} streaming shelves`;

  const roomLabel =
    watchingWith === "family"
      ? "Family-safe"
      : watchingWith === "date"
        ? "Date-night"
        : watchingWith === "friends"
          ? "Friends-night"
          : null;

  const activeFilmFrame = Math.min(3, stage);

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Luma is finding your movie match"
      className="relative pt-2.5"
    >
      {/* Neo-brutalist top folder tab */}
      <div
        aria-hidden="true"
        className="absolute left-6 top-0 h-4 w-28 rounded-t-xl border-[3px] border-b-0 border-[#111111] bg-[#D0FF00]"
      />

      <div className="nb-card-lg relative flex min-h-[305px] flex-col justify-between overflow-hidden rounded-3xl bg-white p-4 sm:min-h-[365px] sm:p-5 lg:p-6">
        {/* Top Booth Status Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {mode === "similar" && anchorTitle
                ? `Matching ${anchorTitle}`
                : "Booth #1 · Rolling"}
            </span>
          </div>

          {/* 3-Frame Filmstrip Progress */}
          <div
            aria-hidden="true"
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-1"
          >
            <Film className="mr-0.5 h-3 w-3 text-[#008C96]" />
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full border border-[#111111] transition-all duration-300 ${
                  idx <= activeFilmFrame
                    ? "w-4 bg-[#D0FF00]"
                    : "w-2 bg-white opacity-60"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Center Projection Stage: Luma Owl + Vintage Projector + Light Beam */}
        <div className="my-4 flex flex-col items-center justify-center gap-4 sm:my-5 sm:flex-row sm:items-end sm:gap-6">
          <div className="relative flex items-end justify-center gap-2 rounded-2xl border-2 border-[#111111] bg-[#FAFBF7] px-4 pb-3 pt-4 shadow-[3px_3px_0px_#111111]">
            {/* Luma Owl Mascot gently bobbing */}
            <div className="luma-bob relative z-10 flex shrink-0 flex-col items-center">
              {/* eslint-disable-next-line @next/next/img-element */}
              <img
                src="/mascot_luma.svg"
                alt="Luma the Owl operating the movie projector"
                width={64}
                height={78}
                className="brand-luma-mark aspect-[400/486] h-16 w-auto select-none sm:h-20"
                draggable={false}
              />
            </div>

            {/* Compact Neo-Brutalist Film Projector SVG */}
            <svg
              viewBox="0 0 112 72"
              className="h-16 w-24 shrink-0 sm:h-20 sm:w-28"
              fill="none"
              aria-hidden="true"
            >
              {/* Soft flickering projector light beam */}
              <polygon
                points="74,34 111,16 111,58 74,44"
                fill="url(#lumaBeamGrad)"
                className="projector-beam"
              />
              <defs>
                <linearGradient id="lumaBeamGrad" x1="0%" y1="50%" x2="100%" y2="50%">
                  <stop offset="0%" stopColor="#D0FF00" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#00BCC8" stopOpacity="0.04" />
                </linearGradient>
              </defs>

              {/* Left Reel (Teal) */}
              <g className="projector-reel-spin">
                <circle
                  cx="28"
                  cy="22"
                  r="14"
                  fill="#00BCC8"
                  stroke="#111111"
                  strokeWidth="2.5"
                />
                <circle cx="28" cy="22" r="3.5" fill="#111111" />
                <circle cx="28" cy="14" r="2" fill="#FAFBF7" />
                <circle cx="28" cy="30" r="2" fill="#FAFBF7" />
                <circle cx="20" cy="22" r="2" fill="#FAFBF7" />
                <circle cx="36" cy="22" r="2" fill="#FAFBF7" />
              </g>

              {/* Right Reel (Acid Lime) */}
              <g className="projector-reel-spin-fast">
                <circle
                  cx="55"
                  cy="24"
                  r="11.5"
                  fill="#D0FF00"
                  stroke="#111111"
                  strokeWidth="2.5"
                />
                <circle cx="55" cy="24" r="3" fill="#111111" />
                <circle cx="55" cy="17.5" r="1.7" fill="#FAFBF7" />
                <circle cx="55" cy="30.5" r="1.7" fill="#FAFBF7" />
                <circle cx="48.5" cy="24" r="1.7" fill="#FAFBF7" />
                <circle cx="61.5" cy="24" r="1.7" fill="#FAFBF7" />
              </g>

              {/* Projector Body */}
              <rect
                x="18"
                y="34"
                width="46"
                height="24"
                rx="6"
                fill="#FFFFFF"
                stroke="#111111"
                strokeWidth="2.5"
              />
              {/* Lens Barrel */}
              <rect
                x="63"
                y="36"
                width="12"
                height="13"
                rx="3"
                fill="#111111"
              />
              <rect
                x="25"
                y="41"
                width="14"
                height="9"
                rx="2"
                fill="#FF5C8D"
                stroke="#111111"
                strokeWidth="1.8"
              />
              {/* Tripod Stand Legs */}
              <line
                x1="31"
                y1="58"
                x2="23"
                y2="68"
                stroke="#111111"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="51"
                y1="58"
                x2="59"
                y2="68"
                stroke="#111111"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {/* Cute floating RPG status badge on stage */}
            <span className="absolute -right-2 -top-2 inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#FFD400] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#111111] shadow-[2px_2px_0px_#111111]">
              <Clapperboard className="h-3 w-3" aria-hidden="true" />
              Live
            </span>
          </div>

          {/* Game-Character RPG Dialogue Box */}
          <div className="relative w-full max-w-md flex-1 pt-3">
            {/* Character Nameplate Tab */}
            <div className="absolute left-3 top-0 z-10 inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#111111] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#D0FF00]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#D0FF00]"
              />
              LUMA · CURATOR
            </div>

            <div className="nb-dialogue-box relative rounded-2xl px-4 pb-3.5 pt-4.5">
              <p className="min-h-[3.1rem] text-xs font-semibold leading-relaxed text-[#111111] sm:text-sm">
                {stage === 0 && (
                  <>
                    {mode === "similar" && anchorTitle ? (
                      <>
                        &ldquo;Ooh! Grabbing fresh reels that share{" "}
                        <span className="nb-dialogue-token">{anchorTitle}</span>
                        &rsquo;s exact pulse&hellip;&rdquo;
                      </>
                    ) : promptSnippet ? (
                      <>
                        &ldquo;Ooh, nice brief! Searching the vault for{" "}
                        <span className="nb-dialogue-token">{promptSnippet}</span>
                        &hellip;&rdquo;
                      </>
                    ) : (
                      <>
                        &ldquo;On it! Spinning up the projector for your{" "}
                        <span className="nb-dialogue-token">
                          {roomLabel ? `${roomLabel} ` : ""}mood match
                        </span>
                        &hellip;&rdquo;
                      </>
                    )}
                  </>
                )}

                {stage === 1 && (
                  <>
                    &ldquo;Checking availability on{" "}
                    <span className="nb-dialogue-token-teal">{streamingTarget}</span>
                    {roomLabel ? (
                      <>
                        {" "}
                        &amp; keeping it{" "}
                        <span className="nb-dialogue-token">{roomLabel}</span>
                      </>
                    ) : null}
                    &hellip;&rdquo;
                  </>
                )}

                {stage === 2 && (
                  <>
                    &ldquo;Tossing out <span className="nb-dialogue-token">4.2/10 filler</span>,
                    seen-it repeats &amp; sloppy remakes&hellip;&rdquo;
                  </>
                )}

                {stage >= 3 && (
                  <>
                    &ldquo;Still hunting &mdash;{" "}
                    <span className="nb-dialogue-token-teal">
                      double-checking real TMDB dates &amp; cuts
                    </span>{" "}
                    so I never hand you a bad match.&rdquo;
                  </>
                )}
              </p>

              {/* Cute RPG dialogue advance triangle */}
              <span
                aria-hidden="true"
                className="dialogue-caret absolute bottom-2 right-3 text-xs font-black text-[#008C96]"
              >
                ▾
              </span>
            </div>
          </div>
        </div>

        {/* 3-Second Threshold Micro-Fact / Daily Buzz Line (never flashes < 3s) */}
        <div className="min-h-[1.5rem] text-center">
          {slowFact && (
            <p className="nb-loader-fact-enter mx-auto line-clamp-2 max-w-xl text-[11px] font-bold leading-snug text-[#4B4F58] sm:text-xs">
              {slowFact.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
