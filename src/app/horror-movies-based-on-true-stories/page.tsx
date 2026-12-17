import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/horror-movies-based-on-true-stories";

export const revalidate = 43200;

export const metadata: Metadata = {
  title: "Horror Movies Based on True Stories (Verified Picks) | FilmRecommender",
  description:
    "Explore genuinely unsettling horror and true-crime terror inspired by real investigations and documented survival cases — with fake mockumentary hoaxes filtered out.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Horror Movies Based on True Stories (Verified Picks) | FilmRecommender",
    description:
      "Verified true-case horror, haunted investigations, and real survival dread — no fictional faux-documentaries.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Horror Movies Based on True Stories | FilmRecommender",
    description:
      "Verified real-case horror and survival terror without fake mockumentary filler.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function HorrorTrueStoriesPage() {
  const sections = await getCuratedGuideSectionsForPage("true-story-horror");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Verified Case-File Dread"
      h1="Horror Movies Based on True Stories"
      intro="Too many lists lump fictional found-footage hoaxes alongside real cases. Every film here draws from documented paranormal investigations, real criminal history, or genuine wilderness survival events."
      sections={sections}
      quickVibePrompt="Horror movies based on true stories"
      quickVibeLabel="Find More True-Story Horror"
      ctaHeading="Search verified true-story horror with AI"
      ctaDescription="Our verification pipeline cross-checks TMDB biography/true-story metadata and rejects purely fictional mockumentaries before recommending a film."
      faqs={[
        {
          question: "How does FilmRecommender verify true-story requests?",
          answer:
            "Unlike generic chatbots that guess from titles, our AI pipeline queries TMDB true-story keyword metadata and runs a post-verification gate that rejects unverified fiction and mockumentaries.",
        },
        {
          question: "Are true-crime horror films included alongside supernatural cases?",
          answer:
            "Yes. We separate documented haunting/exorcism cases from grounded real-world crime and survival terror so you can pick your preferred brand of dread.",
        },
        {
          question: "What if I want true-story horror under a specific runtime?",
          answer:
            "Tap the button above to open the recommender pre-loaded for true-story horror, then add any runtime or decade constraint.",
        },
      ]}
    />
  );
}
