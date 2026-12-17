import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/action-movie-recommendations";

export const metadata: Metadata = {
  title: "Action Movie Recommendations | FilmRecommender",
  description:
    "Looking for high-energy action movie recommendations? Browse adrenaline-packed thrillers, stylish heist action, martial arts standouts, and sci-fi spectacles.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Action Movie Recommendations | FilmRecommender",
    description:
      "Fast-paced action film recommendations from modern spectacles to relentless martial arts thrillers.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Action Movie Recommendations | FilmRecommender",
    description:
      "Fast-paced action film recommendations from modern spectacles to relentless martial arts thrillers.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function ActionMovieRecommendationsPage() {
  const sections = await getCuratedGuideSectionsForPage("action");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Genre Spotlight"
      h1="Action Movie Recommendations"
      intro="When you want pace, precision, and memorable set pieces without filler, these action movie recommendations deliver. From stylish getaway thrillers to relentless martial arts and sci-fi spectacles, every pick earns its runtime."
      sections={sections}
      ctaHeading="Dial in your exact action vibe"
      ctaDescription="Pick Action or Adventurous in FilmRecommender and choose Popular or Hidden Gems for 3 tailored suggestions."
    />
  );
}
