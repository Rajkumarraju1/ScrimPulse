import type { MetadataRoute } from "next";
import { getRecentTournamentsForSitemap } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tournaments = await getRecentTournamentsForSitemap();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: "https://scrims.site",
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: "https://scrims.site/tournaments",
      changeFrequency: "hourly",
      priority: 0.9,
    },
  ];

  const tournamentRoutes: MetadataRoute.Sitemap = tournaments.map(
    (tournament) => ({
      url: `https://scrims.site/t/${tournament.id}`,
      lastModified: new Date(tournament.created_at),
      changeFrequency: tournament.status === "open" ? "hourly" : "weekly",
      priority: tournament.status === "open" ? 0.8 : 0.6,
    })
  );

  return [...staticRoutes, ...tournamentRoutes];
}
