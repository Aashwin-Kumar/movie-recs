import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/hidden-gem-movies";

export const metadata: Metadata = {
  title: "Hidden Gem Movies Worth Discovering | FilmRecommender",
  description:
    "Looking for underrated movie suggestions beyond the usual top-10 lists? Discover critically loved hidden gem movies across sci-fi, comedy, suspense, and world cinema.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Hidden Gem Movies Worth Discovering | FilmRecommender",
    description:
      "Under-the-radar standouts and sleeper hits worth your movie night.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Hidden Gem Movies Worth Discovering | FilmRecommender",
    description:
      "Under-the-radar standouts and sleeper hits worth your movie night.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function HiddenGemMoviesPage() {
  const sections = await getCuratedGuideSectionsForPage("hidden-gems");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Under the Radar"
      h1="Hidden Gem Movies Worth Discovering"
      intro="Streaming homepages tend to recycle the same twenty blockbusters. These hidden gem movie recommendations spotlight lesser-known standouts, from tight sci-fi mysteries to unforgettable indie and world cinema, without sacrificing quality."
      sections={sections}
      ctaHeading="Switch the recommender to Hidden Gems mode"
      ctaDescription="Use FilmRecommender in Hidden Gems mode to prioritise lesser-known films tailored to your mood, language, and runtime."
    />
  );
}
