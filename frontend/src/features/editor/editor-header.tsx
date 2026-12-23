"use client";

import {
  Archive,
  CalendarClock,
  Maximize2,
  Save,
  Send,
  Undo2 as UnpublishIcon,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { DraftRecoveryRecord } from "@/features/editor/draft-recovery";
import type { SaveState } from "@/features/editor/editor-types";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { api } from "@/services/api";
import type { Post } from "@/types";

export function EditorHeader({
  post,
  isFeatured,
  saveState,
  saveStatusText,
  saveError,
  notice,
  pendingRecovery,
  onPreview,
  onEnterZen,
  onSave,
  onSchedule,
  onArchive,
  onRunAction,
  onRestoreRecovery,
  onDismissRecovery,
  onReloadFromServer,
}: {
  post: Post;
  isFeatured: boolean;
  saveState: SaveState;
  saveStatusText: string;
  saveError: string | null;
  notice: string | null;
  pendingRecovery: DraftRecoveryRecord | null;
  onPreview: () => void;
  onEnterZen: () => void;
  onSave: () => void;
  onSchedule: () => void;
  onArchive: () => void;
  onRunAction: (label: string, action: (id: string) => Promise<Post>) => Promise<boolean>;
  onRestoreRecovery: () => void;
  onDismissRecovery: () => void;
  onReloadFromServer: () => void;
}) {
  const showRetry = saveState === "error" || saveState === "offline";

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[24px] font-bold tracking-tight text-ink">
          Writing Studio
        </h1>
        <StatusBadge status={post.status} />
        {isFeatured && <Badge variant="warning">Featured</Badge>}
        <span
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-[12px] font-medium",
            saveState === "error" || saveState === "conflict"
              ? "border-error/40 bg-error-soft text-error-strong"
              : saveState === "offline"
                ? "border-warning/40 bg-warning-soft text-warning-strong"
                : saveState === "dirty"
                  ? "border-primary/30 bg-pill text-primary"
                  : saveState === "saving"
                    ? "border-border bg-surface-subtle text-muted"
                    : "border-success/30 bg-success-soft text-success-strong",
          )}
          role="status"
          aria-live="polite"
        >
          {saveStatusText}
          {showRetry && (
            <button
              type="button"
              onClick={onSave}
              className="underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-primary"
            >
              Retry
            </button>
          )}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={onPreview}>
            Preview
          </Button>
          <Button
            variant="outline"
            onClick={onEnterZen}
            title="Zen / focus mode (Ctrl+Shift+F)"
          >
            <Maximize2 className="h-4 w-4" strokeWidth={1.5} /> Zen
          </Button>
          <Button variant="outline" onClick={onSave} disabled={saveState === "saving"}>
            <Save className="h-4 w-4" strokeWidth={1.5} /> Save
          </Button>
          {post.status !== "published" && (
            <Button
              onClick={() =>
                void onRunAction("Article published.", (id) =>
                  api<Post>(`/admin/posts/${id}/publish`, { method: "POST", body: {} }),
                )
              }
            >
              <Send className="h-4 w-4" strokeWidth={1.5} /> Publish
            </Button>
          )}
          {post.status === "published" && (
            <>
              <Link href={`/articles/${post.slug}`} className={buttonClasses("outline", "md")}>
                View live
              </Link>
              <Button
                variant="outline"
                onClick={() =>
                  void onRunAction("Article moved back to draft.", (id) =>
                    api<Post>(`/admin/posts/${id}/unpublish`, { method: "POST", body: {} }),
                  )
                }
              >
                <UnpublishIcon className="h-4 w-4" strokeWidth={1.5} /> Unpublish
              </Button>
            </>
          )}
          {post.status !== "archived" && post.status !== "trashed" && (
            <Button variant="outline" onClick={onSchedule}>
              <CalendarClock className="h-4 w-4" strokeWidth={1.5} /> Schedule
            </Button>
          )}
          {post.status !== "archived" && post.status !== "trashed" && (
            <Button variant="ghost" onClick={onArchive}>
              <Archive className="h-4 w-4" strokeWidth={1.5} /> Archive
            </Button>
          )}
          {(post.status === "archived" || post.status === "trashed") && (
            <Button
              variant="outline"
              onClick={() =>
                void onRunAction("Article restored as draft.", (id) =>
                  api<Post>(`/admin/posts/${id}/restore`, { method: "POST", body: {} }),
                )
              }
            >
              Restore to draft
            </Button>
          )}
        </div>
      </div>

      {post.scheduledAt && post.status === "scheduled" && (
        <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-strong">
          Scheduled for {formatDateTime(post.scheduledAt)}.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-sm text-success-strong"
        >
          {notice}
        </p>
      )}
      {saveError && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong"
        >
          {saveError}
        </p>
      )}
      {pendingRecovery && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-pill/60 px-3 py-2 text-sm text-ink"
        >
          <span className="min-w-0">
            <strong>Unsaved local draft found</strong>
            {pendingRecovery.title ? (
              <>
                {" "}
                (“<span className="font-medium">{pendingRecovery.title}</span>”)
              </>
            ) : null}{" "}
            from {formatDateTime(new Date(pendingRecovery.savedAt).toISOString())}. Restoring
            saves through the normal version check.
          </span>
          <span className="ml-auto flex shrink-0 gap-2">
            <Button size="sm" onClick={onRestoreRecovery}>
              Restore
            </Button>
            <Button size="sm" variant="outline" onClick={onDismissRecovery}>
              Discard
            </Button>
          </span>
        </div>
      )}
      {saveState === "conflict" && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-strong"
        >
          <span>
            This article was changed elsewhere (version conflict). Reload to get the latest version
            — unsaved local changes will be lost.
          </span>
          <Button size="sm" variant="outline" onClick={onReloadFromServer}>
            Reload latest
          </Button>
        </div>
      )}
    </>
  );
}
