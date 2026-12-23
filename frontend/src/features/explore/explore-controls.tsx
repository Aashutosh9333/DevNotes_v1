"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/cn";
import type { Category, Tag } from "@/types";

export interface ExploreParams {
  search: string;
  category: string;
  tag: string;
  sort: string;
}

const selectClasses =
  "h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

export function ExploreControls({
  params,
  categories,
  tags,
}: {
  params: ExploreParams;
  categories: Category[];
  tags: Tag[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState(params.search);
  const firstRender = useRef(true);
  const prevParamSearch = useRef(params.search);
  // Always read the latest URL params inside debounced callbacks so a
  // concurrent sort/category/tag change is never overwritten by a stale closure.
  const paramsRef = useRef(params);
  useEffect(() => {
    paramsRef.current = params;
  }, [params]);
  const lastTypedSearchRef = useRef(params.search);

  // Keep the input in sync when the URL changes externally (nav links,
  // back/forward, Cmd+K) instead of showing a stale term.
  useEffect(() => {
    if (params.search !== prevParamSearch.current) {
      prevParamSearch.current = params.search;
      lastTypedSearchRef.current = params.search;
      setSearch(params.search);
    }
  }, [params.search]);

  function navigate(next: Partial<ExploreParams>) {
    const merged = { ...paramsRef.current, ...next };
    const qs = new URLSearchParams();
    if (merged.search) qs.set("search", merged.search);
    if (merged.category) qs.set("category", merged.category);
    if (merged.tag) qs.set("tag", merged.tag);
    if (merged.sort && merged.sort !== "recent") qs.set("sort", merged.sort);
    const query = qs.toString();
    router.push(query ? `/explore?${query}` : "/explore");
  }

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (search === lastTypedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      if (search === paramsRef.current.search) return;
      lastTypedSearchRef.current = search;
      navigate({ search });
    }, 450);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <Label htmlFor="explore-search" className="sr-only">
            Search articles
          </Label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            strokeWidth={1.5}
          />
          <Input
            id="explore-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search articles…"
            className="pl-9"
          />
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="explore-tag" className="text-[12px] text-muted">
              Tag
            </Label>
            <select
              id="explore-tag"
              value={params.tag}
              onChange={(event) => navigate({ tag: event.target.value })}
              className={selectClasses}
            >
              <option value="">All tags</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.slug}>
                  {tag.name} ({tag.postCount})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="explore-sort" className="text-[12px] text-muted">
              Sort
            </Label>
            <select
              id="explore-sort"
              value={params.sort}
              onChange={(event) => navigate({ sort: event.target.value })}
              className={selectClasses}
            >
              <option value="recent">Most recent</option>
              <option value="popular">Most popular</option>
            </select>
          </div>
        </div>
      </div>

      {categories.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filter by category">
          <li>
            <button
              type="button"
              onClick={() => navigate({ category: "" })}
              aria-pressed={!params.category}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                !params.category
                  ? "border-primary bg-pill text-primary"
                  : "border-border bg-surface text-muted hover:text-ink",
              )}
            >
              All
            </button>
          </li>
          {categories.map((category) => (
            <li key={category.id}>
              <button
                type="button"
                onClick={() =>
                  navigate({ category: params.category === category.slug ? "" : category.slug })
                }
                aria-pressed={params.category === category.slug}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  params.category === category.slug
                    ? "border-primary bg-pill text-primary"
                    : "border-border bg-surface text-muted hover:text-ink",
                )}
              >
                {category.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
