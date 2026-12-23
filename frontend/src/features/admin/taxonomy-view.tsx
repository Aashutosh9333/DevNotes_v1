"use client";

import { ChevronDown, ChevronUp, Merge, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ErrorState, LoadingRows, PageHeading } from "@/components/admin/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAsync } from "@/hooks/use-async";
import { cn } from "@/lib/cn";
import { api } from "@/services/api";
import type { Category, Tag } from "@/types";

const selectClasses =
  "h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

interface FlatCategory {
  category: Category;
  depth: number;
  siblings: Category[];
  index: number;
}

function flatten(categories: Category[]): FlatCategory[] {
  const flat: FlatCategory[] = [];
  const walk = (items: Category[], depth: number) => {
    items.forEach((category, index) => {
      flat.push({ category, depth, siblings: items, index });
      if (category.children) walk(category.children, depth + 1);
    });
  };
  walk(categories, 0);
  return flat;
}

export default function TaxonomyView() {
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const categories = useAsync(() => api<Category[]>("/admin/categories"));
  const tags = useAsync(() => api<Tag[]>("/admin/tags"));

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
        title="Categories & Tags"
        description="Organise articles into pillars and topics."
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

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <CategoriesCard
          state={categories}
          onChanged={(message) => {
            report(message);
            categories.reload();
          }}
          onError={reportError}
        />
        <TagsCard
          state={tags}
          onChanged={(message) => {
            report(message);
            tags.reload();
          }}
        />
      </div>
    </div>
  );
}

