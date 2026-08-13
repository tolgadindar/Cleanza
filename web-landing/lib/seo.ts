import type { Metadata } from "next";
import { canonicalUrl, SITE_URL } from "./site";

export type PageSeo = {
  title: string;
  description: string;
  path: string;
};

export function buildPageMetadata({ title, description, path }: PageSeo): Metadata {
  const url = canonicalUrl(path);
  const fullTitle = path === "/" ? title : `${title} | Cleanza`;

  return {
    // Root layout adds the brand through its title template.
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: fullTitle,
      description,
      url,
      siteName: "Cleanza",
      locale: "tr_TR",
      type: "website",
      images: [{ url: `${SITE_URL}/og-image.png`, width: 1200, height: 630, alt: "Cleanza" }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [`${SITE_URL}/og-image.png`],
    },
    robots: { index: true, follow: true },
  };
}
