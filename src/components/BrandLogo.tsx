import React from "react";
import { Clapperboard } from "lucide-react";

interface BrandLogoMarkProps {
  /** Kept for API compatibility across dark/light headers */
  onDark?: boolean;
  /** Size preset: header (36px -> 44px) or standalone (56px -> 64px) */
  size?: "header" | "standalone";
  className?: string;
}

/**
 * Temporary logo mark using a crisp inline Clapperboard icon.
 * Preserves FilmRecommender's Neo-Brutalist styling until a new logo asset is added.
 */
export function BrandLogoMark({
  onDark = false,
  size = "header",
  className = "",
}: BrandLogoMarkProps) {
  const sizeClasses =
    size === "standalone"
      ? "h-14 w-14 rounded-2xl sm:h-16 sm:w-16"
      : "h-9 w-9 rounded-xl sm:h-11 sm:w-11";

  const iconClasses =
    size === "standalone"
      ? "h-7 w-7 stroke-[2.5] sm:h-8 sm:w-8"
      : "h-4 w-4 stroke-[2.5] sm:h-5 sm:w-5";

  return (
    <span
      aria-hidden="true"
      className={`nb-btn inline-flex shrink-0 items-center justify-center bg-[#D0FF00] text-[#111111] transition-transform duration-150 group-hover:-translate-y-0.5 ${
        onDark ? "ring-1 ring-white/20" : ""
      } ${sizeClasses} ${className}`}
    >
      <Clapperboard className={iconClasses} />
    </span>
  );
}

interface BrandLogoLockupProps {
  subtitle?: string;
  onDark?: boolean;
}

/**
 * Full responsive header logo lockup: temporary icon mark + FilmRecommender wordmark + desktop tagline.
 */
export function BrandLogoLockup({
  subtitle = "Stop scrolling. Start watching.",
  onDark = false,
}: BrandLogoLockupProps) {
  return (
    <>
      <BrandLogoMark onDark={onDark} size="header" />
      <span className="min-w-0">
        <span
          className={`block whitespace-nowrap font-display text-[13px] uppercase leading-none tracking-tight sm:text-lg md:text-[19px] ${
            onDark
              ? "text-white drop-shadow-[2px_2px_0px_#111111]"
              : "text-[#111111]"
          }`}
        >
          <span>Film</span>
          <span className={onDark ? "text-[#D0FF00]" : "text-[#D63B12]"}>
            Recommender
          </span>
        </span>
        {subtitle && (
          <span
            className={`mt-1 hidden text-[11px] font-bold leading-none sm:block ${
              onDark ? "text-white/80" : "text-[#4B4F58]"
            }`}
          >
            {subtitle}
          </span>
        )}
      </span>
    </>
  );
}
