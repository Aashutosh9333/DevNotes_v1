"use client";

import {
  CalendarClock,
  Eye,
  FileText,
  Images,
  Mail,
  PenLine,
  PencilLine,
  Tags,
} from "lucide-react";
import Link from "next/link";
import { ErrorState, LoadingRows, PageHeading } from "@/components/admin/page-heading";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsync } from "@/hooks/use-async";
import { formatDate, formatDateTime } from "@/lib/format";
import { api } from "@/services/api";
import type { AnalyticsOverview } from "@/types";

export default function AdminDashboardView() {
  const { data, loading, error, reload } = useAsync(() =>
    api<AnalyticsOverview>("/admin/analytics/overview"),
  );

  return (
    <div>
      <PageHeading
        title="Dashboard"
        description="Your publication at a glance — live numbers from the API."
        action={
          <Link href="/admin/editor/new" className={buttonClasses("primary", "md")}>
            <PenLine className="h-4 w-4" strokeWidth={1.5} /> New article
          </Link>
        }
      />

      <div className="mt-6">
        {loading ? (
          <LoadingRows rows={6} />
        ) : error || !data ? (
          <ErrorState message={error ?? "No data returned."} onRetry={reload} />
        ) : (
          <DashboardBody data={data} />
        )}
      </div>
    </div>
  );
}

function DashboardBody({ data }: { data: AnalyticsOverview }) {
  const totals = [
    {
      label: "Published",
      value: data.totals.published,
      icon: FileText,
      href: "/admin/articles?status=published",
    },
    {
      label: "Drafts",
      value: data.totals.drafts,
      icon: PencilLine,
      href: "/admin/articles?status=draft",
    },
    {
      label: "Scheduled",
      value: data.totals.scheduled,
      icon: CalendarClock,
      href: "/admin/articles?status=scheduled",
    },
    { label: "Total views", value: data.totals.views, icon: Eye, href: "/admin/articles?status=published" },
    { label: "Media files", value: data.totals.media, icon: Images, href: "/admin/media" },
    { label: "Subscribers", value: data.totals.subscribers, icon: Mail, href: "/admin/settings" },
  ];
  const maxViews = Math.max(1, ...data.viewsByDay.map((day) => day.views));

  return (
    <div className="space-y-6">
      <section aria-label="Totals" className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {totals.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="rounded-xl border border-border bg-surface p-4 transition-shadow hover:shadow-md"
          >
            <item.icon className="h-5 w-5 text-primary" strokeWidth={1.5} />
            <p className="mt-2 font-display text-2xl font-bold text-ink">{item.value}</p>
            <p className="text-[13px] text-muted">{item.label}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Views by day</CardTitle>
          </CardHeader>
          <CardContent>
            {data.viewsByDay.length === 0 || data.viewsByDay.every((d) => d.views === 0) ? (
              <p className="text-sm text-muted">
                No page views recorded yet. Views appear here once readers open your articles.
              </p>
            ) : (
              <div>
                <div
                  className="flex h-36 items-end gap-1.5"
                  role="img"
                  aria-label="Bar chart of views per day"
                >
                  {data.viewsByDay.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.views} views`}
                      className="min-w-0 flex-1 rounded-t bg-gradient-to-t from-primary to-accent-purple"
                      style={{ height: `${Math.max(3, (day.views / maxViews) * 100)}%` }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-muted">
                  <span>{formatDate(data.viewsByDay[0].date)}</span>
                  <span>{formatDate(data.viewsByDay[data.viewsByDay.length - 1].date)}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Top posts</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topPosts.length === 0 ? (
              <p className="text-sm text-muted">No viewed posts yet.</p>
            ) : (
              <ol className="space-y-2.5">
                {data.topPosts.map((post, index) => (
                  <li key={post.id} className="flex items-center gap-3 text-sm">
                    <span className="w-5 shrink-0 font-display font-bold text-primary">
                      {index + 1}
                    </span>
                    <Link
                      href={`/articles/${post.slug}`}
                      className="min-w-0 flex-1 truncate font-medium text-ink hover:text-primary"
                    >
                      {post.title}
                    </Link>
                    <span className="shrink-0 text-muted">{post.views} views</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Recent posts</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentPosts.length === 0 ? (
              <EmptyState
                title="No articles yet"
                description="Write your first DEVNOTES article."
                action={
                  <Link href="/admin/editor/new" className={buttonClasses("primary", "md")}>
                    <PenLine className="h-4 w-4" strokeWidth={1.5} /> New article
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2.5">
                {data.recentPosts.map((post) => (
                  <li key={post.id} className="flex items-center gap-3 text-sm">
                    <Link
                      href={`/admin/editor/${post.id}`}
                      className="min-w-0 flex-1 truncate font-medium text-ink hover:text-primary"
                    >
                      {post.title}
                    </Link>
                    <StatusBadge status={post.status} />
                    <span className="hidden shrink-0 text-muted sm:inline">
                      {formatDate(post.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <p className="text-sm text-muted">No activity recorded yet.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {data.recentActivity.map((entry) => (
                  <li key={entry.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-ink">
                      {entry.action.replaceAll(".", " · ").replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase())}
                      <span className="text-muted"> · {entry.entityType}</span>
                    </span>
                    <time className="shrink-0 text-[12px] text-muted" dateTime={entry.createdAt}>
                      {formatDateTime(entry.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <section aria-label="Quick actions" className="flex flex-wrap gap-2">
        <Link href="/admin/editor/new" className={buttonClasses("primary", "md")}>
          <PenLine className="h-4 w-4" strokeWidth={1.5} /> Write article
        </Link>
        <Link href="/admin/media" className={buttonClasses("outline", "md")}>
          <Images className="h-4 w-4" strokeWidth={1.5} /> Upload media
        </Link>
        <Link href="/admin/taxonomy" className={buttonClasses("outline", "md")}>
          <Tags className="h-4 w-4" strokeWidth={1.5} /> Manage categories &amp; tags
        </Link>
        <Link href="/admin/articles" className={buttonClasses("outline", "md")}>
          <FileText className="h-4 w-4" strokeWidth={1.5} /> All articles
        </Link>
      </section>
    </div>
  );
}
