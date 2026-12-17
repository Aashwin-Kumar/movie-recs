import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/mood-movie-recommendations";

export const metadata: Metadata = {
  title: "Mood-Based Movie Recommendations | FilmRecommender",
  description:
    "Find movies to watch by mood: funny, feel-good, mind-bending, emotional, suspenseful, action, relaxing, or adventurous. Get tailored film recommendations fast.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Mood-Based Movie Recommendations | FilmRecommender",
    description:
      "Pick how you want to feel tonight and get curated movie suggestions for every mood.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mood-Based Movie Recommendations | FilmRecommender",
    description:
      "Pick how you want to feel tonight and get curated movie suggestions for every mood.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function MoodMovieRecommendationsPage() {
  const sections = await getCuratedGuideSectionsForPage("mood");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Curated by Vibe"
      h1="Mood-Based Movie Recommendations"
      intro="Genre filters alone rarely capture what you actually feel like watching. Browse our mood-based film recommendations below, or use the interactive movie recommender to combine your mood with who you're watching with, runtime, and discovery style."
      sections={sections}
      ctaHeading="Want 3 movies recommended for your exact mood?"
      ctaDescription="Choose from 12 moods, tell us who's watching, and let FilmRecommender suggest three tailored picks in under 10 seconds."
    />
  );
}
