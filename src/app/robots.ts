import type { MetadataRoute } from "next";
import { livrariaPublic } from "@/data/site";
import { siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/",
        "/midiakit",
        "/assine",
        "/convite",
        ...(livrariaPublic ? [] : ["/livraria"]),
      ],
    },
    sitemap: [`${base}/sitemap.xml`, `${base}/news-sitemap.xml`],
  };
}
