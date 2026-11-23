import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/recent-movie-recommendations";

export const metadata: Metadata = {
  title: "Recent Movie Recommendations (2020s) | Movie Recs",
  description:
    "Explore standout recent movie recommendations from the 2020s, including acclaimed dramas, sharp comedies, bold sci-fi, and modern crowd-pleasers worth watching tonight.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    title: "Recent Movie Recommendations (2020s) | Movie Recs",
    description:
      "Modern film recommendations from the 2020s across comedy, sci-fi, adventure, and acclaimed dramas.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
  },
};

export default async function RecentMovieRecommendationsPage() {
  const sections = await getCuratedGuideSectionsForPage("recent");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="2020s Picks"
      h1="Recent Movie Recommendations"
      intro="Want something fresh rather than a decades-old classic? Here are our favourite recent movie suggestions from the 2020s, spanning inventive sci-fi, sharp comedies, bold adventures, and acclaimed modern dramas."
      sections={sections}
      ctaHeading="Filter by release era in the recommender"
      ctaDescription="Open Movie Recs, expand Optional Filters, and choose Recent (2020–now) alongside your mood to get three personalised picks."
    />
  );
}
