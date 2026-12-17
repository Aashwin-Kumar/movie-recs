import type { MetadataRoute } from "next";
import {
  CURATED_GUIDE_LINKS,
  buildCanonicalUrl,
  getProductionSiteUrl,
  isPreviewDeployment,
} from "./site.ts";
import { WORLD_COUNTRIES } from "./world/countries.ts";

/**
 * Builds the canonical sitemap entries without fabricating runtime lastmod dates.
 */
export function buildSitemapEntries(): MetadataRoute.Sitemap {
  const homeEntry: MetadataRoute.Sitemap[number] = {
    url: buildCanonicalUrl("/"),
  };

  const worldHubEntry: MetadataRoute.Sitemap[number] = {
    url: buildCanonicalUrl("/world-cinema"),
  };

  const guideEntries: MetadataRoute.Sitemap = CURATED_GUIDE_LINKS.map(
    (guide) => ({
      url: buildCanonicalUrl(guide.href),
    })
  );

  const countryEntries: MetadataRoute.Sitemap = WORLD_COUNTRIES.map(
    (country) => ({
      url: buildCanonicalUrl(`/world-cinema/${country.slug}`),
    })
  );

  return [homeEntry, worldHubEntry, ...guideEntries, ...countryEntries];
}

/**
 * Builds robots.txt directives without blocking query-string assets/canonicals.
 */
export function buildRobotsConfig(): MetadataRoute.Robots {
  if (isPreviewDeployment()) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  const siteUrl = getProductionSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}

export interface HostPolicyInput {
  hostHeader: string | null;
  protoHeader: string | null;
  cfVisitorHeader: string | null;
  urlProtocol: string;
  pathname: string;
  search: string;
  method: string;
  canonicalSiteUrl?: string;
}

export type HostPolicyDecision =
  | {
      action: "redirect";
      location: string;
      status: 301 | 308;
    }
  | {
      action: "next";
      noindex: boolean;
    };

function extractScheme(
  cfVisitorHeader: string | null,
  protoHeader: string | null,
  urlProtocol: string
): string {
  if (cfVisitorHeader) {
    const match = /"scheme"\s*:\s*"(https|http)"/i.exec(cfVisitorHeader);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  }

  if (protoHeader) {
    const firstProto = protoHeader.split(",")[0]?.trim().toLowerCase();
    if (firstProto) {
      return firstProto;
    }
  }

  return urlProtocol.replace(":", "").toLowerCase();
}

/**
 * Enforces canonical HTTPS apex host redirects and noindex headers on non-canonical hosts and API routes.
 */
export function evaluateRequestHostPolicy(
  input: HostPolicyInput
): HostPolicyDecision {
  const canonicalUrl = new URL(
    input.canonicalSiteUrl ?? getProductionSiteUrl()
  );
  const canonicalHost = canonicalUrl.hostname.toLowerCase();

  const host = (input.hostHeader ?? "")
    .toLowerCase()
    .split(",")[0]
    .trim()
    .split(":")[0];

  const isApiPath = input.pathname.startsWith("/api/");

  if (
    !host ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]"
  ) {
    return {
      action: "next",
      noindex: isApiPath,
    };
  }

  const proto = extractScheme(
    input.cfVisitorHeader,
    input.protoHeader,
    input.urlProtocol
  );

  if (host === canonicalHost || host === `www.${canonicalHost}`) {
    if (host !== canonicalHost || proto === "http") {
      const normalizedPath =
        input.pathname.length > 1
          ? input.pathname.replace(/\/+$/, "")
          : input.pathname || "/";
      const location = `https://${canonicalHost}${normalizedPath}${input.search}`;
      const upperMethod = input.method.toUpperCase();
      const status =
        upperMethod === "GET" || upperMethod === "HEAD" ? 301 : 308;

      return {
        action: "redirect",
        location,
        status,
      };
    }

    return {
      action: "next",
      noindex: isApiPath,
    };
  }

  return {
    action: "next",
    noindex: true,
  };
}
