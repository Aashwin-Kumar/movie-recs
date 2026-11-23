"use client";

import { useState } from "react";

interface CountryHeroBackdropProps {
  src: string;
  focalDesktop: string;
  focalMobile: string;
  accentColor: string;
}

/**
 * Full-bleed responsive country cinema hero backdrop with independent desktop/mobile
 * focal positioning, professionally layered legibility gradients (keeping the main visual
 * vibrant and clearly visible), and graceful fallback if the image fails to load.
 */
export function CountryHeroBackdrop({
  src,
  focalDesktop,
  focalMobile,
  accentColor,
}: CountryHeroBackdropProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {!failed ? (
        <img
          src={src}
          alt=""
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onError={() => setFailed(true)}
          style={
            {
              "--focal-mobile": focalMobile,
              "--focal-desktop": focalDesktop,
            } as React.CSSProperties
          }
          className="country-hero-img h-full w-full object-cover"
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background: `radial-gradient(80% 90% at 75% 25%, ${accentColor}38 0%, #0B0C10 72%)`,
          }}
        />
      )}

      {/* Top subtle scrim for crisp navbar legibility without hiding the upper subject */}
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#090A0F]/80 to-transparent" />

      {/* Bottom & left layered cinema gradient: strong readability under text, clear subject on right/center */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#090A0F] via-[#090A0F]/45 to-transparent sm:via-[#090A0F]/30" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-[#090A0F]/85 via-[#090A0F]/35 to-transparent md:block" />
    </div>
  );
}
