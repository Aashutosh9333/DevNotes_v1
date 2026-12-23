"use client";

import { ImagePlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SafeImage } from "@/components/ui/safe-image";
import { Textarea } from "@/components/ui/textarea";
import type { SeoAuditItem } from "@/features/editor/derived";
import type { EditorFormState } from "@/features/editor/editor-types";
import { SeoAuditPanel } from "@/features/editor/outline-panel";
import { useAsync } from "@/hooks/use-async";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { api } from "@/services/api";
import type { Category, Revision, Tag } from "@/types";

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

export function EditorSettingsPanel({
  prefix,
  form,
  onChangeForm,
  flatCategories,
  tags,
  onPickCover,
  onCreateTag,
}: {
  prefix: string;
  form: EditorFormState;
  onChangeForm: (next: EditorFormState) => void;
  flatCategories: { category: Category; depth: number }[];
  tags: Tag[];
  onPickCover: () => void;
  onCreateTag: (name: string) => Promise<boolean>;
}) {
  const [newTagName, setNewTagName] = useState("");

  async function handleAddTag() {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const ok = await onCreateTag(trimmed);
    if (ok) setNewTagName("");
  }

  return (
    <section
      className="rounded-xl border border-border bg-surface p-5"
      aria-label="Article settings"
    >
      <h2 className="font-display text-base font-semibold text-ink">Article settings</h2>

      <div className="mt-4 space-y-1.5">
        <Label htmlFor={`${prefix}post-excerpt`}>Excerpt</Label>
        <Textarea
          id={`${prefix}post-excerpt`}
          value={form.excerpt}
          onChange={(event) => onChangeForm({ ...form, excerpt: event.target.value })}
          placeholder="One or two sentences shown in cards and search results."
          className="min-h-20"
        />
      </div>

      <div className="mt-4">
        <Label className="block">Cover image</Label>
        {form.coverMedia ? (
          <div className="mt-1.5">
            <SafeImage
              src={form.coverMedia.url}
              alt={form.coverMedia.altText ?? ""}
              className="aspect-[16/9] w-full rounded-lg border border-border"
            />
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" onClick={onPickCover}>
                Change
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onChangeForm({ ...form, coverMediaId: null, coverMedia: null })}
              >
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" className="mt-1.5" onClick={onPickCover}>
            <ImagePlus className="h-4 w-4" strokeWidth={1.5} /> Choose cover
          </Button>
        )}
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={form.isFeatured}
          onChange={(event) => onChangeForm({ ...form, isFeatured: event.target.checked })}
          className="h-4 w-4 accent-[var(--primary)]"
        />
        Featured article
      </label>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-ink">Categories</legend>
        {flatCategories.length === 0 ? (
          <p className="mt-1 text-sm text-muted">
            No categories yet — create them in{" "}
            <Link href="/admin/taxonomy" className="text-primary hover:underline">
              Categories &amp; Tags
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
            {flatCategories.map(({ category, depth }) => (
              <li key={category.id} style={{ paddingLeft: depth * 16 }}>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={form.categoryIds.includes(category.id)}
                    onChange={() =>
                      onChangeForm({
                        ...form,
                        categoryIds: toggleId(form.categoryIds, category.id),
                      })
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  {category.name}
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-ink">Tags</legend>
        {tags.length > 0 && (
          <ul className="mt-2 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
            {tags.map((tag) => {
              const selected = form.tagIds.includes(tag.id);
              return (
                <li key={tag.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChangeForm({ ...form, tagIds: toggleId(form.tagIds, tag.id) })
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors",
                      selected
                        ? "border-primary bg-pill text-primary"
                        : "border-border text-muted hover:text-ink",
                    )}
                  >
                    {tag.name}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-2 flex gap-2">
          <label htmlFor={`${prefix}new-tag`} className="sr-only">
            New tag name
          </label>
          <Input
            id={`${prefix}new-tag`}
            value={newTagName}
            onChange={(event) => setNewTagName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void handleAddTag();
              }
            }}
            placeholder="New tag…"
            className="h-9"
          />
          <Button size="sm" variant="outline" onClick={() => void handleAddTag()}>
            Add
          </Button>
        </div>
      </fieldset>
    </section>
  );
}

export function EditorSeoPanel({
  prefix,
  form,
  debouncedForm,
  auditItems,
  onChangeForm,
}: {
  prefix: string;
  form: EditorFormState;
  debouncedForm: EditorFormState;
  auditItems: SeoAuditItem[];
  onChangeForm: (next: EditorFormState) => void;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5" aria-label="SEO settings">
      <h2 className="font-display text-base font-semibold text-ink">SEO</h2>
      <div className="mt-4 space-y-1.5">
        <Label htmlFor={`${prefix}seo-title`}>
          SEO title{" "}
          <span
            className={cn(
              "text-[12px]",
              debouncedForm.seoTitle.length > 60 ? "text-warning" : "text-muted",
            )}
          >
            ({debouncedForm.seoTitle.length}/60)
          </span>
        </Label>
        <Input
          id={`${prefix}seo-title`}
          value={form.seoTitle}
          onChange={(event) => onChangeForm({ ...form, seoTitle: event.target.value })}
          placeholder={form.title || "Defaults to the article title"}
        />
      </div>
      <div className="mt-4 space-y-1.5">
        <Label htmlFor={`${prefix}meta-description`}>
          Meta description{" "}
          <span
            className={cn(
              "text-[12px]",
              debouncedForm.metaDescription.length > 160 ? "text-warning" : "text-muted",
            )}
          >
            ({debouncedForm.metaDescription.length}/160)
          </span>
        </Label>
        <Textarea
          id={`${prefix}meta-description`}
          value={form.metaDescription}
          onChange={(event) => onChangeForm({ ...form, metaDescription: event.target.value })}
          placeholder="Defaults to the excerpt."
          className="min-h-20"
        />
      </div>
      <div className="mt-4 space-y-1.5">
        <Label htmlFor={`${prefix}canonical-url`}>Canonical URL</Label>
        <Input
          id={`${prefix}canonical-url`}
          type="url"
          value={form.canonicalUrl}
          onChange={(event) => onChangeForm({ ...form, canonicalUrl: event.target.value })}
          placeholder="Defaults to this article's URL"
        />
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={form.robotsIndex}
          onChange={(event) => onChangeForm({ ...form, robotsIndex: event.target.checked })}
          className="h-4 w-4 accent-[var(--primary)]"
        />
        Allow search engines to index
      </label>
      <label className="mt-2 flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={form.robotsFollow}
          onChange={(event) => onChangeForm({ ...form, robotsFollow: event.target.checked })}
          className="h-4 w-4 accent-[var(--primary)]"
        />
        Allow following links
      </label>
      <SeoAuditPanel items={auditItems} />
    </section>
  );
}

export function RevisionsPanel({ postId, onRestored }: { postId: string; onRestored: () => void }) {
  const { data, loading, error, reload } = useAsync(
    () => api<Revision[]>(`/admin/posts/${postId}/revisions`),
    [postId],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  return (
    <section className="rounded-xl border border-border bg-surface p-5" aria-label="Revisions">
      <h2 className="font-display text-base font-semibold text-ink">Revisions</h2>
      {restoreError && (
        <p role="alert" className="mt-2 text-sm text-error">
          {restoreError}
        </p>
      )}
      {loading ? (
        <p className="mt-2 text-sm text-muted">Loading…</p>
      ) : error ? (
        <p className="mt-2 text-sm text-error">{error}</p>
      ) : !data || data.length === 0 ? (
        <p className="mt-2 text-sm text-muted">A revision is saved each time you publish.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {data.map((revision) => (
            <li key={revision.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate text-ink">{revision.title}</span>
                <span className="text-[12px] text-muted">
                  v{revision.version} · {formatDateTime(revision.createdAt)}
                </span>
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === revision.id}
                onClick={async () => {
                  setBusy(revision.id);
                  setRestoreError(null);
                  try {
                    await api(`/admin/posts/${postId}/revisions/${revision.id}/restore`, {
                      method: "POST",
                      body: {},
                    });
                    onRestored();
                    reload();
                  } catch (err) {
                    setRestoreError(
                      err instanceof Error ? err.message : "Could not restore this revision.",
                    );
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
