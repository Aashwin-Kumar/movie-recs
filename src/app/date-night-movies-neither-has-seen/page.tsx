import type { Metadata } from "next";
import { LandingPageShell } from "@/components/LandingPageShell";
import { getCuratedGuideSectionsForPage } from "@/lib/curatedGuides";
import { DEFAULT_OG_IMAGE, buildCanonicalUrl } from "@/lib/site";

const PAGE_PATH = "/date-night-movies-neither-has-seen";

export const revalidate = 43200;

export const metadata: Metadata = {
  title: "Date Night Movies Neither Has Seen (Agree Fast) | FilmRecommender",
  description:
    "Tired of spending 40 minutes arguing over what to watch with your partner? Explore fresh romantic comedies, clever whodunits, and conversation-starter picks.",
  alternates: {
    canonical: buildCanonicalUrl(PAGE_PATH),
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Date Night Movies Neither Has Seen | FilmRecommender",
    description:
      "Fresh crowd-pleasers, smart mysteries, and modern rom-coms couples can agree on in seconds.",
    url: buildCanonicalUrl(PAGE_PATH),
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Date Night Movies Neither Has Seen | FilmRecommender",
    description:
      "Smart date-night picks and conversation-starter mysteries you can lock in quickly.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function DateNightMoviesPage() {
  const sections = await getCuratedGuideSectionsForPage("date-night");

  return (
    <LandingPageShell
      currentPath={PAGE_PATH}
      eyebrow="Couples & Two-Person Viewing"
      h1="Date Night Movies Neither Has Seen"
      intro="Date night dies on the couch when two people scroll endlessly past the same ten rom-coms. These smart comedies, warm romances, and gripping whodunits hit the sweet spot between entertaining and talk-worthy."
      sections={sections}
      quickVibePrompt="Fresh date night movie neither of us has seen, smart comedy or mystery"
      quickVibeLabel="Run a Couple's Match Tonight"
      ctaHeading="Break the couch deadlock in 30 seconds"
      ctaDescription="Pick 'With Partner' in Step 2 or use our quick Help Me Choose (A vs B) tie-breaker to land on one film both of you actually want to watch."
      faqs={[
        {
          question: "How do we skip movies one of us already saw?",
          answer:
            "Tap Seen It on any card to swap it out immediately and tuck it onto your device's Seen list so it won't reappear.",
        },
        {
          question: "What if we get stuck between three good picks?",
          answer:
            "Use our built-in Help Me Choose (A vs B) tie-breaker on the results screen — passing two movies side-by-side makes deciding between them fast and obvious.",
        },
        {
          question: "Do we need an account to save date-night ideas?",
          answer:
            "Never. Saved Watchlist picks stay privately in your browser storage with zero signups or paywalls.",
        },
      ]}
    />
  );
}
