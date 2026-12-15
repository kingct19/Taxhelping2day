import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/firm";
import { getAreas, getServices } from "@/lib/cms";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [services, areas] = await Promise.all([getServices(), getAreas()]);
  const paths = [
    "",
    "/services",
    "/service-areas",
    "/about",
    "/about/laura-wallace",
    "/security",
    "/contact",
    "/resources",
    "/resources/tax-center",
    "/faq",
    "/privacy",
    "/disclaimer",
    "/terms",
    "/site-map",
    "/photo-credits",
    ...services.map((service) => `/services/${service.slug}`),
    ...areas.map((area) => `/service-areas/${area.slug}`),
  ];

  return paths.map((path) => ({
    url: `${siteUrl}${path}`,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7,
  }));
}
