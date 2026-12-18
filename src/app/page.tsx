import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Calendar, Flame, Gem, Globe2, Sparkles } from "lucide-react";
import { DiscoveryApp } from "@/components/DiscoveryApp";
import {
  CURATED_GUIDE_LINKS,
  DEFAULT_OG_IMAGE,
  buildCanonicalUrl,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "Film Recommender — Pick Your Movie in 15 Seconds (Free AI)",
  description:
    "Stop scrolling Netflix & Prime for 40 minutes. Tell our AI your mood for 3 verified movie picks with trailers, streaming & finish times. Free, no signup.",
  alternates: {
    canonical: buildCanonicalUrl("/"),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Film Recommender — Pick Your Movie in 15 Seconds (Free AI)",
    description:
      "Stop scrolling Netflix & Prime for 40 minutes. Tell our AI your mood for 3 verified movie picks with trailers, streaming & finish times. Free, no signup.",
    url: buildCanonicalUrl("/"),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Film Recommender — Pick Your Movie in 15 Seconds (Free AI)",
    description:
      "Stop scrolling Netflix & Prime for 40 minutes. Tell our AI your mood for 3 verified movie picks with trailers, streaming & finish times. Free, no signup.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

const GUIDE_CARD_STYLES: Record<
  string,
  {
    color: string;
    badge: string;
    icon: typeof Sparkles;
    tags: string[];
  }
> = {
  "/mood-movie-recommendations": {
    color: "nb-swatch-lime",
    badge: "5 Mood Lists",
    icon: Sparkles,
    tags: ["Funny", "Feel-good", "Mind-bending", "Suspenseful"],
  },
  "/hidden-gem-movies": {
    color: "nb-swatch-teal",
    badge: "Under the Radar",
    icon: Gem,
    tags: ["Indie Standouts", "World Cinema", "Sleeper Hits"],
  },
  "/recent-movie-recommendations": {
    color: "nb-swatch-gold",
    badge: "2020s Picks",
    icon: Calendar,
    tags: ["Modern Hits", "Sci-Fi", "Acclaimed Dramas"],
  },
  "/action-movie-recommendations": {
    color: "nb-swatch-pink",
    badge: "High-Octane",
    icon: Flame,
    tags: ["Thrillers", "Heists", "Martial Arts"],
  },
};

const HOMEPAGE_FAQS = [
  {
    question: "How does Film Recommender pick movies recommended for me?",
    answer:
      "Film Recommender combines your 3-step preferences (mood, viewing occasion, and discovery style) or natural-language AI vibe prompt with verified film metadata, release-year bounds, audience ratings, and streaming availability to deliver good movie recommendations without endless scrolling.",
  },
  {
    question: "Can I find Netflix movie recommendations and Prime Video movie recommendations?",
    answer:
      "Yes. Every recommendation card checks live regional streaming availability, showing where to stream on Netflix, Prime Video, Disney+, and other platforms, alongside recent movie recommendations and timeless decade classics filtered by mood.",
  },
  {
    question: "Do I need an account or subscription to get movie suggestions?",
    answer:
      "No. This free movies recommender requires zero signup. Your watchlist, watched history, and skipped films stay stored locally in your browser so repeat movie suggestions stay fresh and personalized.",
  },
] as const;

export default function HomePage() {
  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Film Recommender",
    alternateName: "FilmRecommender",
    url: buildCanonicalUrl("/"),
    applicationCategory: "EntertainmentApplication",
    operatingSystem: "Web",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    description:
      "Get personalised movie suggestions in seconds based on your mood, viewing occasion, release decade, and AI vibe matching.",
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: HOMEPAGE_FAQS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  const seoGuideSection = (
    <section
      aria-labelledby="guide-heading"
      className="mt-8 pt-2 sm:mt-14 sm:pt-4"
    >
      <div className="max-w-2xl">
        <span className="inline-block rounded-full border-2 border-[#111111] bg-[#00BCC8] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#111111]">
          How It Works
        </span>
        <h2
          id="guide-heading"
          className="mt-3 text-balance font-display text-xl uppercase leading-[1.2] text-[#111111] sm:text-3xl sm:leading-tight"
        >
          What Movie Should I Watch Tonight?
        </h2>
        <p className="mt-3 text-sm font-medium leading-6 text-[#33363F] sm:text-base sm:leading-relaxed">
          Skip endless streaming rows. Whether you want Netflix movie
          recommendations, Prime Video movie recommendations, or recent movie
          recommendations, our movies recommender delivers good movie
          recommendations and personalized movie suggestions in seconds.
        </p>
      </div>

      <div className="mt-6 grid gap-3.5 sm:mt-7 sm:grid-cols-3 sm:gap-4">
        <div className="nb-card rounded-2xl p-5">
          <span className="inline-block rounded-lg border-2 border-[#111111] bg-[#00BCC8] px-2.5 py-0.5 text-xs font-extrabold text-[#111111]">
            01
          </span>
          <h3 className="mt-3 font-display text-base uppercase leading-snug text-[#111111]">
            Mood-first film recommendations
          </h3>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#4B4F58]">
            Choose from twelve viewing moods and optionally refine by language,
            runtime, or release era without filling out a long quiz.
          </p>
        </div>

        <div className="nb-card rounded-2xl p-5">
          <span className="inline-block rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-0.5 text-xs font-extrabold text-[#111111]">
            02
          </span>
          <h3 className="mt-3 font-display text-base uppercase leading-snug text-[#111111]">
            Three focused picks, not a wall of posters
          </h3>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#4B4F58]">
            Every film recommendation set highlights one top pick and two strong
            alternatives with clear match explanations and trailers.
          </p>
        </div>

        <div className="nb-card rounded-2xl p-5">
          <span className="inline-block rounded-lg border-2 border-[#111111] bg-[#FFD400] px-2.5 py-0.5 text-xs font-extrabold text-[#111111]">
            03
          </span>
          <h3 className="mt-3 font-display text-base uppercase leading-snug text-[#111111]">
            Learns your exclusions locally
          </h3>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#4B4F58]">
            Mark movies as already watched or not interested, save a quick
            watchlist, or tap More Like This, all saved in your browser with no
            sign-up required.
          </p>
        </div>
      </div>

      <div className="mt-12">
        <h2 className="font-display text-xl uppercase text-[#111111] sm:text-2xl">
          Browse Curated Movie Guides
        </h2>
        <p className="mt-1 text-sm font-medium text-[#4B4F58]">
          Explore hand-picked lists if you want us to recommend a movie by vibe,
          era, or genre right away.
        </p>

        <div className="mt-5 grid items-stretch gap-5 sm:grid-cols-2">
          {CURATED_GUIDE_LINKS.map((guide) => {
            const style =
              GUIDE_CARD_STYLES[guide.href] ??
              GUIDE_CARD_STYLES["/mood-movie-recommendations"];
            const Icon = style.icon;
            return (
              <div key={guide.href} className="relative flex h-full flex-col pt-3">
                <div
                  aria-hidden="true"
                  className={`absolute left-4 top-0 h-4 w-24 rounded-t-lg border-[2.5px] border-b-0 border-[#111111] ${style.color}`}
                />
                <Link
                  href={guide.href}
                  className="nb-card nb-interactive group flex flex-1 flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#111111] text-[#111111] ${style.color}`}
                      >
                        <Icon className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
                      </span>
                      <span className="rounded-full border-2 border-[#111111] bg-[#FAFBF7] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#111111]">
                        {style.badge}
                      </span>
                    </div>

                    <h3 className="mt-4 font-display text-xl uppercase leading-snug text-[#111111]">
                      {guide.title}
                    </h3>

                    <p className="mt-2 text-xs font-medium leading-relaxed text-[#4B4F58] sm:text-sm">
                      {guide.description}
                    </p>

                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {style.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-[#111111] bg-[#FAFBF7] px-2 py-0.5 text-[11px] font-bold text-[#111111]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t-2 border-dashed border-[#111111]/15 pt-3.5">
                    <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#D0FF00] px-3.5 py-1.5 text-xs font-extrabold text-[#111111] transition group-hover:bg-[#111111] group-hover:text-[#D0FF00]">
                      Explore Picks
                      <ArrowRight
                        className="h-3.5 w-3.5 transition group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>

        {/* Cinema Around the World Feature Entry */}
        <div className="mt-6">
          <Link
            href="/world-cinema"
            className="nb-card nb-interactive group flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3.5 sm:items-center">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#111111] bg-[#00BCC8] text-[#111111]">
                <Globe2 className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-lg uppercase leading-snug text-[#111111] sm:text-xl">
                  Cinema Around the World
                </h3>
                <p className="mt-1 text-xs font-medium leading-relaxed text-[#4B4F58] sm:text-sm">
                  Explore standout films from Japan, South Korea, India, France,
                  Italy, Spain, and more, featuring newly released titles and
                  popular national cinema.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border-2 border-[#111111] bg-[#D0FF00] px-4 py-2 text-xs font-extrabold text-[#111111] transition group-hover:bg-[#111111] group-hover:text-[#D0FF00] sm:self-center">
              Explore World Cinema
              <ArrowRight
                className="h-3.5 w-3.5 transition group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </Link>
        </div>

        {/* AI-Citable FAQ & Editorial Transparency */}
        <section aria-labelledby="faq-heading" className="mt-12">
          <h2
            id="faq-heading"
            className="font-display text-xl uppercase text-[#111111] sm:text-2xl"
          >
            Film Recommender FAQ
          </h2>
          <p className="mt-1 text-sm font-medium text-[#4B4F58]">
            How we curate good movie recommendations and streaming suggestions
            using verified film metadata, ratings, and mood analysis.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {HOMEPAGE_FAQS.map((item) => (
              <div key={item.question} className="nb-card rounded-2xl p-5">
                <h3 className="font-display text-base uppercase leading-snug text-[#111111]">
                  {item.question}
                </h3>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#4B4F58]">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </section>
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <DiscoveryApp
        belowContent={seoGuideSection}
      />
    </>
  );
}
