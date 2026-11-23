import type { MetadataRoute } from "next";
import { CURATED_GUIDE_LINKS, buildCanonicalUrl } from "@/lib/site";
import { WORLD_COUNTRIES } from "@/lib/world/countries";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const homeEntry: MetadataRoute.Sitemap[number] = {
    url: buildCanonicalUrl("/"),
    lastModified,
    changeFrequency: "weekly",
    priority: 1,
  };

  const guideEntries: MetadataRoute.Sitemap = CURATED_GUIDE_LINKS.map(
    (guide) => ({
      url: buildCanonicalUrl(guide.href),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    })
  );

  const worldHubEntry: MetadataRoute.Sitemap[number] = {
    url: buildCanonicalUrl("/world-cinema"),
    lastModified,
    changeFrequency: "weekly",
    priority: 0.9,
  };

  const countryEntries: MetadataRoute.Sitemap = WORLD_COUNTRIES.map(
    (country) => ({
      url: buildCanonicalUrl(`/world-cinema/${country.slug}`),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.75,
    })
  );

  return [homeEntry, worldHubEntry, ...guideEntries, ...countryEntries];
}
