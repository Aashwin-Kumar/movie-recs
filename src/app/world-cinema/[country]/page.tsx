import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clapperboard, Sparkles } from "lucide-react";
import { HeaderListsButton } from "@/components/HeaderListsButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CountryHeroBackdrop } from "@/components/world/CountryHeroBackdrop";
import { WorldCinemaExplorer } from "@/components/world/WorldCinemaExplorer";
import { buildCanonicalUrl } from "@/lib/site";
import { WORLD_COUNTRIES, getCountryBySlug } from "@/lib/world/countries";
import { discoverWorldCinema } from "@/lib/world/service";

export const revalidate = 21600; // Revalidate country pages every 6 hours

export function generateStaticParams() {
  return WORLD_COUNTRIES.map((c) => ({ country: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string }>;
}): Promise<Metadata> {
  const { country: slug } = await params;
  const country = getCountryBySlug(slug);
  if (!country) {
    return {
      title: "Country Not Found | Cinema Around the World",
    };
  }

  const path = `/world-cinema/${country.slug}`;
  return {
    title: country.seoTitle,
    description: country.seoDescription,
    alternates: {
      canonical: buildCanonicalUrl(path),
    },
    openGraph: {
      title: country.seoTitle,
      description: country.seoDescription,
      url: buildCanonicalUrl(path),
      type: "website",
      images: [
        {
          url: country.heroBackdropUrl,
          width: 1280,
          height: 720,
          alt: `${country.demonym} Cinema`,
        },
      ],
    },
  };
}

export default async function CountryCinemaPage({
  params,
}: {
  params: Promise<{ country: string }>;
}) {
  const { country: slug } = await params;
  const country = getCountryBySlug(slug);
  if (!country) {
    notFound();
  }

  const pagePath = `/world-cinema/${country.slug}`;

  // Fetch 1) Just Released first, then 2) Popular in [Country] Cinema deduplicated against Just Released
  const justReleasedResult = await discoverWorldCinema({
    country: country.code,
    category: "just-released",
    decade: "any",
    page: 1,
    limit: 9,
  });

  const justReleasedIds = justReleasedResult.movies.map((m) => m.id);

  const popularResult = await discoverWorldCinema({
    country: country.code,
    category: "popular",
    decade: "any",
    page: 1,
    limit: 9,
    excludeIds: justReleasedIds,
  });

  const otherCountries = WORLD_COUNTRIES.filter((c) => c.code !== country.code);

  const allDisplayedMovies = [
    ...justReleasedResult.movies,
    ...popularResult.movies,
  ];

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: country.seoTitle,
    url: buildCanonicalUrl(pagePath),
    numberOfItems: allDisplayedMovies.length,
    itemListElement: allDisplayedMovies.map((movie, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Movie",
        name: movie.title,
        dateCreated: String(movie.releaseYear),
        genre: movie.genres,
        description: movie.overview,
      },
    })),
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      {/* Full-Bleed Immersive Country Cinematic Hero */}
      <section className="relative flex min-h-[430px] w-full flex-col justify-between overflow-hidden border-b-[3px] border-[#111111] bg-[#0B0C10] sm:min-h-[500px] lg:min-h-[540px]">
        <CountryHeroBackdrop
          src={country.heroBackdropUrl}
          focalDesktop={country.heroFocalDesktop}
          focalMobile={country.heroFocalMobile}
          accentColor={country.accentColor}
        />

        {/* Floating Header inside the Cinematic Hero */}
        <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 pt-5 sm:gap-3 sm:px-6 lg:px-8">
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
              <span className="block whitespace-nowrap font-display text-[15px] uppercase leading-none text-white drop-shadow-[2px_2px_0px_#111111] sm:text-lg">
                Movie Recs
              </span>
              <span className="mt-0.5 hidden text-[11px] font-bold text-white/75 sm:block">
                Cinema Around the World
              </span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ThemeToggle />
            <HeaderListsButton />
            <Link
              href="/"
              className="nb-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#00BCC8] px-3 py-2 text-xs font-extrabold text-[#111111] sm:px-4 sm:text-sm"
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

        {/* Hero Country Title & Intro */}
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-8 pt-10 sm:px-6 sm:pb-11 sm:pt-14 lg:px-8">
          <Link
            href="/world-cinema"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-white/80 transition hover:text-[#D0FF00]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Countries
          </Link>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#111111] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]"
              style={{ backgroundColor: country.accentColor }}
            >
              <span aria-hidden="true">{country.flag}</span>
              {country.editorialEyebrow}
            </span>
          </div>

          <h1 className="mt-3 max-w-3xl font-display text-3xl uppercase leading-[1.03] text-white drop-shadow-[3px_3px_0px_#111111] sm:text-5xl md:text-6xl">
            {country.demonym}{" "}
            <span className="text-[#D0FF00]">Cinema</span>
          </h1>

          <p className="mt-3 max-w-2xl text-sm font-medium leading-relaxed text-white/90 sm:text-base">
            {country.editorialIntro}
          </p>

          <div className="mt-5 flex justify-end">
            <span className="text-[11px] font-medium tracking-wide text-white/60">
              Still from {country.heroFilmTitle}
            </span>
          </div>
        </div>
      </section>

      {/* Two Focused, Verified Country Collections: 1) Just Released, 2) Popular in [Country] Cinema */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-14 px-4 pb-16 pt-10 sm:px-6 sm:pt-12 lg:px-8">
        <WorldCinemaExplorer
          id="just-released"
          heading="Just Released"
          description={`Recently released films originating from ${country.name}, sorted by most recent release date.`}
          countryCode={country.code}
          category="just-released"
          initialResult={justReleasedResult}
        />

        <div className="border-t-2 border-[#111111]/15 pt-12">
          <WorldCinemaExplorer
            id="popular-cinema"
            heading={`Popular in ${country.demonym} Cinema`}
            description={`Widely watched and enduringly popular films originating from ${country.name}.`}
            countryCode={country.code}
            category="popular"
            initialResult={popularResult}
            baseExcludeIds={justReleasedIds}
          />
        </div>

        {/* Explore Another Country */}
        <section
          aria-labelledby="more-countries-heading"
          className="border-t-2 border-[#111111]/15 pt-10"
        >
          <h2
            id="more-countries-heading"
            className="font-display text-lg uppercase text-[#111111] sm:text-xl"
          >
            Explore Another Country
          </h2>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {otherCountries.map((other) => (
              <Link
                key={other.code}
                href={`/world-cinema/${other.slug}`}
                className="nb-btn inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#111111] hover:bg-[#D0FF00]"
              >
                <span aria-hidden="true">{other.flag}</span>
                <span>{other.name}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-14 flex flex-col items-center justify-between gap-2 border-t-2 border-[#111111] pt-6 text-center text-xs font-bold text-[#4B4F58] sm:flex-row sm:text-left">
          <p className="text-[#111111]">
            Movie Recs: {country.demonym} Cinema Guide.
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
      </main>
    </div>
  );
}
