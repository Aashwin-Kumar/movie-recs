import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clapperboard, Sparkles } from "lucide-react";
import { HeaderListsButton } from "@/components/HeaderListsButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WorldCinemaHub } from "@/components/world/WorldCinemaHub";
import { buildCanonicalUrl } from "@/lib/site";
import { WORLD_COUNTRIES } from "@/lib/world/countries";

const PAGE_PATH = "/world-cinema";

export const metadata: Metadata = {
  title: "Cinema Around the World: Discover International Movies | Movie Recs",
  description:
    "Explore Cinema Around the World by selecting a country: Japan, South Korea, India, France, Italy, Spain, and more.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    title: "Cinema Around the World | Movie Recs",
    description:
      "Choose a country to explore its latest releases and most popular films originating from that nation.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
  },
};

export default function WorldCinemaHubPage() {
  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Cinema Around the World",
    url: buildCanonicalUrl(PAGE_PATH),
    description:
      "Interactive international movie discovery by country of origin.",
    hasPart: WORLD_COUNTRIES.map((c) => ({
      "@type": "WebPage",
      name: c.seoTitle,
      url: buildCanonicalUrl(`/world-cinema/${c.slug}`),
    })),
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-16 pt-5 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />

      {/* Header */}
      <header className="flex items-center justify-between gap-2 sm:gap-3">
        <Link
          href="/"
          className="group inline-flex shrink-0 items-center gap-2 text-left sm:gap-2.5"
        >
          <span className="nb-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D0FF00] text-[#111111] sm:h-11 sm:w-11">
            <Clapperboard
              className="h-4 w-4 stroke-[2.5] sm:h-5 sm:w-5"
              aria-hidden="true"
            />
          </span>
          <span>
            <span className="block whitespace-nowrap font-display text-[15px] uppercase leading-none text-[#111111] sm:text-lg">
              Movie Recs
            </span>
            <span className="mt-0.5 hidden text-[11px] font-bold text-[#4B4F58] sm:block">
              Cinema Around the World
            </span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <ThemeToggle />
          <HeaderListsButton />
          <Link
            href="/"
            className="nb-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D0FF00] px-3 py-2 text-xs font-extrabold text-[#111111] sm:px-4 sm:text-sm"
          >
            <Sparkles
              className="h-4 w-4 shrink-0 stroke-[2.5]"
              aria-hidden="true"
            />
            <span className="sm:hidden">Recommender</span>
            <span className="hidden sm:inline">Mood Recommender</span>
          </Link>
        </div>
      </header>

      {/* Editorial Title Block */}
      <main className="mt-8 flex-1 space-y-8 sm:mt-10">
        <div className="max-w-2xl">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#111111] underline decoration-2 underline-offset-4 hover:text-[#008C96]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Movie Recommender
          </Link>
          <h1 className="mt-4 font-display text-3xl uppercase leading-[1.06] text-[#111111] sm:text-5xl">
            Cinema Around the World
          </h1>
          <p className="mt-3 text-sm font-medium leading-relaxed text-[#4B4F58] sm:text-base">
            Select a country below to explore its newest releases and most
            popular films originating from that nation.
          </p>
        </div>

        <WorldCinemaHub />
      </main>

      {/* Footer */}
      <footer className="mt-16 flex flex-col items-center justify-between gap-2 border-t-2 border-[#111111] pt-6 text-center text-xs font-bold text-[#4B4F58] sm:flex-row sm:text-left">
        <p className="text-[#111111]">
          Movie Recs: Cinema Around the World.
        </p>
        <p>
          This product uses the{" "}
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#111111] underline decoration-2 underline-offset-2 hover:text-[#008C96]"
          >
            TMDB API
          </a>{" "}
          but is not endorsed or certified by TMDB.
        </p>
      </footer>
    </div>
  );
}
