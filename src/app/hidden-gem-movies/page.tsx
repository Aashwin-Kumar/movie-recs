import type { Metadata } from "next";
import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import { LandingPageShell } from "@/components/LandingPageShell";
import { buildCanonicalUrl } from "@/lib/site";
import { dedupeMoviesAcrossSections, fetchCuratedGuideList } from "@/lib/tmdb";

const PAGE_PATH = "/hidden-gem-movies";

export const metadata: Metadata = {
  title: "Hidden Gem Movies Worth Discovering | Movie Recs",
  description:
    "Looking for underrated movie suggestions beyond the usual top-10 lists? Discover critically loved hidden gem movies across sci-fi, comedy, suspense, and world cinema.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    title: "Hidden Gem Movies Worth Discovering | Movie Recs",
    description:
      "Under-the-radar standouts and sleeper hits worth your movie night.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
  },
};

export default async function HiddenGemMoviesPage() {
  const fallbackGems = FALLBACK_MOVIES.filter(
    (m) => m.discoveryTier === "hidden-gems"
  );
  const fallbackTense = fallbackGems
    .filter((m) =>
      m.moods?.some(
        (mood) =>
          mood === "mind-bending" || mood === "suspenseful" || mood === "action"
      )
    )
    .slice(0, 6);
  const fallbackWarm = fallbackGems
    .filter((m) => !fallbackTense.some((p) => p.id === m.id))
    .slice(0, 6);

  const [rawTenseGems, rawWarmGems] = await Promise.all([
    fetchCuratedGuideList(
      {
        with_genres: "53|9648|878",
        without_genres: "16",
        sort_by: "vote_average.desc",
        "vote_count.gte": "150",
        "vote_count.lte": "1800",
        "vote_average.gte": "7.4",
      },
      15,
      fallbackTense
    ),
    fetchCuratedGuideList(
      {
        with_genres: "35|18",
        without_genres: "16,27,53",
        sort_by: "vote_average.desc",
        "vote_count.gte": "150",
        "vote_count.lte": "1800",
        "vote_average.gte": "7.5",
      },
      15,
      fallbackWarm
    ),
  ]);

  const [tenseGems, warmGems] = dedupeMoviesAcrossSections([
    { movies: rawTenseGems, limit: 6 },
    { movies: rawWarmGems, limit: 6 },
  ]);

  const sections = [
    {
      id: "clever-and-tense-gems",
      heading: "Mind-Bending & Suspenseful Hidden Gems",
      description:
        "Tightly crafted sci-fi puzzles, international thrillers, and gripping mysteries that punch far above their mainstream profile.",
      picks: tenseGems.map((movie) => ({
        movie,
        whyWatch: `An under-the-radar ${movie.genres[0]?.toLowerCase() ?? "cinema"} standout with sharp craft and memorable payoff.`,
      })),
    },
    {
      id: "heartfelt-and-offbeat-gems",
      heading: "Offbeat Comedies & Acclaimed Indie Dramas",
      description:
        "Original voices, heartfelt sleeper favourites, and character-driven stories beyond typical streaming homepages.",
      picks: warmGems.map((movie) => ({
        movie,
        whyWatch: `A distinctive sleeper pick blending ${movie.genres
          .slice(0, 2)
          .join(" and ")
          .toLowerCase()} with real personality.`,
      })),
    },
  ];

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Under the Radar"
      h1="Hidden Gem Movies Worth Discovering"
      intro="Streaming homepages tend to recycle the same twenty blockbusters. These hidden gem movie recommendations spotlight lesser-known standouts, from tight sci-fi mysteries to unforgettable indie and world cinema, without sacrificing quality."
      sections={sections}
      ctaHeading="Switch the recommender to Hidden Gems mode"
      ctaDescription="Use Movie Recs in Hidden Gems mode to prioritise lesser-known films tailored to your mood, language, and runtime."
    />
  );
}
