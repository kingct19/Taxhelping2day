import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/firm";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api", "/inbox", "/tasks", "/contacts", "/returns", "/smartdocs", "/library", "/dashboard", "/reports", "/assistant", "/settings", "/portal", "/files", "/auth", "/login", "/not-on-file", "/sign-in", "/sign-up"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
