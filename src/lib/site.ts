/**
 * Canonical site URL & deployment environment helpers.
 *
 * Always uses the permanent production URL for canonical tags and sitemap entries,
 * never Vercel preview deployment URLs.
 */

const DEFAULT_PRODUCTION_URL = "https://movie-recs.vercel.app";

export function isPreviewDeployment(): boolean {
  return process.env.VERCEL_ENV === "preview";
}

export function getProductionSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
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
      "Match a film to how you feel tonight — funny, feel-good, mind-bending, suspenseful, or relaxing.",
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
];
