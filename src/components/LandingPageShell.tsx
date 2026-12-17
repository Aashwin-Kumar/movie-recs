import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  ExternalLink,
  Sparkles,
  Star,
} from "lucide-react";
import type { MovieRecord } from "@/types/movie";
import { CURATED_GUIDE_LINKS, buildCanonicalUrl } from "@/lib/site";
import { LANGUAGE_LABEL_MAP } from "@/lib/taxonomy";
import { BrandLogoLockup, BrandLogoMark } from "./BrandLogo";
import { HeaderListsButton } from "./HeaderListsButton";
import { MoviePoster } from "./MoviePoster";
import { ThemeToggle } from "./ThemeToggle";
import { WatchlistButton } from "./WatchlistButton";

interface EditorialPick {
  movie: MovieRecord;
  whyWatch: string;
}

interface LandingPageFaq {
  question: string;
  answer: string;
}

interface LandingPageShellProps {
  currentPath: string;
  eyebrow: string;
  h1: string;
  intro: string;
  sections: Array<{
    id: string;
    heading: string;
    description: string;
    picks: EditorialPick[];
  }>;
  ctaHeading: string;
  ctaDescription: string;
  faqs?: LandingPageFaq[];
  quickVibePrompt?: string;
  quickVibeLabel?: string;
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function LandingPageShell({
  currentPath,
  eyebrow,
  h1,
  intro,
  sections,
  ctaHeading,
  ctaDescription,
  faqs = [],
  quickVibePrompt,
  quickVibeLabel,
}: LandingPageShellProps) {
  const allVisibleMovies = Array.from(
    new Map(
      sections
        .flatMap((s) => s.picks.map((p) => p.movie))
        .map((m) => [m.id, m])
    ).values()
  );

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: h1,
    url: buildCanonicalUrl(currentPath),
    numberOfItems: allVisibleMovies.length,
    itemListElement: allVisibleMovies.map((movie, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Movie",
        name: movie.title,
        datePublished: String(movie.releaseYear),
        genre: movie.genres,
        description: movie.overview,
        ...(movie.posterUrl ? { image: movie.posterUrl } : {}),
        ...(movie.rating !== null && movie.voteCount !== null && movie.voteCount > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: Number(movie.rating.toFixed(1)),
                bestRating: 10,
                worstRating: 0,
                ratingCount: movie.voteCount,
              },
            }
          : {}),
      },
    })),
  };

  const relatedGuides = CURATED_GUIDE_LINKS.filter(
    (g) => g.href !== currentPath
  ).slice(0, 6);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "FilmRecommender",
        item: buildCanonicalUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: h1,
        item: buildCanonicalUrl(currentPath),
      },
    ],
  };

  const faqSchema =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: faq.answer,
            },
          })),
        }
      : null;

  const ctaHref = quickVibePrompt
    ? `/?vibe=${encodeURIComponent(quickVibePrompt)}`
    : "/";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-14 pt-5 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}

      {/* Header */}
      <header className="flex items-center justify-between gap-2 sm:gap-3">
        <Link
          href="/"
          className="group inline-flex min-w-0 shrink-0 items-center gap-2.5 text-left sm:gap-3"
        >
          <BrandLogoLockup subtitle="Stop scrolling. Find your next movie." />
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <ThemeToggle />
          <HeaderListsButton />
          <Link
            href="/"
            className="nb-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D0FF00] px-3 py-2 text-xs font-extrabold text-[#111111] sm:px-4 sm:text-sm"
          >
            <Sparkles className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
            <span className="sm:hidden">Get Picks</span>
            <span className="hidden sm:inline">Get Personalised Picks</span>
          </Link>
        </div>
      </header>

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mt-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#111111] underline decoration-2 underline-offset-4 hover:text-[#008C96]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Movie Recommender
        </Link>
      </nav>

      {/* Hero Stage */}
      <main className="mt-4 flex-1 sm:mt-5">
        <div className="relative overflow-hidden rounded-2xl border-[3px] border-[#111111] bg-[#00BCC8] p-4 shadow-[6px_6px_0px_#111111] sm:rounded-[28px] sm:p-8">
          <svg
            viewBox="0 0 900 280"
            fill="none"
            aria-hidden="true"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <path
              d="M-30 245 C 120 80, 260 270, 420 130 C 570 0, 710 250, 930 60"
              stroke="#D0FF00"
              strokeWidth="52"
              strokeLinecap="round"
            />
          </svg>

          <div className="relative z-10 max-w-3xl">
            <span className="inline-block rounded-full border-2 border-[#111111] bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111] sm:text-xs">
              {eyebrow}
            </span>
            <h1 className="mt-3 font-display text-2xl uppercase leading-[1.08] text-[#111111] sm:text-5xl sm:leading-[1.04]">
              {h1}
            </h1>
            <p className="mt-3 rounded-2xl border-2 border-[#111111] bg-white/95 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[#111111] shadow-[3px_3px_0px_#111111] sm:mt-4 sm:px-4 sm:py-3 sm:text-[15px]">
              {intro}
            </p>
            {quickVibePrompt && (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <Link
                  href={ctaHref}
                  className="nb-btn inline-flex items-center gap-2 rounded-2xl bg-[#D0FF00] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wide text-[#111111] sm:text-sm"
                >
                  <Sparkles className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                  {quickVibeLabel ?? "Match This Vibe in 15 Seconds"}
                  <ArrowRight className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Jump links */}
        {sections.length > 1 && (
          <nav
            aria-label="Page sections"
            className="mt-5 flex flex-wrap gap-2"
          >
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="nb-btn rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#111111] hover:bg-[#D0FF00]"
              >
                {section.heading}
              </a>
            ))}
          </nav>
        )}

        {/* Curated Sections */}
        <div className="mt-10 space-y-12">
          {sections.map((section, sIdx) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-heading`}
            >
              <div className="mb-5 max-w-2xl">
                <h2
                  id={`${section.id}-heading`}
                  className="font-display text-2xl uppercase leading-tight text-[#111111] sm:text-3xl"
                >
                  {section.heading}
                </h2>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#4B4F58]">
                  {section.description}
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {section.picks.map(({ movie, whyWatch }, mIdx) => {
                  const runtime = formatRuntime(movie.runtime);
                  const lang =
                    LANGUAGE_LABEL_MAP[movie.language] ??
                    movie.language.toUpperCase();
                  const tabBg =
                    (sIdx + mIdx) % 2 === 0 ? "#D0FF00" : "#00BCC8";
                  return (
                    <div
                      key={`${section.id}-${movie.id}`}
                      className="relative flex flex-col pt-3"
                    >
                      <div
                        aria-hidden="true"
                        className="absolute left-4 top-0 h-4 w-20 rounded-t-lg border-[2.5px] border-b-0 border-[#111111]"
                        style={{ backgroundColor: tabBg }}
                      />
                      <article className="nb-card flex flex-1 flex-col justify-between rounded-2xl p-4 sm:p-5">
                        <div>
                          <div className="flex items-start gap-3.5">
                            <div className="shrink-0" style={{ width: "86px" }}>
                              <MoviePoster
                                title={movie.title}
                                releaseYear={movie.releaseYear}
                                genres={movie.genres}
                                posterUrl={movie.posterUrl}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold text-[#4B4F58]">
                                <span className="rounded-md border border-[#111111] bg-[#FAFBF7] px-2 py-0.5 text-[#111111]">
                                  {movie.releaseYear}
                                </span>
                                {movie.rating !== null && (
                                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-2 py-0.5 text-[11px] font-extrabold text-[#111111]">
                                    <Star
                                      className="h-3 w-3 fill-[#111111]"
                                      aria-hidden="true"
                                    />
                                    {movie.rating.toFixed(1)}
                                  </span>
                                )}
                              </div>

                              <h3 className="mt-2 font-display text-lg uppercase leading-snug text-[#111111]">
                                {movie.title}
                              </h3>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#4B4F58]">
                                {runtime && (
                                  <span className="inline-flex items-center gap-0.5 text-[#111111]">
                                    <Clock
                                      className="h-3 w-3 text-[#008C96]"
                                      aria-hidden="true"
                                    />
                                    {runtime}
                                  </span>
                                )}
                                <span>{lang}</span>
                              </div>

                              <div className="mt-2 flex flex-wrap gap-1">
                                {movie.genres.slice(0, 2).map((genre) => (
                                  <span
                                    key={genre}
                                    className="rounded-md border border-[#111111] bg-[#FAFBF7] px-2 py-0.5 text-[10px] font-bold text-[#111111]"
                                  >
                                    {genre}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[#33363F] sm:text-sm">
                            {movie.overview}
                          </p>
                        </div>

                        <div className="mt-4 space-y-3 border-t-2 border-dashed border-[#111111]/15 pt-3.5">
                          <p className="text-xs font-medium leading-relaxed text-[#111111]">
                            <span className="font-extrabold text-[#008C96]">
                              WHY WATCH:{" "}
                            </span>
                            {whyWatch}
                          </p>

                          <div className="flex flex-wrap items-center gap-2">
                            {movie.trailerUrl && (
                              <a
                                href={movie.trailerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-3 py-1.5 text-xs font-extrabold text-[#111111] transition hover:bg-[#c2ef00]"
                              >
                                Watch Trailer
                                <ExternalLink
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              </a>
                            )}
                            <WatchlistButton movie={movie} />
                          </div>
                        </div>
                      </article>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Quick Answers / FAQ */}
        {faqs.length > 0 && (
          <section aria-labelledby="faq-heading" className="mt-12">
            <h2
              id="faq-heading"
              className="font-display text-xl uppercase text-[#111111] sm:text-2xl"
            >
              Quick Answers
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {faqs.map((faq) => (
                <div key={faq.question} className="nb-card rounded-2xl p-4">
                  <h3 className="text-sm font-extrabold leading-snug text-[#111111]">
                    {faq.question}
                  </h3>
                  <p className="mt-2 text-xs font-medium leading-relaxed text-[#4B4F58]">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Interactive Recommender CTA */}
        <section
          aria-labelledby="cta-heading"
          className="nb-card-lg mt-12 rounded-3xl bg-[#D0FF00]! p-6 sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <h2
                id="cta-heading"
                className="font-display text-2xl uppercase leading-tight text-[#111111]"
              >
                {ctaHeading}
              </h2>
              <p className="mt-2 text-sm font-medium leading-relaxed text-[#111111]">
                {ctaDescription}
              </p>
            </div>
            <Link
              href={ctaHref}
              className="nb-btn inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#111111] px-6 py-3.5 font-display text-sm uppercase text-[#D0FF00]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {quickVibeLabel ?? "Suggest Me a Movie"}
            </Link>
          </div>
        </section>

        {/* Internal Links to Related Guides */}
        <section
          aria-labelledby="related-guides-heading"
          className="mt-12"
        >
          <h2
            id="related-guides-heading"
            className="font-display text-xl uppercase text-[#111111]"
          >
            Explore more movie recommendations
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedGuides.map((guide, i) => (
              <div key={guide.href} className="relative pt-3">
                <div
                  aria-hidden="true"
                  className="absolute left-3.5 top-0 h-4 w-20 rounded-t-lg border-[2.5px] border-b-0 border-[#111111]"
                  style={{
                    backgroundColor: i % 2 === 0 ? "#00BCC8" : "#D0FF00",
                  }}
                />
                <Link
                  href={guide.href}
                  className="nb-card nb-interactive group flex h-full flex-col justify-between rounded-2xl p-4"
                >
                  <div>
                    <h3 className="font-display text-base uppercase leading-snug text-[#111111]">
                      {guide.title}
                    </h3>
                    <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#4B4F58]">
                      {guide.description}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#111111] underline decoration-2 underline-offset-2 group-hover:text-[#008C96]">
                    View picks
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-14 flex flex-col items-center justify-between gap-3 border-t-2 border-[#111111] pt-6 text-center text-xs font-bold text-[#4B4F58] sm:flex-row sm:text-left">
        <p className="inline-flex items-center gap-2 text-[#111111]">
          <BrandLogoMark size="footer" />
          <span>© 2026 FilmRecommender.com | Fast, personalised movie suggestions.</span>
        </p>
        <p>
          Film metadata powered by{" "}
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#111111] underline decoration-2 underline-offset-2 hover:text-[#008C96]"
          >
            TMDB
          </a>
          .
        </p>
      </footer>
    </div>
  );
}
