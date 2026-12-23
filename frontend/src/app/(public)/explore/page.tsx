import type { Metadata } from "next";
import { Suspense } from "react";
import { ArticleCard } from "@/components/cards/article-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { ExploreControls } from "@/features/explore/explore-controls";
import { SITE_URL } from "@/lib/format";
import { queryString, serverFetch, serverFetchList } from "@/services/api";
import type { Category, PostListItem, Tag } from "@/types";

export const metadata: Metadata = {
  title: "Explore articles — DEVNOTES",
  description: "Search and browse DEVNOTES articles by category, tag and popularity.",
  alternates: { canonical: `${SITE_URL}/explore` },
  openGraph: {
    type: "website",
    siteName: "DEVNOTES",
    title: "Explore articles — DEVNOTES",
    description: "Search and browse DEVNOTES articles by category, tag and popularity.",
    url: `${SITE_URL}/explore`,
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function param(params: Record<string, string | string[] | undefined>, key: string): string {
  const value = params[key];
  return typeof value === "string" ? value : "";
}

export default function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-10 sm:px-6">
      <h1 className="font-display text-[32px] font-bold tracking-tight text-ink">Explore</h1>
      <p className="mt-1 text-muted">
        Every published DEVNOTES article, searchable and filterable.
      </p>
      <Suspense
        fallback={
          <div className="mt-8 space-y-4" aria-label="Loading articles">
            <Skeleton className="h-10 w-full" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-56" />
              ))}
            </div>
          </div>
        }
      >
        <ExploreResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ExploreResults({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const search = param(raw, "search");
  const category = param(raw, "category");
  const tag = param(raw, "tag");
  const sort = param(raw, "sort") === "popular" ? "popular" : "recent";
  const page = Math.max(1, Number.parseInt(param(raw, "page"), 10) || 1);

  const [posts, categories, tags] = await Promise.all([
    serverFetchList<PostListItem>(
      `/public/posts${queryString({ search, category, tag, sort, page, pageSize: 9 })}`,
    ),
    serverFetch<Category[]>("/public/categories"),
    serverFetch<Tag[]>("/public/tags"),
  ]);

  const hrefFor = (target: number) => {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (category) qs.set("category", category);
    if (tag) qs.set("tag", tag);
    if (sort !== "recent") qs.set("sort", sort);
    if (target > 1) qs.set("page", String(target));
    const query = qs.toString();
    return query ? `/explore?${query}` : "/explore";
  };

  return (
    <div className="mt-8">
      <ExploreControls
        params={{ search, category, tag, sort }}
        categories={categories ?? []}
        tags={tags ?? []}
      />

      {posts.items.length === 0 ? (
        <EmptyState
          className="mt-8"
          title="No articles found"
          description={
            search || category || tag
              ? "Nothing matches those filters yet. Try a different search or category."
              : "No articles have been published yet. Check back soon."
          }
        />
      ) : (
        <>
          <p className="mt-6 text-sm text-muted" role="status">
            {posts.meta ? `${posts.meta.total} article${posts.meta.total === 1 ? "" : "s"}` : ""}
          </p>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.items.map((post) => (
              <ArticleCard key={post.id} post={post} />
            ))}
          </div>
          <Pagination page={page} totalPages={posts.meta?.totalPages ?? 1} hrefFor={hrefFor} />
        </>
      )}
    </div>
  );
}
