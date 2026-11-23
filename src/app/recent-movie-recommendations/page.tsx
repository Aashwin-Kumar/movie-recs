import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/recent-movie-recommendations";

export const metadata: Metadata = {
  title: "Recent Movie Recommendations (2025-2026) | Movie Recs",
  description:
    "Explore standout new movie recommendations from 2025 and 2026, including acclaimed dramas, bold sci-fi, gripping thrillers, and crowd-pleasers worth watching tonight.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    title: "Recent Movie Recommendations (2025-2026) | Movie Recs",
    description:
      "Fresh film recommendations from 2025 and 2026 across sci-fi, adventure, thrillers, and acclaimed dramas.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
  },
};

export default async function RecentMovieRecommendationsPage() {
  const sections = await getCuratedGuideSectionsForPage("recent");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="2025-2026 Picks"
      h1="Recent Movie Recommendations"
      intro="Want something brand new rather than an older classic? Here are our standout recent movie recommendations from 2025 and 2026, spanning inventive sci-fi, big-screen adventures, gripping international thrillers, and acclaimed new dramas."
      sections={sections}
      ctaHeading="Filter by release era in the recommender"
      ctaDescription="Open Movie Recs, expand Optional Filters, and choose Recent alongside your mood to get three personalised picks."
    />
  );
}