function CategoriesCard({
  state,
  onChanged,
  onError,
}: {
  state: ReturnType<typeof useAsync<Category[]>>;
  onChanged: (message: string) => void;
  onError: (err: unknown) => void;
}) {
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const flat = flatten(state.data ?? []);

  async function move(entry: FlatCategory, direction: -1 | 1) {
    if (movingId) return;
    const target = entry.index + direction;
    if (target < 0 || target >= entry.siblings.length) return;
    const reordered = [...entry.siblings];
    const [moved] = reordered.splice(entry.index, 1);
    reordered.splice(target, 0, moved);
    setMovingId(entry.category.id);
    try {
      await api("/admin/categories/reorder", {
        method: "PATCH",
        body: {
          items: reordered.map((category, index) => ({
            id: category.id,
            sortOrder: index,
            parentId: category.parentId,
          })),
        },
      });
      onChanged("Category order saved.");
    } catch (err) {
      onError(err);
    } finally {
      setMovingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Categories</CardTitle>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" strokeWidth={1.5} /> New category
        </Button>
      </CardHeader>
      <CardContent>
        {state.loading ? (
          <LoadingRows rows={4} />
        ) : state.error || !state.data ? (
          <ErrorState message={state.error ?? "No data."} onRetry={state.reload} />
        ) : flat.length === 0 ? (
          <EmptyState
            title="No categories yet"
            description="Create pillars like Programming, Engineering and Life Lessons."
          />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {flat.map((entry) => (
              <li
                key={entry.category.id}
                className="flex items-center gap-2 px-3 py-2.5"
                style={{ paddingLeft: 12 + entry.depth * 20 }}
              >
                <span
                  aria-hidden
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.category.color || "var(--primary)" }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">
                    {entry.category.name}
                  </span>
                  <span className="block truncate font-mono text-[12px] text-muted">
                    /{entry.category.slug} · {entry.category.postCount} posts
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${entry.category.name} up`}
                  disabled={entry.index === 0 || movingId !== null}
                  onClick={() => void move(entry, -1)}
                >
                  <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${entry.category.name} down`}
                  disabled={entry.index === entry.siblings.length - 1 || movingId !== null}
                  onClick={() => void move(entry, 1)}
                >
                  <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Edit ${entry.category.name}`}
                  onClick={() => setEditing(entry.category)}
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.5} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-error hover:bg-error-soft hover:text-error"
                  aria-label={`Delete ${entry.category.name}`}
                  onClick={() => setDeleting(entry.category)}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {editing && (
        <CategoryDialog
          category={editing === "new" ? null : editing}
          all={flat.map((entry) => entry.category)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged(editing === "new" ? "Category created." : "Category saved.");
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this category?"
        description={
          deleting
            ? `“${deleting.name}” will be removed. Child categories move to its parent and articles keep their other categories.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api(`/admin/categories/${deleting.id}`, { method: "DELETE" });
          onChanged("Category deleted.");
        }}
      />
    </Card>
  );
}

function CategoryDialog({
  category,
  all,
  onClose,
  onSaved,
}: {
  category: Category | null;
  all: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [parentId, setParentId] = useState(category?.parentId ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [color, setColor] = useState(category?.color ?? "#5665f5");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    const body = {
      name: name.trim(),
      slug: slug.trim() || undefined,
      parentId: parentId || null,
      description: description.trim(),
      color,
    };
    try {
      if (category) {
        await api(`/admin/categories/${category.id}`, { method: "PATCH", body });
      } else {
        await api("/admin/categories", { method: "POST", body });
      }
      onSaved();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={category ? "Edit category" : "New category"}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="category-name">Name</Label>
          <Input
            id="category-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-slug">Slug</Label>
          <Input
            id="category-slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Auto-generated from the name"
            className="font-mono text-[13px]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-parent">Parent category</Label>
          <select
            id="category-parent"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            className={selectClasses}
          >
            <option value="">None (top level)</option>
            {all
              .filter((item) => item.id !== category?.id)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-description">Description</Label>
          <Textarea
            id="category-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-16"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-color">Colour</Label>
          <div className="flex items-center gap-2">
            <input
              id="category-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-surface p-1"
            />
            <Input
              aria-label="Colour hex value"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-32 font-mono text-[13px]"
            />
          </div>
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
          <Button onClick={() => void save()} disabled={busy || !name.trim()}>
            {busy ? "Saving…" : category ? "Save category" : "Create category"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function TagsCard({
  state,
  onChanged,
}: {
  state: ReturnType<typeof useAsync<Tag[]>>;
  onChanged: (message: string) => void;
}) {
  const [editing, setEditing] = useState<Tag | "new" | null>(null);
  const [deleting, setDeleting] = useState<Tag | null>(null);
  const [merging, setMerging] = useState<Tag | null>(null);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Tags</CardTitle>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" strokeWidth={1.5} /> New tag
        </Button>
      </CardHeader>
      <CardContent>
        {state.loading ? (
          <LoadingRows rows={4} />
        ) : state.error || !state.data ? (
          <ErrorState message={state.error ?? "No data."} onRetry={state.reload} />
        ) : state.data.length === 0 ? (
          <EmptyState title="No tags yet" description="Tags help readers find related articles." />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {state.data.map((tag) => (
              <li key={tag.id} className="flex items-center gap-2 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{tag.name}</span>
                  <span className="block truncate font-mono text-[12px] text-muted">
                    /{tag.slug} · {tag.postCount} posts
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Merge ${tag.name} into another tag`}
                  title="Merge into…"
                  onClick={() => setMerging(tag)}
                >
                  <Merge className="h-4 w-4" strokeWidth={1.5} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Edit ${tag.name}`}
                  onClick={() => setEditing(tag)}
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.5} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-error hover:bg-error-soft hover:text-error"
                  aria-label={`Delete ${tag.name}`}
                  onClick={() => setDeleting(tag)}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {editing && (
        <TagDialog
          tag={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged(editing === "new" ? "Tag created." : "Tag saved.");
          }}
        />
      )}
      {merging && (
        <MergeTagDialog
          source={merging}
          tags={(state.data ?? []).filter((tag) => tag.id !== merging.id)}
          onClose={() => setMerging(null)}
          onMerged={() => {
            setMerging(null);
            onChanged(`“${merging.name}” merged.`);
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this tag?"
        description={deleting ? `“${deleting.name}” will be removed from all articles.` : undefined}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api(`/admin/tags/${deleting.id}`, { method: "DELETE" });
          onChanged("Tag deleted.");
        }}
      />
    </Card>
  );
}

function TagDialog({
  tag,
  onClose,
  onSaved,
}: {
  tag: Tag | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(tag?.name ?? "");
  const [slug, setSlug] = useState(tag?.slug ?? "");
  const [description, setDescription] = useState(tag?.description ?? "");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    const body = {
      name: name.trim(),
      slug: slug.trim() || undefined,
      description: description.trim(),
    };
    try {
      if (tag) await api(`/admin/tags/${tag.id}`, { method: "PATCH", body });
      else await api("/admin/tags", { method: "POST", body });
      onSaved();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={tag ? "Edit tag" : "New tag"}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="tag-name">Name</Label>
          <Input id="tag-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tag-slug">Slug</Label>
          <Input
            id="tag-slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Auto-generated from the name"
            className="font-mono text-[13px]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tag-description">Description</Label>
          <Textarea
            id="tag-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-16"
          />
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
          <Button onClick={() => void save()} disabled={busy || !name.trim()}>
            {busy ? "Saving…" : tag ? "Save tag" : "Create tag"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function MergeTagDialog({
  source,
  tags,
  onClose,
  onMerged,
}: {
  source: Tag;
  tags: Tag[];
  onClose: () => void;
  onMerged: () => void;
}) {
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Merge “${source.name}”`}
      description="All articles move to the target tag and this tag is deleted."
    >
      <div className="space-y-1.5">
        <Label htmlFor="merge-target">Merge into</Label>
        <select
          id="merge-target"
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          className={cn(selectClasses)}
        >
          <option value="">Choose target tag…</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name} ({tag.postCount} posts)
            </option>
          ))}
        </select>
      </div>
      {dialogError && (
        <p role="alert" className="rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong">
          {dialogError}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!targetId || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api("/admin/tags/merge", {
                method: "POST",
                body: { sourceId: source.id, targetId },
              });
              onMerged();
            } catch (err) {
              setDialogError(err instanceof Error ? err.message : "Save failed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Merging…" : "Merge tags"}
        </Button>
      </div>
    </Dialog>
  );
}
