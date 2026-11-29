import type { MetadataRoute } from "next";
import { PUBLIC_ROUTES, SITE_URL } from "@/lib/site";
import { SERVICE_SEO_PAGES } from "@/lib/service-pages";

export const dynamic = "force-static";

const CONTENT_LAST_MODIFIED = new Date("2026-09-27T00:00:00+03:00");

export default function sitemap(): MetadataRoute.Sitemap {
  const publicPages: MetadataRoute.Sitemap = PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route.path === "/" ? "" : route.path}`,
    lastModified: CONTENT_LAST_MODIFIED,
    changeFrequency: route.path === "/" ? "weekly" : "monthly",
    priority: route.path === "/" ? 1 : 0.7,
  }));

  const servicePages: MetadataRoute.Sitemap = SERVICE_SEO_PAGES.map((service) => ({
    url: `${SITE_URL}/hizmetler/${service.slug}`,
    lastModified: CONTENT_LAST_MODIFIED,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  return [...publicPages, ...servicePages];
}
