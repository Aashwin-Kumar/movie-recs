import React from "react";

interface BrandLogoMarkProps {
  /** Kept for dark-backdrop header compatibility */
  onDark?: boolean;
  /** Size preset: header (36px -> 48px tall), standalone (64px -> 80px tall), or footer (24px tall) */
  size?: "header" | "standalone" | "footer";
  className?: string;
}

/**
 * Primary Luma mascot mark rendered directly from the unmodified `/mascot_luma.svg` asset.
 * Preserves the exact 400:486 portrait aspect ratio with transparent background.
 */
export function BrandLogoMark({
  onDark = false,
  size = "header",
  className = "",
}: BrandLogoMarkProps) {
  const sizeClasses =
    size === "standalone"
      ? "h-16 w-auto sm:h-20"
      : size === "footer"
        ? "h-6 w-auto"
        : "h-7 w-auto min-[375px]:h-8 min-[400px]:h-9 sm:h-11 md:h-12";

  const shadowClasses = onDark
    ? "drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
    : "brand-luma-mark";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:-translate-y-0.5 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/mascot_luma.svg"
        alt="Luma, the FilmRecommender owl mascot"
        width={400}
        height={486}
        decoding="async"
        fetchPriority={size === "footer" ? "low" : "high"}
        draggable={false}
        className={`aspect-[400/486] object-contain select-none ${sizeClasses} ${shadowClasses}`}
      />
    </span>
  );
}

interface BrandLogoLockupProps {
  /** Kept for API compatibility */
  subtitle?: string;
  onDark?: boolean;
}

/**
 * Primary brand lockup: unmodified Luma mascot vertically centered beside the
 * stacked `FILM` (Bowlby One) + `recommender` (DM Sans) wordmark in `#111111`.
 */
export function BrandLogoLockup({ onDark = false }: BrandLogoLockupProps) {
  const textColor = onDark
    ? "text-white drop-shadow-[2px_2px_0px_#111111]"
    : "text-[#111111]";

  return (
    <span className="inline-flex min-w-0 items-center gap-1 min-[375px]:gap-1.5 sm:gap-2.5">
      <BrandLogoMark onDark={onDark} size="header" />
      <span
        className={`flex min-w-0 flex-col items-start justify-center select-none ${textColor}`}
      >
        <span className="inline-flex items-baseline gap-0.5 font-display text-[15px] uppercase leading-[0.88] tracking-tight min-[375px]:text-[17px] sm:gap-1 sm:text-[22px] md:text-[24px]">
          <span>FILM</span>
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 rounded-[2px] border border-[#111111] bg-[#D0FF00] sm:h-2 sm:w-2"
          />
        </span>
        <span className="mt-[2px] block font-sans text-[9.5px] font-extrabold lowercase leading-none tracking-[0.015em] min-[375px]:text-[10px] sm:mt-[3px] sm:text-[12px] sm:tracking-[0.025em] md:text-[13px]">
          recommender
        </span>
      </span>
    </span>
  );
}
