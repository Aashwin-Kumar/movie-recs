import type { MetadataRoute } from "next";
import { CURATED_GUIDE_LINKS, buildCanonicalUrl } from "@/lib/site";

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

  return [homeEntry, ...guideEntries];
}
