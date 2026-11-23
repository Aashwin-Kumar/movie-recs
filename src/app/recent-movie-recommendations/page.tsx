import type { Metadata } from "next";
import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import { LandingPageShell } from "@/components/LandingPageShell";
import { buildCanonicalUrl } from "@/lib/site";
import { dedupeMoviesAcrossSections, fetchCuratedGuideList } from "@/lib/tmdb";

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
  const fallbackRecent = FALLBACK_MOVIES.filter((m) => m.releaseYear >= 2020).sort(
    (a, b) => b.releaseYear - a.releaseYear
  );
  const fallbackFun = fallbackRecent.slice(0, 6);
  const fallbackDramas = fallbackRecent.slice(6, 12);

  const [rawModernEntertainment, rawModernDramas] = await Promise.all([
    fetchCuratedGuideList(
      {
        "primary_release_date.gte": "2022-01-01",
        with_genres: "28|12|878|35",
        without_genres: "16",
        sort_by: "popularity.desc",
        "vote_count.gte": "500",
        "vote_average.gte": "7.0",
      },
      15,
      fallbackFun
    ),
    fetchCuratedGuideList(
      {
        "primary_release_date.gte": "2021-01-01",
        with_genres: "18",
        without_genres: "16,28",
        sort_by: "vote_average.desc",
        "vote_count.gte": "400",
        "vote_average.gte": "7.3",
      },
      15,
      fallbackDramas.length > 0 ? fallbackDramas : fallbackFun
    ),
  ]);

  const [modernEntertainment, modernDramas] = dedupeMoviesAcrossSections([
    { movies: rawModernEntertainment, limit: 6 },
    { movies: rawModernDramas, limit: 6 },
  ]);

  const sections = [
    {
      id: "standout-2020s-entertainment",
      heading: "Modern Crowd-Pleasers, Sci-Fi & Adventures",
      description:
        "Fresh 2020s releases bringing big energy, sharp humour, and unforgettable world-building to your screen.",
      picks: modernEntertainment.map((movie) => ({
        movie,
        whyWatch: `A standout ${movie.releaseYear} release combining ${movie.genres
          .slice(0, 2)
          .join(" and ")
          .toLowerCase()} with modern pacing.`,
      })),
    },
    {
      id: "acclaimed-2020s-dramas",
      heading: "Acclaimed Modern Dramas",
      description:
        "Thoughtful, deeply human contemporary films that stay with you long after the credits roll.",
      picks: modernDramas.map((movie) => ({
        movie,
        whyWatch: `One of the most resonant ${movie.releaseYear} films for an attentive, emotionally rich watch.`,
      })),
    },
  ];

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
