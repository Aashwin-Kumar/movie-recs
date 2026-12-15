import React from "react";

interface BrandLogoMarkProps {
  /** Use true when placed over a dark cinematic hero backdrop */
  onDark?: boolean;
  /** Size preset: header (40px -> 48px) or standalone (56px -> 64px) */
  size?: "header" | "standalone";
  className?: string;
}

/**
 * Primary cat mascot logo mark rendered from the original `/logo.svg` asset.
 * Preserves exact 1:1 squircle proportions without stretching or cropping.
 */
export function BrandLogoMark({
  onDark = false,
  size = "header",
  className = "",
}: BrandLogoMarkProps) {
  const sizeClasses =
    size === "standalone"
      ? "h-14 w-14 sm:h-16 sm:w-16"
      : "h-9 w-9 sm:h-11 sm:w-11 md:h-12 md:w-12";

  const surfaceClasses = onDark
    ? "ring-2 ring-white/30 shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
    : "brand-logo-mark ring-1 ring-[#111111]/12 shadow-[2px_2px_0px_rgba(17,17,17,0.2)]";

  return (
    <span
      className={`relative inline-flex shrink-0 aspect-square items-center justify-center overflow-hidden rounded-[21%] transition-transform duration-150 group-hover:-translate-y-0.5 ${sizeClasses} ${surfaceClasses} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.svg"
        alt="Luma, the FilmRecommender cat mascot logo"
        width={48}
        height={48}
        decoding="async"
        fetchPriority="high"
        draggable={false}
        className="h-full w-full object-contain select-none"
      />
    </span>
  );
}

interface BrandLogoLockupProps {
  subtitle?: string;
  onDark?: boolean;
}

/**
 * Full responsive header logo lockup: cat mascot SVG + crisp two-tone wordmark + desktop tagline.
 * Keeps mobile headers uncluttered while giving the mascot strong presence across breakpoints.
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
