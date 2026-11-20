import type { MetadataRoute } from "next";
import { getProductionSiteUrl, isPreviewDeployment } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // Keep preview deployments completely out of search indexes.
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
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Prevent indexing API routes or temporary query-string filter combinations.
        disallow: ["/api/", "/*?*"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
