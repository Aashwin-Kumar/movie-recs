"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { WORLD_COUNTRIES } from "@/lib/world/countries";

export function WorldCinemaHub() {
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);

  return (
    <section aria-label="Choose a country to explore">
      <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {WORLD_COUNTRIES.map((country) => (
          <div
            key={country.code}
            className="relative flex h-full flex-col pt-3"
          >
            {/* Regular FilmRecommender folder tab */}
            <div
              aria-hidden="true"
              className="absolute left-4 top-0 h-4 w-24 rounded-t-lg border-[2.5px] border-b-0 border-[#111111]"
              style={{ backgroundColor: country.accentColor }}
            />

            <Link
              href={`/world-cinema/${country.slug}`}
              onClick={() => setOpeningSlug(country.slug)}
              aria-busy={openingSlug === country.slug}
              className={`nb-card nb-interactive group flex flex-1 flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5 ${
                openingSlug && openingSlug !== country.slug ? "opacity-65" : ""
              }`}
            >
              <div>
                {/* Iconic Widescreen Country Cinema Visual */}
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border-2 border-[#111111] bg-[#0B0C10]">
                  <img
                    src={country.cardBackdropUrl}
                    alt={`${country.demonym} cinema visual featuring ${country.heroFilmTitle}`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#090A0F]/80 via-[#090A0F]/15 to-transparent"
                  />
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#111111]">
                    <span aria-hidden="true">{country.flag}</span>
                    <span>{country.code}</span>
                  </span>
                  <span className="absolute bottom-2 right-2.5 text-[10px] font-bold tracking-wide text-white/75">
                    {country.heroFilmTitle}
                  </span>
                </div>

                <h2 className="mt-4 font-display text-xl uppercase leading-snug text-[#111111]">
                  {country.name}
                </h2>

                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#4B4F58] sm:text-sm">
                  {country.cardTagline}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t-2 border-dashed border-[#111111]/15 pt-3.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#4B4F58]">
                  {country.editorialEyebrow}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#D0FF00] px-3 py-1.5 text-xs font-extrabold text-[#111111] transition group-hover:bg-[#111111] group-hover:text-[#D0FF00]">
                  {openingSlug === country.slug ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Loading...
                    </>
                  ) : (
                    <>
                      Explore
                      <ArrowRight
                        className="h-3.5 w-3.5 transition group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </>
                  )}
                </span>
              </div>
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
