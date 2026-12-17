import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/recent-movie-recommendations";

export const revalidate = 43200; // Re-refresh live latest releases every 12 hours

export const metadata: Metadata = {
  title: "Recent Movie Recommendations | FilmRecommender",
  description:
    "Explore the latest standout movie releases alongside hand-picked modern 2020s dramas, sci-fi, and crowd-pleasers worth watching tonight.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Recent Movie Recommendations | FilmRecommender",
    description:
      "Fresh new releases auto-updated from live data alongside acclaimed modern 2020s dramas.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Recent Movie Recommendations | FilmRecommender",
    description:
      "Fresh new releases auto-updated from live data alongside acclaimed modern 2020s dramas.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function RecentMovieRecommendationsPage() {
  const sections = await getCuratedGuideSectionsForPage("recent");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Fresh & Modern"
      h1="Recent Movie Recommendations"
      intro="Want something new rather than an older classic? The top section auto-updates with standout releases from the past 12 months, paired with hand-picked modern 2020s dramas below."
      sections={sections}
      ctaHeading="Filter by release era in the recommender"
      ctaDescription="Open FilmRecommender, expand Optional Filters, and choose Recent alongside your mood to get three personalised picks."
    />
  );
}
