import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/tournaments", "/t/"],
        disallow: ["/admin", "/dashboard", "/create", "/api/"],
      },
    ],
    sitemap: "https://scrims.site/sitemap.xml",
  };
}
