import type { Metadata, Viewport } from "next";
import {
  buildCanonicalUrl,
  getProductionSiteUrl,
  isPreviewDeployment,
} from "@/lib/site";
import "./globals.css";

const preview = isPreviewDeployment();
const siteUrl = getProductionSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "Film Recommender",
  title: "Film Recommender | Movie Recommendations & Suggestions",
  description:
    "Get good movie recommendations and personalized movie suggestions for Netflix or Prime Video by mood, decade, or AI vibe. Free, no signup.",
  keywords: [
    "film recommender",
    "movies recommender",
    "movie recommendations",
    "movie suggestions",
    "good movie recommendations",
    "recent movie recommendations",
    "movies recommended for me",
    "netflix movie recommendations",
    "movie recommendation on netflix",
    "prime video movie recommendations",
    "recommend the movie",
  ],
  robots: preview
    ? { index: false, follow: false }
    : { index: true, follow: true },
  alternates: {
    canonical: buildCanonicalUrl("/"),
  },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg?v=3", type: "image/svg+xml" },
      { url: "/favicon.ico?v=3", sizes: "16x16 32x32 48x48" },
      { url: "/favicon-16x16.png?v=3", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=3", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48x48.png?v=3", sizes: "48x48", type: "image/png" },
      { url: "/web-app-manifest-192x192.png?v=3", sizes: "192x192", type: "image/png" },
    ],
    shortcut: ["/favicon.ico?v=3"],
    apple: [
      { url: "/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" },
    ],
  },
  verification: {
    google: "wQFHb6y6fZVnGXUQvGI-eOeJl4uZUTsArUd9yeUDVRU",
  },
  openGraph: {
    siteName: "Film Recommender",
    title: "Film Recommender | Movie Recommendations & Suggestions",
    description:
      "Get good movie recommendations and personalized movie suggestions for Netflix or Prime Video by mood, decade, or AI vibe. Free, no signup.",
    url: buildCanonicalUrl("/"),
    type: "website",
    images: [
      {
        url: "/web-app-manifest-512x512.png",
        width: 512,
        height: 512,
        alt: "Luma: Film Recommender owl mascot",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Film Recommender | Movie Recommendations & Suggestions",
    description:
      "Get good movie recommendations and personalized movie suggestions for Netflix or Prime Video by mood, decade, or AI vibe. Free, no signup.",
    images: ["/web-app-manifest-512x512.png"],
  },
};

const siteIdentitySchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "Film Recommender",
      alternateName: "FilmRecommender",
      url: `${siteUrl}/`,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/web-app-manifest-512x512.png`,
        width: 512,
        height: 512,
      },
      image: `${siteUrl}/web-app-manifest-512x512.png`,
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "Film Recommender",
      alternateName: "FilmRecommender",
      url: `${siteUrl}/`,
      publisher: { "@id": `${siteUrl}/#organization` },
    },
  ],
};

export const viewport: Viewport = {
  themeColor: "#FAFBF7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem("movie_recs_theme_v1")==="dark"){document.documentElement.dataset.theme="dark";}}catch(e){}})();`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bowlby+One&family=DM+Sans:ital,opsz,wght@0,9..40,400..800;1,9..40,400..700&display=swap"
        />
      </head>
      <body className="paper-canvas antialiased selection:bg-[#D0FF00] selection:text-[#111111]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteIdentitySchema) }}
        />
        {children}
      </body>
    </html>
  );
}
