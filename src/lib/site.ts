/**
 * Canonical site URL & deployment environment helpers.
 *
 * Always uses the permanent production URL for canonical tags and sitemap entries,
 * never temporary preview deployment URLs.
 */

const DEFAULT_PRODUCTION_URL = "https://filmrecommender.com";

export const DEFAULT_OG_IMAGE = {
  url: "/web-app-manifest-512x512.png",
  width: 512,
  height: 512,
  alt: "Luma: Film Recommender owl mascot",
} as const;

export function isPreviewDeployment(): boolean {
  const cfBranch =
    process.env.WORKERS_CI_BRANCH?.trim() || process.env.CF_PAGES_BRANCH?.trim();
  return Boolean(cfBranch && cfBranch !== "main");
}

export function getProductionSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return DEFAULT_PRODUCTION_URL;
}

export function buildCanonicalUrl(pathname: string): string {
  const base = getProductionSiteUrl();
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return normalized === "/" ? `${base}/` : `${base}${normalized}`;
}

export interface CuratedGuideLink {
  href: string;
  title: string;
  shortTitle: string;
  description: string;
}

export const CURATED_GUIDE_LINKS: CuratedGuideLink[] = [
  {
    href: "/mood-movie-recommendations",
    title: "Mood-Based Movie Recommendations",
    shortTitle: "By Mood",
    description:
      "Match a film to how you feel tonight: funny, feel-good, mind-bending, suspenseful, or relaxing.",
  },
  {
    href: "/hidden-gem-movies",
    title: "Hidden Gem Movies Worth Discovering",
    shortTitle: "Hidden Gems",
    description:
      "Under-the-radar standouts and acclaimed sleeper hits beyond the usual streaming top-10.",
  },
  {
    href: "/recent-movie-recommendations",
    title: "Recent Movie Recommendations (2020s)",
    shortTitle: "Recent Releases",
    description:
      "Standout modern films from the 2020s across sci-fi, comedy, drama, and animation.",
  },
  {
    href: "/action-movie-recommendations",
    title: "Action Movie Recommendations",
    shortTitle: "Action Picks",
    description:
      "High-energy thrillers, stylish heists, martial arts, and big-screen spectacles.",
  },
  {
    href: "/movies-under-90-minutes",
    title: "Great Movies Under 90 Minutes",
    shortTitle: "Under 90 Min",
    description:
      "Tight thrillers, breezy comedies, and heartfelt gems you can finish before bedtime.",
  },
  {
    href: "/thrillers-under-100-minutes",
    title: "Tight Thrillers Under 100 Minutes",
    shortTitle: "Fast Thrillers",
    description:
      "Zero-filler suspense, survival horror, and taut mysteries with ruthless pacing.",
  },
  {
    href: "/horror-movies-based-on-true-stories",
    title: "Horror Movies Based on True Stories",
    shortTitle: "True-Story Horror",
    description:
      "Verified real-case hauntings, true-crime terrors, and survival nightmares without fake hoaxes.",
  },
  {
    href: "/date-night-movies-neither-has-seen",
    title: "Date Night Movies Neither Has Seen",
    shortTitle: "Date Night",
    description:
      "Fresh romantic comedies, smart whodunits, and conversation-starter picks you can agree on fast.",
  },
];
