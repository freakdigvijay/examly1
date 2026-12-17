import type { MetadataRoute } from "next";
import { ALL_RAJASTHAN_SLUGS, RAJASTHAN_HUB_SLUG } from "@/lib/rajasthan-seo";
import { getSiteUrl } from "@/lib/seo";
import { getStaticCatalog, getStaticUpdates, slugify } from "@/lib/static-data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [{ exams: allExams }, allPosts] = await Promise.all([
    getStaticCatalog(),
    getStaticUpdates(),
  ]);

  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/exams`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/latest-job-updates`, lastModified: now, changeFrequency: "hourly", priority: 0.95 },
    { url: `${siteUrl}/practice`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${siteUrl}/leaderboard`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/membership`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
  ];

  const rajasthanRoutes: MetadataRoute.Sitemap = ALL_RAJASTHAN_SLUGS.map((slug) => ({
    url: `${siteUrl}/${slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: slug === RAJASTHAN_HUB_SLUG ? 0.95 : 0.88,
  }));

  const examRoutes: MetadataRoute.Sitemap = allExams
    .filter((e) => e.active)
    .map((e) => ({
      url: `${siteUrl}/exams/${e.slug || slugify(e.name)}`,
      lastModified: e.createdAt ? new Date(e.createdAt) : now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  const postRoutes: MetadataRoute.Sitemap = allPosts
    .filter((p) => !p.noIndex)
    .map((p) => ({
      url: `${siteUrl}/latest-job-updates/${p.slug || slugify(p.titleEn)}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : p.publishedAt ? new Date(p.publishedAt) : now,
      changeFrequency: "daily",
      priority: 0.9,
    }));

  return [...staticRoutes, ...rajasthanRoutes, ...examRoutes, ...postRoutes];
}
