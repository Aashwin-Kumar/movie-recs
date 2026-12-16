import type { MetadataRoute } from "next";
import { CURATED_GUIDE_LINKS, buildCanonicalUrl } from "@/lib/site";
import { WORLD_COUNTRIES } from "@/lib/world/countries";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const homeEntry: MetadataRoute.Sitemap[number] = {
    url: buildCanonicalUrl("/"),
    lastModified,
  };

  const guideEntries: MetadataRoute.Sitemap = CURATED_GUIDE_LINKS.map(
    (guide) => ({
      url: buildCanonicalUrl(guide.href),
      lastModified,
    })
  );

  const worldHubEntry: MetadataRoute.Sitemap[number] = {
    url: buildCanonicalUrl("/world-cinema"),
    lastModified,
  };

  const countryEntries: MetadataRoute.Sitemap = WORLD_COUNTRIES.map(
    (country) => ({
      url: buildCanonicalUrl(`/world-cinema/${country.slug}`),
      lastModified,
    })
  );

  return [homeEntry, worldHubEntry, ...guideEntries, ...countryEntries];
}
