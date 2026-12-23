import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/format";
import { queryString, serverFetch, serverFetchList } from "@/services/api";
import type { PostListItem, Project } from "@/types";

/** Sitemap from live API content; static routes survive an API outage. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/explore`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/projects`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.6 },
  ];

  // Page through ALL published posts (API caps pageSize at 100) so
  // article #101+ still enters the sitemap. The page cap is a safety
  // bound only (100 pages = 10,000 articles).
  async function fetchAllPosts(): Promise<PostListItem[]> {
    const items: PostListItem[] = [];
    for (let page = 1; page <= 100; page += 1) {
      const result = await serverFetchList<PostListItem>(
        `/public/posts${queryString({ page, pageSize: 100 })}`,
      );
      items.push(...result.items);
      const totalPages = result.meta?.totalPages ?? 1;
      if (result.items.length === 0 || page >= totalPages) break;
    }
    return items;
  }

  const [posts, projects] = await Promise.all([
    fetchAllPosts(),
    serverFetch<Project[]>("/public/projects"),
  ]);

  const articleRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${SITE_URL}/articles/${post.slug}`,
    lastModified: post.updatedAt,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  // Projects live on the /projects index (no per-project public route);
  // surface the freshest project update as that entry's lastModified.
  const latestProject = (projects ?? [])
    .map((project) => project.updatedAt)
    .sort()
    .at(-1);
  if (latestProject) {
    const entry = staticRoutes.find((route) => route.url === `${SITE_URL}/projects`);
    if (entry) entry.lastModified = latestProject;
  }

  return [...staticRoutes, ...articleRoutes];
}
