"use client";

import { ExternalLink, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErrorState, LoadingRows, PageHeading } from "@/components/admin/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { SITE_URL } from "@/lib/format";
import { cn } from "@/lib/cn";
import { api, apiList } from "@/services/api";
import type { Post, PostListItem, RedirectRule, SeoIssues } from "@/types";

export default function SeoManagerView() {
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [postsPage, setPostsPage] = useState(1);
  const issues = useAsync(() => api<SeoIssues>("/admin/seo/issues"));
  const posts = useAsync(
    () => apiList<PostListItem>(`/admin/posts?page=${postsPage}&pageSize=20`),
    [postsPage],
  );
  const redirects = useAsync(() => api<RedirectRule[]>("/admin/seo/redirects"));

  function report(message: string) {
    setNotice(message);
    setActionError(null);
  }
  function reportError(err: unknown) {
    setActionError(err instanceof Error ? err.message : "Action failed.");
  }

  return (
    <div>
      <PageHeading
        title="SEO Manager"
        description="Audit issues, per-article metadata, redirects and crawler files."
      />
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

      <div className="mt-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>SEO audit</CardTitle>
          </CardHeader>
          <CardContent>
            {issues.loading ? (
              <LoadingRows rows={3} />
            ) : issues.error || !issues.data ? (
              <ErrorState message={issues.error ?? "No data."} onRetry={issues.reload} />
            ) : issues.data.issues.length === 0 ? (
              <p className="text-sm text-muted">
                No issues found across {issues.data.summary.totalPosts} post
                {issues.data.summary.totalPosts === 1 ? "" : "s"}. Nice work.
              </p>
            ) : (
              <>
                <p className="text-sm text-muted">
                  {issues.data.summary.postsWithIssues} of {issues.data.summary.totalPosts} posts
                  have SEO issues.
                </p>
                <ul className="mt-4 space-y-3">
                  {issues.data.issues.map((issue) => (
                    <li key={issue.postId} className="rounded-lg border border-border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/admin/editor/${issue.postId}`}
                          className="font-medium text-ink hover:text-primary"
                        >
                          {issue.title}
                        </Link>
                        <span className="font-mono text-[12px] text-muted">
                          /articles/{issue.slug}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {issue.problems.map((problem) => (
                          <li
                            key={problem}
                            className="flex items-start gap-2 text-sm text-warning-strong"
                          >
                            <TriangleAlert
                              className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                              strokeWidth={1.5}
                            />
                            {problem}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Per-article SEO</CardTitle>
          </CardHeader>
          <CardContent>
            {posts.loading ? (
              <LoadingRows rows={4} />
            ) : posts.error || !posts.data ? (
              <ErrorState message={posts.error ?? "No data."} onRetry={posts.reload} />
            ) : posts.data.items.length === 0 ? (
              <EmptyState
                title="No articles yet"
                description="SEO fields appear once you write an article."
              />
            ) : (
              <>
              <SeoTable
                posts={posts.data.items}
                onSaved={() => {
                  report("SEO fields saved.");
                  posts.reload();
                  issues.reload();
                }}
              />
              {(posts.data.meta?.totalPages ?? 1) > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm text-muted">
                  <span>
                    Page {postsPage} of {posts.data.meta?.totalPages} · {posts.data.meta?.total}{" "}
                    articles
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={postsPage <= 1}
                      onClick={() => setPostsPage((page) => page - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={postsPage >= (posts.data.meta?.totalPages ?? 1)}
                      onClick={() => setPostsPage((page) => page + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              </>
            )}
          </CardContent>
        </Card>

        <RedirectsCard
          redirects={redirects}
          onChanged={(message) => {
            report(message);
            redirects.reload();
          }}
          onError={reportError}
        />

        <Card>
          <CardHeader>
            <CardTitle>Sitemap &amp; robots</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted">
              Generated from published content at request time. Admin routes are disallowed in
              robots.txt.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={`${SITE_URL}/sitemap.xml`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 font-medium text-ink hover:bg-surface-subtle"
              >
                {SITE_URL}/sitemap.xml <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
              </a>
              <a
                href={`${SITE_URL}/robots.txt`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 font-medium text-ink hover:bg-surface-subtle"
              >
                {SITE_URL}/robots.txt <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SeoTable({
  posts,
  onSaved,
}: {
  posts: PostListItem[];
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<PostListItem | null>(null);

  return (
    <>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Article</TableHeaderCell>
            <TableHeaderCell>Status</TableHeaderCell>
            <TableHeaderCell>SEO title</TableHeaderCell>
            <TableHeaderCell>Meta description</TableHeaderCell>
            <TableHeaderCell className="text-right">Edit</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {posts.map((post) => (
            <TableRow key={post.id}>
              <TableCell>
                <span className="font-medium text-ink">{post.title}</span>
                <p className="font-mono text-[12px] text-muted">/{post.slug}</p>
              </TableCell>
              <TableCell>
                <StatusBadge status={post.status} />
              </TableCell>
              <TableCell className="max-w-52">
                <span className={cn("block truncate", post.seoTitle ? "text-ink" : "text-warning-strong")}>
                  {post.seoTitle || "Missing — uses title"}
                </span>
              </TableCell>
              <TableCell className="max-w-64">
                <span
                  className={cn(
                    "block truncate",
                    post.metaDescription ? "text-ink" : "text-warning-strong",
                  )}
                >
                  {post.metaDescription || "Missing — uses excerpt"}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit SEO for ${post.title}`}
                    onClick={() => setEditing(post)}
                  >
                    <Pencil className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {editing && (
        <SeoEditDialog
          post={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onSaved();
          }}
        />
      )}
    </>
  );
}

function SeoEditDialog({
  post,
  onClose,
  onSaved,
}: {
  post: PostListItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [seoTitle, setSeoTitle] = useState(post.seoTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(post.metaDescription ?? "");
  const [slug, setSlug] = useState(post.slug);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    try {
      // Fetch fresh version to avoid optimistic-lock conflicts.
      const fresh = await api<Post>(`/admin/posts/${post.id}`);
      await api<Post>(`/admin/posts/${post.id}`, {
        method: "PATCH",
        body: {
          version: fresh.version,
          seoTitle: seoTitle.trim(),
          metaDescription: metaDescription.trim(),
          slug,
        },
      });
      onSaved();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title="Edit SEO" description={post.title}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="quick-seo-title">
            SEO title{" "}
            <span
              className={cn("text-[12px]", seoTitle.length > 60 ? "text-warning-strong" : "text-muted")}
            >
              ({seoTitle.length}/60)
            </span>
          </Label>
          <Input
            id="quick-seo-title"
            value={seoTitle}
            onChange={(event) => setSeoTitle(event.target.value)}
            placeholder={post.title}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-meta-description">
            Meta description{" "}
            <span
              className={cn(
                "text-[12px]",
                metaDescription.length > 160 ? "text-warning-strong" : "text-muted",
              )}
            >
              ({metaDescription.length}/160)
            </span>
          </Label>
          <Input
            id="quick-meta-description"
            value={metaDescription}
            onChange={(event) => setMetaDescription(event.target.value)}
            placeholder="One or two sentences for search results"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-slug">Slug</Label>
          <Input
            id="quick-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            className="font-mono text-[13px]"
          />
          <p className="text-[12px] text-muted">
            Changing the slug automatically creates a redirect from the old URL.
          </p>
        </div>
        {dialogError && (
          <p role="alert" className="rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong">
            {dialogError}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save SEO"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function RedirectsCard({
  redirects,
  onChanged,
  onError,
}: {
  redirects: ReturnType<typeof useAsync<RedirectRule[]>>;
  onChanged: (message: string) => void;
  onError: (err: unknown) => void;
}) {
  const [fromPath, setFromPath] = useState("");
  const [toPath, setToPath] = useState("");
  const [statusCode, setStatusCode] = useState("301");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<RedirectRule | null>(null);

  async function add() {
    setBusy(true);
    try {
      await api("/admin/seo/redirects", {
        method: "POST",
        body: { fromPath: fromPath.trim(), toPath: toPath.trim(), statusCode: Number(statusCode) },
      });
      setFromPath("");
      setToPath("");
      onChanged("Redirect added.");
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Redirects</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="redirect-from">From path</Label>
            <Input
              id="redirect-from"
              value={fromPath}
              onChange={(event) => setFromPath(event.target.value)}
              placeholder="/articles/old-slug"
              required
              className="font-mono text-[13px]"
            />
          </div>
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="redirect-to">To path</Label>
            <Input
              id="redirect-to"
              value={toPath}
              onChange={(event) => setToPath(event.target.value)}
              placeholder="/articles/new-slug"
              required
              className="font-mono text-[13px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="redirect-code">Code</Label>
            <select
              id="redirect-code"
              value={statusCode}
              onChange={(event) => setStatusCode(event.target.value)}
              className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="301">301 permanent</option>
              <option value="302">302 temporary</option>
            </select>
          </div>
          <Button type="submit" disabled={busy}>
            <Plus className="h-4 w-4" strokeWidth={1.5} /> Add
          </Button>
        </form>

        <div className="mt-5">
          {redirects.loading ? (
            <LoadingRows rows={2} />
          ) : redirects.error || !redirects.data ? (
            <ErrorState message={redirects.error ?? "No data."} onRetry={redirects.reload} />
          ) : redirects.data.length === 0 ? (
            <p className="text-sm text-muted">
              No redirects yet. Slug changes create them automatically.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {redirects.data.map((redirect) => (
                <li key={redirect.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">
                    {redirect.fromPath} <span className="text-muted">→</span> {redirect.toPath}
                  </span>
                  <span className="shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">
                    {redirect.statusCode}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-error hover:bg-error-soft hover:text-error"
                    aria-label={`Delete redirect ${redirect.fromPath}`}
                    onClick={() => setDeleting(redirect)}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this redirect?"
        description={
          deleting
            ? `${deleting.fromPath} will no longer redirect to ${deleting.toPath}.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api(`/admin/seo/redirects/${deleting.id}`, { method: "DELETE" });
          onChanged("Redirect deleted.");
        }}
      />
    </Card>
  );
}
