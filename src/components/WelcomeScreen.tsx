"use client";

import {
  Bookmark,
  Fingerprint,
  Gift,
  MoveRight,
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
      <p className="inline-flex items-center rounded-full border-2 border-[#111111] bg-[#00BCC8] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] shadow-[3px_3px_0px_#111111] sm:px-4 sm:py-1.5 sm:text-xs sm:tracking-widest">
        YOUR PERSONAL MOVIE RECOMMENDER
      </p>

      {/* Main H1 */}
      <h1
        style={{ fontSize: "clamp(1.9rem, 8.2vw, 4.5rem)" }}
        className="mt-5 text-balance font-display uppercase leading-[1.08] tracking-tight text-[#111111] sm:mt-6"
      >
        STOP SCROLLING.{" "}
        <span className="mt-1 inline-block rounded-2xl border-[2.5px] border-[#111111] bg-[#D0FF00] px-3 py-0.5 text-[#111111] shadow-[4px_4px_0px_#111111]">
          START WATCHING.
        </span>
      </h1>

      {/* Supporting Headline */}
      <h2 className="mt-5 text-balance font-display text-lg uppercase leading-snug tracking-tight text-[#111111] sm:mt-6 sm:text-2xl">
        Not sure what to watch tonight?
      </h2>

      {/* Description */}
      <p className="mt-3 max-w-xl text-sm font-medium leading-relaxed text-[#33363F] sm:max-w-2xl sm:text-lg">
        Get personalised movie suggestions based on your mood, favourite genres
        and movie preferences. Let FilmRecommender find your next favourite film in
        seconds.
      </p>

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

      {/* Primary CTA */}
      <div className="mt-8 flex w-full flex-col items-center gap-3.5 sm:mt-9">
        <button
          type="button"
          onClick={onStart}
          className="hero-cta nb-btn group inline-flex w-full max-w-xs cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[#D0FF00] px-7 py-4 font-display text-base uppercase text-[#111111] sm:w-auto sm:max-w-none sm:px-11 sm:py-5 sm:text-xl"
        >
          <span>FIND MY NEXT MOVIE</span>
          <MoveRight
            className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1.5 sm:h-6 sm:w-6"
            strokeWidth={2.5}
            aria-hidden="true"
          />
        </button>

        {/* Supporting Tagline */}
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#4B4F58] sm:text-sm">
          Less searching. Better movie nights.
        </p>
      </div>

      {/* Subtle Secondary Watchlist Info */}
      <p className="mt-5 inline-flex max-w-md items-center justify-center gap-2 text-xs font-medium leading-relaxed text-[#4B4F58] sm:mt-6 sm:max-w-none sm:text-sm">
        <Bookmark
          className="h-3.5 w-3.5 shrink-0 text-[#4B4F58]"
          strokeWidth={1.75}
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
