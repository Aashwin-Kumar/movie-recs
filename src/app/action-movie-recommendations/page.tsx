import type { Metadata } from "next";
import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import { LandingPageShell } from "@/components/LandingPageShell";
import { buildCanonicalUrl } from "@/lib/site";
import { dedupeMoviesAcrossSections, fetchCuratedGuideList } from "@/lib/tmdb";

const PAGE_PATH = "/action-movie-recommendations";

export const metadata: Metadata = {
  title: "Action Movie Recommendations | Movie Recs",
  description:
    "Looking for high-energy action movie recommendations? Browse adrenaline-packed thrillers, stylish heist action, martial arts standouts, and sci-fi spectacles.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    title: "Action Movie Recommendations | Movie Recs",
    description:
      "Fast-paced action film recommendations from modern spectacles to relentless martial arts thrillers.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
  },
};

export default async function ActionMovieRecommendationsPage() {
  const fallbackAction = FALLBACK_MOVIES.filter((m) => m.genreIds.includes(28));

  const [rawHighOctane, rawGrittyAction] = await Promise.all([
    fetchCuratedGuideList(
      {
        with_genres: "28",
        without_genres: "16",
        sort_by: "popularity.desc",
        "vote_count.gte": "1500",
        "vote_average.gte": "7.2",
      },
      15,
      fallbackAction.slice(0, 6)
    ),
    fetchCuratedGuideList(
      {
        with_genres: "28,53",
        without_genres: "16",
        sort_by: "vote_average.desc",
        "vote_count.gte": "200",
        "vote_count.lte": "2500",
        "vote_average.gte": "7.2",
      },
      15,
      fallbackAction.slice(6, 12).length > 0
        ? fallbackAction.slice(6, 12)
        : fallbackAction.slice(0, 6)
    ),
  ]);

  const [highOctane, grittyAction] = dedupeMoviesAcrossSections([
    { movies: rawHighOctane, limit: 6 },
    { movies: rawGrittyAction, limit: 6 },
  ]);

  const sections = [
    {
      id: "essential-modern-action",
      heading: "High-Octane Action Standouts",
      description:
        "Kinetic chases, inventive set pieces, and big-screen momentum that never let the energy dip.",
      picks: highOctane.map((movie) => ({
        movie,
        whyWatch: `Pairs relentless ${movie.genres
          .slice(0, 2)
          .join(" / ")
          .toLowerCase()} momentum with crisp visual craft.`,
      })),
    },
    {
      id: "under-the-radar-action",
      heading: "Gritty & Under-the-Radar Action Thrillers",
      description:
        "Lean, hard-hitting action cinema prized by genre fans for choreography, tension, and pace.",
      picks: grittyAction.map((movie) => ({
        movie,
        whyWatch:
          "A fiercely paced action-thriller pick for viewers who want pure kinetic intensity.",
      })),
    },
  ];

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Genre Spotlight"
      h1="Action Movie Recommendations"
      intro="When you want pace, precision, and memorable set pieces without filler, these action movie recommendations deliver. From stylish getaway thrillers to relentless martial arts and sci-fi spectacles, every pick earns its runtime."
      sections={sections}
      ctaHeading="Dial in your exact action vibe"
      ctaDescription="Pick Action or Adventurous in Movie Recs and choose Popular or Hidden Gems for 3 tailored suggestions."
    />
  );
}
