import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/movies-under-90-minutes";

export const revalidate = 43200;

export const metadata: Metadata = {
  title: "Great Movies Under 90 Minutes You Can Finish Tonight | FilmRecommender",
  description:
    "Short on time tonight? Discover tight thrillers, sharp comedies, and heartfelt standouts all verified at 90 minutes or under, with zero filler.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Great Movies Under 90 Minutes You Can Finish Tonight | FilmRecommender",
    description:
      "Verified 90-minute-and-under films for late-night viewing when you don't want a two-and-a-half-hour commitment.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Great Movies Under 90 Minutes You Can Finish Tonight",
    description:
      "Tight thrillers, breezy comedies, and gems you can finish before midnight.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function MoviesUnder90MinutesPage() {
  const sections = await getCuratedGuideSectionsForPage("under-90");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Late-Night Friendly · <= 90 Min"
      h1="Great Movies Under 90 Minutes"
      intro="When it is already past 10 PM, committing to a 150-minute epic feels exhausting. Every pick below delivers a complete, punchy watch in roughly 90 minutes or less so you can finish before midnight."
      sections={sections}
      quickVibePrompt="Tight movie under 90 minutes for tonight"
      quickVibeLabel="Find a 90-Min Match for My Mood"
      ctaHeading="Need a personalized 90-minute pick?"
      ctaDescription="Launch FilmRecommender with your strict runtime cap pre-filled and get a tailored 3-pick match with verified short runtimes and streaming links."
      faqs={[
        {
          question: "How does FilmRecommender verify movie runtimes?",
          answer:
            "When you request a short movie in our AI Vibe box or Optional Filters, our verification gate checks each movie's actual TMDB runtime before showing it on screen and discards longer films.",
        },
        {
          question: "Are movies under 90 minutes actually good?",
          answer:
            "Yes. Some of cinema's tightest thrillers, sharpest comedies, and Studio Ghibli classics run between 78 and 90 minutes because every scene earns its place.",
        },
        {
          question: "Can I filter by language or streaming era under 90 minutes?",
          answer:
            "Yes. Tap the match button above and add any vibe, language, or decade constraint — zero signup needed.",
        },
      ]}
    />
  );
}
