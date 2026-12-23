"use client";

import { Archive, Copy, Eye, PenLine, RotateCcw, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ErrorState, LoadingRows, PageHeading } from "@/components/admin/page-heading";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { useAsync } from "@/hooks/use-async";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { api, apiList, queryString } from "@/services/api";
import type { Post, PostListItem, PostStatus } from "@/types";

const TABS: { label: string; value: string }[] = [
  { label: "All", value: "" },
  { label: "Published", value: "published" },
  { label: "Drafts", value: "draft" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Archived", value: "archived" },
  { label: "Trashed", value: "trashed" },
];

export default function MyArticlesView() {
  return (
    <Suspense fallback={<LoadingRows />}>
      <MyArticles />
    </Suspense>
  );
}

function MyArticles() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = searchParams.get("status") ?? "";
  const search = searchParams.get("search") ?? "";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    label: string;
    run: () => Promise<void>;
  } | null>(null);

  const { data, loading, error, reload } = useAsync(
    () =>
      apiList<PostListItem>(`/admin/posts${queryString({ status, search, page, pageSize: 10 })}`),
    [status, search, page],
  );

  function navigate(next: { status?: string; search?: string; page?: number }) {
    const merged = { status, search, page: 1, ...next };
    const qs = new URLSearchParams();
    if (merged.status) qs.set("status", merged.status);
    if (merged.search) qs.set("search", merged.search);
    if (merged.page > 1) qs.set("page", String(merged.page));
    const query = qs.toString();
    router.push(query ? `/admin/articles?${query}` : "/admin/articles");
  }

  async function act(label: string, run: () => Promise<unknown>, postId?: string) {
    if (postId && busyPostId === postId) return;
    if (postId) setBusyPostId(postId);
    setActionError(null);
    setNotice(null);
    try {
      await run();
      setNotice(label);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      if (postId) setBusyPostId(null);
    }
  }

  function rowActions(post: PostListItem) {
    const busy = busyPostId === post.id;
    const iconButton = buttonClasses("ghost", "sm");
    return (
      <div className="flex flex-wrap items-center gap-0.5">
        <Link
          href={`/admin/editor/${post.id}`}
          className={iconButton}
          aria-label={`Edit ${post.title}`}
          title="Edit"
        >
          <PenLine className="h-4 w-4" strokeWidth={1.5} />
        </Link>
        {post.status === "published" && (
          <Link
            href={`/articles/${post.slug}`}
            className={iconButton}
            aria-label={`View ${post.title}`}
            title="View live"
          >
            <Eye className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        )}
        <button
          type="button"
          className={iconButton}
          aria-label={`Duplicate ${post.title}`}
          title="Duplicate"
          disabled={busy}
          onClick={() =>
            act("Article duplicated as a new draft.", async () => {
              const copy = await api<Post>(`/admin/posts/${post.id}/duplicate`, {
                method: "POST",
                body: {},
              });
              router.push(`/admin/editor/${copy.id}`);
            }, post.id)
          }
        >
          <Copy className="h-4 w-4" strokeWidth={1.5} />
        </button>
        {(post.status === "draft" || post.status === "scheduled") && (
          <button
            type="button"
            className={iconButton}
            aria-label={`Publish ${post.title}`}
            title="Publish"
            onClick={() =>
              act(
                "Article published.",
                () => api(`/admin/posts/${post.id}/publish`, { method: "POST", body: {} }),
                post.id,
              )
            }
          >
            <Send className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
        {post.status === "published" && (
          <button
            type="button"
            className={iconButton}
            aria-label={`Unpublish ${post.title}`}
            title="Unpublish"
            onClick={() =>
              act(
                "Article moved back to draft.",
                () => api(`/admin/posts/${post.id}/unpublish`, { method: "POST", body: {} }),
                post.id,
              )
            }
          >
            <Undo2 className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
        {(post.status === "archived" || post.status === "trashed") && (
          <button
            type="button"
            className={iconButton}
            aria-label={`Restore ${post.title}`}
            title="Restore to draft"
            onClick={() =>
              act(
                "Article restored as draft.",
                () => api(`/admin/posts/${post.id}/restore`, { method: "POST", body: {} }),
                post.id,
              )
            }
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
        {post.status !== "archived" && post.status !== "trashed" && (
          <button
            type="button"
            className={iconButton}
            aria-label={`Archive ${post.title}`}
            title="Archive"
            onClick={() =>
              act(
                "Article archived.",
                () => api(`/admin/posts/${post.id}/archive`, { method: "POST", body: {} }),
                post.id,
              )
            }
          >
            <Archive className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
        {post.status !== "trashed" && (
          <button
            type="button"
            className={cn(iconButton, "text-error hover:bg-error-soft hover:text-error")}
            aria-label={`Delete ${post.title}`}
            title="Move to trash"
            onClick={() =>
              setConfirm({
                title: "Move to trash?",
                description: `“${post.title}” will be moved to trash. You can restore it from the Trashed tab.`,
                label: "Move to trash",
                run: async () => {
                  setBusyPostId(post.id);
                  try {
                    await api(`/admin/posts/${post.id}`, { method: "DELETE" });
                    setNotice("Article moved to trash.");
                    reload();
                  } finally {
                    setBusyPostId(null);
                  }
                },
              })
            }
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeading
        title="My Articles"
        description="Every article across all statuses."
        action={
          <Link href="/admin/editor/new" className={buttonClasses("primary", "md")}>
            <PenLine className="h-4 w-4" strokeWidth={1.5} /> New article
          </Link>
        }
      />

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ul className="flex flex-wrap gap-1.5" aria-label="Filter by status">
          {TABS.map((tab) => (
            <li key={tab.label}>
              <button
                type="button"
                aria-pressed={status === tab.value}
                onClick={() => navigate({ status: tab.value })}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  status === tab.value
                    ? "border-primary bg-pill text-primary"
                    : "border-border bg-surface text-muted hover:text-ink",
                )}
              >
                {tab.label}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("q");
            navigate({ search: typeof value === "string" ? value.trim() : "" });
          }}
        >
          <label htmlFor="articles-search" className="sr-only">
            Search articles
          </label>
          <Input
            key={search}
            id="articles-search"
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Search title…"
            className="sm:w-64"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>

      {notice && (
        <p
          role="status"
          className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success-strong"
        >
          {notice}
        </p>
      )}
      {actionError && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong"
        >
          {actionError}
        </p>
      )}

      <div className="mt-5">
        {loading ? (
          <LoadingRows />
        ) : error || !data ? (
          <ErrorState message={error ?? "No data returned."} onRetry={reload} />
        ) : data.items.length === 0 ? (
          <EmptyState
            title="No articles here"
            description={
              search
                ? `Nothing matches “${search}” in this view.`
                : "Articles in this status will appear here."
            }
            action={
              <Link href="/admin/editor/new" className={buttonClasses("primary", "md")}>
                Write an article
              </Link>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Title</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Categories</TableHeaderCell>
                    <TableHeaderCell>Views</TableHeaderCell>
                    <TableHeaderCell>Updated</TableHeaderCell>
                    <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.items.map((post) => (
                    <TableRow key={post.id}>
                      <TableCell>
                        <Link
                          href={`/admin/editor/${post.id}`}
                          className="font-medium text-ink hover:text-primary"
                        >
                          {post.title}
                        </Link>
                        <p className="text-[12px] text-muted">/{post.slug}</p>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={post.status as PostStatus} />
                      </TableCell>
                      <TableCell className="text-muted">
                        {post.categories.map((c) => c.name).join(", ") || "—"}
                      </TableCell>
                      <TableCell>{post.viewCount}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted">
                        {formatDate(post.updatedAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end">{rowActions(post)}</div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="space-y-3 md:hidden">
              {data.items.map((post) => (
                <li key={post.id} className="rounded-xl border border-border bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/admin/editor/${post.id}`} className="font-medium text-ink">
                      {post.title}
                    </Link>
                    <StatusBadge status={post.status as PostStatus} />
                  </div>
                  <p className="mt-1 text-[12px] text-muted">
                    /{post.slug} · {post.viewCount} views · {formatDate(post.updatedAt)}
                  </p>
                  <div className="mt-3 border-t border-border pt-2">{rowActions(post)}</div>
                </li>
              ))}
            </ul>

            <Pagination
              page={page}
              totalPages={data.meta?.totalPages ?? 1}
              hrefFor={(target) => {
                const qs = new URLSearchParams();
                if (status) qs.set("status", status);
                if (search) qs.set("search", search);
                if (target > 1) qs.set("page", String(target));
                const query = qs.toString();
                return query ? `/admin/articles?${query}` : "/admin/articles";
              }}
            />
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm?.title ?? ""}
        description={confirm?.description}
        confirmLabel={confirm?.label}
        destructive
        onConfirm={async () => {
          if (confirm) await confirm.run();
        }}
      />
    </div>
  );
}
