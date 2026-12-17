import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/thrillers-under-100-minutes";

export const revalidate = 43200;

export const metadata: Metadata = {
  title: "Tight Thrillers Under 100 Minutes (Zero Filler) | FilmRecommender",
  description:
    "Looking for a gripping thriller you can finish before bedtime? Explore survival tension, real-time 911 mysteries, and razor-sharp twists around 90–100 minutes.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Tight Thrillers Under 100 Minutes (Zero Filler) | FilmRecommender",
    description:
      "Relentless survival thrillers and compact mysteries built for pure momentum.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Tight Thrillers Under 100 Minutes | FilmRecommender",
    description:
      "Zero-bloat thrillers and mysteries under 100 minutes you can start tonight.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function ThrillersUnder100MinutesPage() {
  const sections = await getCuratedGuideSectionsForPage("thrillers-under-100");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Zero-Bloat Suspense"
      h1="Tight Thrillers Under 100 Minutes"
      intro="Great suspense doesn't need two and a half hours of exposition. These lean survival thrillers and high-concept mysteries hook you in the first ten minutes and sprint cleanly through the finish."
      sections={sections}
      quickVibePrompt="Taut suspense thriller under 100 minutes"
      quickVibeLabel="Match a Fast Thriller Tonight"
      ctaHeading="Want more fast-paced thrillers like these?"
      ctaDescription="Get an instant 3-pick thriller shortlist tailored to your exact mood, runtime ceiling, and language preferences."
      faqs={[
        {
          question: "Why set a 100-minute cutoff for thrillers?",
          answer:
            "Thrillers thrive on urgency. Under 100 minutes eliminates padded subplots and keeps the pacing tight from opening scene to final reveal.",
        },
        {
          question: "Can I exclude gore or animated titles automatically?",
          answer:
            "Yes. Describe exactly what you want to avoid in the AI Vibe box (such as 'psychological thriller under 100 minutes with zero gore') and our pipeline filters accordingly.",
        },
        {
          question: "Do you show where each thriller is streaming?",
          answer:
            "Yes. Every recommendation card checks regional TMDB watch providers and shows where you can press play right now.",
        },
      ]}
    />
  );
}
