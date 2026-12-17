"use client";

import {
  Bookmark,
  Fingerprint,
  Gift,
  Play,
  UserRoundX,
} from "lucide-react";

const TRUST_INDICATORS = [
  { label: "Completely free", icon: Gift },
  { label: "No signup", icon: UserRoundX },
  { label: "No account required", icon: Fingerprint },
] as const;

interface WelcomeScreenProps {
  onStart: () => void;
}

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  return (
    <section
      aria-label="Welcome to FilmRecommender"
      className="animate-step mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-8 text-center sm:px-6 sm:py-12 lg:px-8"
    >
      {/* Eyebrow */}
      <p className="inline-flex max-w-full items-center rounded-full border-2 border-[#111111] bg-[#00BCC8] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#111111] shadow-[3px_3px_0px_#111111] sm:px-4 sm:py-1.5 sm:text-xs sm:tracking-widest">
        YOUR PERSONAL MOVIE RECOMMENDER
      </p>

      {/* Main H1 */}
      <h1 className="mt-5 w-full max-w-full break-words font-display text-3xl font-black uppercase leading-[1.05] tracking-tight text-[#111111] sm:mt-6 sm:text-5xl md:text-6xl">
        <span className="sr-only">Film Recommender: </span>
        <span className="block">STOP SCROLLING.</span>
        <span className="mt-1 block text-[#008C96] drop-shadow-[2px_2px_0px_rgba(17,17,17,0.14)]">
          START WATCHING.
        </span>
      </h1>

      {/* Supporting Headline directly under H1 */}
      <h2 className="mt-4 text-balance font-display text-lg uppercase leading-snug tracking-tight text-[#111111] sm:mt-5 sm:text-2xl">
        Not sure what to watch tonight?
      </h2>

      {/* Primary CTA */}
      <div className="mt-6 flex w-full flex-col items-center gap-3 sm:mt-7">
        <button
          type="button"
          onClick={onStart}
          className="hero-cta nb-btn group inline-flex w-full max-w-xs cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[#D0FF00] px-7 py-4 font-display text-base uppercase text-[#111111] sm:w-auto sm:max-w-none sm:px-11 sm:py-5 sm:text-xl"
        >
          <span>FIND MY NEXT MOVIE</span>
          <Play
            className="h-5 w-5 shrink-0 fill-current transition-transform duration-200 group-hover:translate-x-1 sm:h-6 sm:w-6"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </button>

        {/* Supporting Tagline */}
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#4B4F58] sm:text-sm">
          Less searching. Better movie nights.
        </p>
      </div>

      {/* Trust Indicators */}
      <ul
        aria-label="Key benefits"
        className="mt-5 flex flex-wrap items-center justify-center gap-2 sm:mt-6 sm:gap-2.5"
      >
        {TRUST_INDICATORS.map(({ label, icon: Icon }, index) => {
          const pillBg =
            index === 0
              ? "bg-white"
              : index === 1
                ? "bg-[#D0FF00]"
                : "bg-[#FF5C8D] text-white";
          return (
            <li
              key={label}
              className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#111111] px-3 py-1 text-xs font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111] sm:px-3.5 sm:text-sm ${pillBg}`}
            >
              <Icon
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <span>{label}</span>
            </li>
          );
        })}
      </ul>

      {/* Subtle Secondary Watchlist Info */}
      <p className="mt-5 max-w-sm text-center text-xs font-medium leading-relaxed text-[#4B4F58] sm:mt-6 sm:inline-flex sm:max-w-none sm:items-center sm:justify-center sm:gap-1.5 sm:text-sm">
        <Bookmark
          className="mr-1.5 inline-block h-3.5 w-3.5 shrink-0 align-[-0.18em] text-[#4B4F58] sm:mr-0"
          strokeWidth={2}
          aria-hidden="true"
        />
        <span>
          Found something you love? Save it to your watchlist and enjoy it
          later.
        </span>
      </p>
    </section>
  );
}
