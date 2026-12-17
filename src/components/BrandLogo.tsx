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
        : "h-8 w-auto min-[390px]:h-9 sm:h-11 md:h-12";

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
    <span className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2.5">
      <BrandLogoMark onDark={onDark} size="header" />
      <span
        className={`truncate whitespace-nowrap font-sans text-[13px] font-black leading-none tracking-tight select-none min-[390px]:text-[15px] sm:hidden ${textColor}`}
      >
        FilmRecommender
      </span>
      <span
        className={`hidden min-w-0 flex-col items-start justify-center select-none sm:flex ${textColor}`}
      >
        <span className="inline-flex items-baseline gap-1 font-display text-[22px] uppercase leading-[0.88] tracking-tight md:text-[24px]">
          <span>FILM</span>
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 rounded-[2px] border border-[#111111] bg-[#D0FF00]"
          />
        </span>
        <span className="mt-[3px] block font-sans text-[12px] font-extrabold lowercase leading-none tracking-[0.025em] md:text-[13px]">
          recommender
        </span>
      </span>
    </span>
  );
}
