import type { Metadata } from "next";
import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import { LandingPageShell } from "@/components/LandingPageShell";
import { buildCanonicalUrl } from "@/lib/site";
import {
  dedupeMoviesAcrossSections,
  fetchCuratedGuideList,
  fetchCuratedMoviesByIds,
} from "@/lib/tmdb";
import type { MoodId, MovieRecord } from "@/types/movie";

const PAGE_PATH = "/mood-movie-recommendations";

export const metadata: Metadata = {
  title: "Mood-Based Movie Recommendations | Movie Recs",
  description:
    "Find movies to watch by mood: funny, feel-good, mind-bending, emotional, suspenseful, action, relaxing, or adventurous. Get tailored film recommendations fast.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    title: "Mood-Based Movie Recommendations | Movie Recs",
    description:
      "Pick how you want to feel tonight and get curated movie suggestions for every mood.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
  },
};

function fallbackForMood(mood: MoodId, limit = 3): MovieRecord[] {
  return FALLBACK_MOVIES.filter((m) => m.moods?.[0] === mood).slice(0, limit);
}

const MOOD_SECTIONS: Array<{
  id: MoodId;
  heading: string;
  description: string;
  reasonPrefix: string;
  pinnedTmdbIds?: number[];
  tmdbParams: Record<string, string>;
}> = [
  {
    id: "funny",
    heading: "Funny Movies for Easy Laughs",
    description:
      "Sharp comedies and witty crowd-pleasers when you want to unwind without heavy drama.",
    reasonPrefix: "Delivers crisp comedic timing and zero-stress energy",
    // The 40-Year-Old Virgin (2005), Pineapple Express (2008), Yes Man (2008)
    pinnedTmdbIds: [6957, 10189, 10201],
    tmdbParams: {
      with_genres: "35",
      without_genres: "16,27",
      sort_by: "vote_average.desc",
      "vote_count.gte": "1500",
    },
  },
  {
    id: "feel-good",
    heading: "Feel-Good Films That Lift Your Spirits",
    description:
      "Warm, uplifting stories with heart, ideal for solo comfort viewing or family movie night.",
    reasonPrefix: "Leaves you smiling with genuine warmth and charm",
    tmdbParams: {
      with_genres: "35,18",
      without_genres: "16,27,53",
      sort_by: "vote_average.desc",
      "vote_count.gte": "1200",
    },
  },
  {
    id: "mind-bending",
    heading: "Mind-Bending Movies With Smart Twists",
    description:
      "Clever sci-fi and puzzle-box mysteries that reward close attention and spark late-night debates.",
    reasonPrefix: "Built around an inventive concept that keeps you guessing",
    // The Score (2001), The Prestige (2006), Memento (2000)
    pinnedTmdbIds: [11371, 1124, 77],
    tmdbParams: {
      with_genres: "878,9648",
      without_genres: "16",
      sort_by: "vote_average.desc",
      "vote_count.gte": "1000",
    },
  },
  {
    id: "suspenseful",
    heading: "Suspenseful & Gripping Mysteries",
    description:
      "Slow-burn tension, razor-sharp whodunits, and edge-of-your-seat thrillers.",
    reasonPrefix: "Tightly paced suspense that holds your attention from scene one",
    // Primal Fear (1996), Where the Crawdads Sing (2022), The Sixth Sense (1999)
    pinnedTmdbIds: [1592, 682507, 745],
    tmdbParams: {
      with_genres: "53,9648",
      without_genres: "16",
      sort_by: "vote_average.desc",
      "vote_count.gte": "1500",
    },
  },
  {
    id: "relaxing",
    heading: "Relaxing, Cozy Movies to Unwind With",
    description:
      "Gentle pacing, rich atmosphere, and low-stakes storytelling for a calm evening.",
    reasonPrefix: "Unwinds the pace with soothing visuals and gentle storytelling",
    tmdbParams: {
      with_genres: "10751,14",
      without_genres: "27,53,10752",
      sort_by: "vote_average.desc",
      "vote_count.gte": "800",
    },
  },
];

export default async function MoodMovieRecommendationsPage() {
  const rawPools = await Promise.all(
    MOOD_SECTIONS.map(async (sec) => {
      const movies = sec.pinnedTmdbIds
        ? await fetchCuratedMoviesByIds(
            sec.pinnedTmdbIds,
            fallbackForMood(sec.id, 3)
          )
        : await fetchCuratedGuideList(
            sec.tmdbParams,
            12,
            fallbackForMood(sec.id, 6)
          );
      return { movies, limit: 3 };
    })
  );

  const dedupedPools = dedupeMoviesAcrossSections(rawPools);

  const sections = MOOD_SECTIONS.map((sec, idx) => ({
    id: sec.id,
    heading: sec.heading,
    description: sec.description,
    picks: (dedupedPools[idx] ?? []).map((movie) => ({
      movie,
      whyWatch: `${sec.reasonPrefix} (${movie.genres.slice(0, 2).join(" / ")}).`,
    })),
  }));

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Curated by Vibe"
      h1="Mood-Based Movie Recommendations"
      intro="Genre filters alone rarely capture what you actually feel like watching. Browse our mood-based film recommendations below, or use the interactive movie recommender to combine your mood with who you're watching with, runtime, and discovery style."
      sections={sections}
      ctaHeading="Want 3 movies recommended for your exact mood?"
      ctaDescription="Choose from 12 moods, tell us who's watching, and let Movie Recs suggest three tailored picks in under 10 seconds."
    />
  );
}
