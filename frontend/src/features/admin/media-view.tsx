"use client";

import { Check, Copy, FolderPlus, LayoutGrid, List, Pencil, Trash2, Upload } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { ErrorState, LoadingRows, PageHeading } from "@/components/admin/page-heading";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SafeImage } from "@/components/ui/safe-image";
import { useAsync } from "@/hooks/use-async";
import { formatBytes, formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ApiError, api, apiList, queryString } from "@/services/api";
import type { MediaAsset, MediaFolder } from "@/types";

const selectClasses =
  "h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

export default function MediaLibraryView() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [folderId, setFolderId] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolder, setEditingFolder] = useState<MediaFolder | null>(null);
  const [folderName, setFolderName] = useState("");
  const [deletingFolder, setDeletingFolder] = useState<MediaFolder | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const folders = useAsync(() => api<MediaFolder[]>("/admin/media/folders"));
  const media = useAsync(
    () =>
      apiList<MediaAsset>(
        `/admin/media${queryString({ search: appliedSearch, folderId, page, pageSize: 24 })}`,
      ),
    [appliedSearch, folderId, page],
  );

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setActionError(null);
    setNotice(null);
    let done = 0;
    for (const file of list) {
      setUploading(`Uploading ${file.name} (${done + 1}/${list.length})…`);
      try {
        const form = new FormData();
        form.append("file", file);
        if (folderId && folderId !== "root") form.append("folderId", folderId);
        await api<MediaAsset>("/admin/media/upload", { method: "POST", formData: form });
        done += 1;
      } catch (err) {
        setActionError(`${file.name}: ${err instanceof Error ? err.message : "upload failed"}`);
      }
    }
    setUploading(null);
    if (done > 0) {
      setNotice(`${done} file${done === 1 ? "" : "s"} uploaded.`);
      media.reload();
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragOver(false);
    void uploadFiles(event.dataTransfer.files);
  }

  const selectedFolder = (folders.data ?? []).find((folder) => folder.id === folderId) ?? null;

  async function createFolder() {
    const name = newFolderName.trim();
    if (!name || folderBusy) return;
    setFolderBusy(true);
    try {
      await api<MediaFolder>("/admin/media/folders", { method: "POST", body: { name } });
      setNewFolderName("");
      setFolderDialogOpen(false);
      folders.reload();
      setNotice(`Folder “${name}” created.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not create folder.");
    } finally {
      setFolderBusy(false);
    }
  }

  async function renameFolder() {
    const name = folderName.trim();
    if (!editingFolder || !name || folderBusy) return;
    setFolderBusy(true);
    setActionError(null);
    try {
      await api<MediaFolder>(`/admin/media/folders/${editingFolder.id}`, {
        method: "PATCH",
        body: { name },
      });
      setEditingFolder(null);
      folders.reload();
      setNotice(`Folder renamed to “${name}”.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not rename folder.");
    } finally {
      setFolderBusy(false);
    }
  }

  async function deleteFolder() {
    if (!deletingFolder) return;
    await api(`/admin/media/folders/${deletingFolder.id}`, { method: "DELETE" });
    if (folderId === deletingFolder.id) {
      setFolderId("");
      setPage(1);
    }
    setNotice(
      `Folder “${deletingFolder.name}” deleted. Its files moved to the library root.`,
    );
    folders.reload();
    media.reload();
  }

  return (
    <div>
      <PageHeading
        title="Media Library"
        description="Images and files used across DEVNOTES."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setFolderDialogOpen(true)}>
              <FolderPlus className="h-4 w-4" strokeWidth={1.5} /> New folder
            </Button>
            <Button onClick={() => fileRef.current?.click()} disabled={uploading !== null}>
              <Upload className="h-4 w-4" strokeWidth={1.5} /> Upload
            </Button>
          </div>
        }
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={cn(
          "mt-6 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
          dragOver ? "border-primary bg-pill/50" : "border-border bg-surface",
        )}
      >
        <Upload className="mx-auto h-6 w-6 text-muted" strokeWidth={1.5} />
        <p className="mt-2 text-sm font-medium text-ink">
          Drag &amp; drop files here, or{" "}
          <button
            type="button"
            className="text-primary underline underline-offset-2"
            onClick={() => fileRef.current?.click()}
          >
            browse
          </button>
        </p>
        <p className="mt-1 text-[13px] text-muted">
          {selectedFolder
            ? `Uploads go into “${selectedFolder.name}”.`
            : "Uploads go to the library root. Select a folder below to upload into it."}{" "}
          JPEG, PNG, WebP, GIF or PDF, up to 10 MB each. SVG uploads are blocked for security.
        </p>
        {uploading && (
          <p role="status" className="mt-2 text-sm text-primary">
            {uploading}
          </p>
        )}
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
          className="hidden"
          aria-label="Upload media files"
          onChange={(event) => {
            if (event.target.files) void uploadFiles(event.target.files);
            event.target.value = "";
          }}
        />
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

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <form
          className="flex flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setAppliedSearch(search.trim());
          }}
        >
          <label htmlFor="media-search" className="sr-only">
            Search media
          </label>
          <Input
            id="media-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search filename or alt text…"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <div className="flex items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="media-folder" className="text-[12px] text-muted">
              Folder
            </Label>
            <select
              id="media-folder"
              value={folderId}
              onChange={(event) => {
                setFolderId(event.target.value);
                setPage(1);
              }}
              className={selectClasses}
            >
              <option value="">All folders</option>
              <option value="root">Library root</option>
              {(folders.data ?? []).map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
          {selectedFolder && (
            <div className="flex gap-1 pb-0.5">
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Rename folder ${selectedFolder.name}`}
                title="Rename folder"
                onClick={() => {
                  setEditingFolder(selectedFolder);
                  setFolderName(selectedFolder.name);
                }}
              >
                <Pencil className="h-4 w-4" strokeWidth={1.5} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-error hover:bg-error-soft hover:text-error"
                aria-label={`Delete folder ${selectedFolder.name}`}
                title="Delete folder"
                onClick={() => setDeletingFolder(selectedFolder)}
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </div>
          )}
          <div className="flex rounded-lg border border-border" role="group" aria-label="View mode">
            <button
              type="button"
              aria-pressed={view === "grid"}
              aria-label="Grid view"
              onClick={() => setView("grid")}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-l-lg",
                view === "grid" ? "bg-pill text-primary" : "text-muted hover:text-ink",
              )}
            >
              <LayoutGrid className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              aria-pressed={view === "list"}
              aria-label="List view"
              onClick={() => setView("list")}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-r-lg",
                view === "list" ? "bg-pill text-primary" : "text-muted hover:text-ink",
              )}
            >
              <List className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5">
        {media.loading ? (
          <LoadingRows rows={4} />
        ) : media.error || !media.data ? (
          <ErrorState message={media.error ?? "No data returned."} onRetry={media.reload} />
        ) : media.data.items.length === 0 ? (
          <EmptyState
            title="No media here"
            description="Upload your first image using the dropzone above."
          />
        ) : view === "grid" ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {media.data.items.map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  onClick={() => setSelected(asset)}
                  className="block w-full overflow-hidden rounded-xl border border-border bg-surface text-left transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={`Inspect ${asset.originalName}`}
                >
                  {asset.mimeType.startsWith("image/") ? (
                    <SafeImage
                      src={asset.url}
                      alt={asset.altText ?? ""}
                      className="aspect-square w-full"
                    />
                  ) : (
                    <span className="flex aspect-square items-center justify-center bg-surface-subtle font-mono text-[12px] text-muted">
                      {asset.mimeType}
                    </span>
                  )}
                  <span className="block truncate px-3 pt-2 text-[13px] font-medium text-ink">
                    {asset.originalName}
                  </span>
                  <span className="block px-3 pb-2.5 text-[12px] text-muted">
                    {formatBytes(asset.sizeBytes)} · used {asset.usageCount}×
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {media.data.items.map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  onClick={() => setSelected(asset)}
                  className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-surface-subtle/50 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {asset.mimeType.startsWith("image/") ? (
                    <SafeImage src={asset.url} alt="" className="h-11 w-11 shrink-0 rounded-lg" />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-subtle font-mono text-[10px] text-muted">
                      FILE
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">
                      {asset.originalName}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      {asset.altText || "No alt text"}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-[13px] text-muted sm:inline">
                    {formatBytes(asset.sizeBytes)}
                  </span>
                  <span className="hidden shrink-0 text-[13px] text-muted md:inline">
                    {formatDate(asset.createdAt)}
                  </span>
                  <span className="shrink-0 text-[13px] text-muted">used {asset.usageCount}×</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {media.data && (media.data.meta?.totalPages ?? 1) > 1 && (
          <div className="mt-6 flex items-center justify-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous page
            </Button>
            <span className="text-sm text-muted">
              Page {page} of {media.data.meta?.totalPages ?? 1}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= (media.data.meta?.totalPages ?? 1)}
              onClick={() => setPage(page + 1)}
            >
              Next page
            </Button>
          </div>
        )}
      </div>

      <Dialog open={folderDialogOpen} onClose={() => setFolderDialogOpen(false)} title="New folder">
        <div className="space-y-1.5">
          <Label htmlFor="folder-name">Folder name</Label>
          <Input
            id="folder-name"
            value={newFolderName}
            onChange={(event) => setNewFolderName(event.target.value)}
            placeholder="e.g. Article covers"
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setFolderDialogOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void createFolder()} disabled={!newFolderName.trim() || folderBusy}>
            Create folder
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={editingFolder !== null}
        onClose={() => setEditingFolder(null)}
        title="Rename folder"
      >
        <div className="space-y-1.5">
          <Label htmlFor="rename-folder-name">Folder name</Label>
          <Input
            id="rename-folder-name"
            value={folderName}
            onChange={(event) => setFolderName(event.target.value)}
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setEditingFolder(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => void renameFolder()}
            disabled={!folderName.trim() || folderBusy}
          >
            {folderBusy ? "Saving…" : "Rename folder"}
          </Button>
        </div>
      </Dialog>

      <ConfirmDialog
        open={deletingFolder !== null}
        onClose={() => setDeletingFolder(null)}
        title="Delete this folder?"
        description={
          deletingFolder
            ? `“${deletingFolder.name}” will be deleted. Its files move to the library root and child folders move up one level; no files are deleted.`
            : undefined
        }
        confirmLabel="Delete folder"
        destructive
        onConfirm={deleteFolder}
      />

      {selected && (
        <MediaInspector
          asset={selected}
          folders={folders.data ?? []}
          onClose={() => setSelected(null)}
          onChanged={() => {
            media.reload();
          }}
          onDeleted={() => {
            setSelected(null);
            setNotice("Media deleted.");
            media.reload();
          }}
        />
      )}
    </div>
  );
}

function MediaInspector({
  asset,
  folders,
  onClose,
  onChanged,
  onDeleted,
}: {
  asset: MediaAsset;
  folders: MediaFolder[];
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [altText, setAltText] = useState(asset.altText ?? "");
  const [folderId, setFolderId] = useState(asset.folderId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [forceDelete, setForceDelete] = useState<number | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/media/${asset.id}`, {
        method: "PATCH",
        body: { altText, folderId: folderId || null },
      });
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  async function doDelete(force: boolean) {
    await api(`/admin/media/${asset.id}${force ? "?force=true" : ""}`, { method: "DELETE" });
    onDeleted();
  }

  async function attemptDelete() {
    setError(null);
    try {
      await doDelete(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const details = err.details as { usageCount?: number } | undefined;
        setForceDelete(details?.usageCount ?? asset.usageCount);
      } else {
        setError(err instanceof Error ? err.message : "Delete failed.");
      }
    }
  }

  return (
    <>
      <Dialog open onClose={onClose} title="Media details" className="max-w-lg">
        {asset.mimeType.startsWith("image/") && (
          <SafeImage
            src={asset.url}
            alt={asset.altText ?? ""}
            className="max-h-64 w-full rounded-xl border border-border object-contain bg-surface-subtle"
          />
        )}
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Filename</dt>
          <dd className="truncate font-medium text-ink">{asset.originalName}</dd>
          <dt className="text-muted">Size</dt>
          <dd className="text-ink">{formatBytes(asset.sizeBytes)}</dd>
          <dt className="text-muted">Dimensions</dt>
          <dd className="text-ink">
            {asset.width && asset.height ? `${asset.width} × ${asset.height}` : "—"}
          </dd>
          <dt className="text-muted">Type</dt>
          <dd className="text-ink">{asset.mimeType}</dd>
          <dt className="text-muted">Uploaded</dt>
          <dd className="text-ink">{formatDate(asset.createdAt)}</dd>
          <dt className="text-muted">Used in</dt>
          <dd className="text-ink">
            {asset.usageCount} place{asset.usageCount === 1 ? "" : "s"}
          </dd>
        </dl>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="media-alt">Alt text</Label>
          <Input
            id="media-alt"
            value={altText}
            onChange={(event) => setAltText(event.target.value)}
            placeholder="Describe the image for screen readers and SEO"
          />
        </div>
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="media-move-folder">Folder</Label>
          <select
            id="media-move-folder"
            value={folderId}
            onChange={(event) => setFolderId(event.target.value)}
            className={cn(selectClasses, "w-full")}
          >
            <option value="">Library root</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(asset.url);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              } catch {
                setError("Could not copy the URL.");
              }
            }}
          >
            {copied ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" strokeWidth={1.5} />
            )}
            {copied ? "Copied" : "Copy URL"}
          </Button>
          <Button
            variant="ghost"
            className="text-error hover:bg-error-soft hover:text-error"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.5} /> Delete
          </Button>
          <span className="ml-auto flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </span>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this media?"
        description={
          asset.usageCount > 0
            ? `This file is used in ${asset.usageCount} place(s). Deleting may break those articles.`
            : "This file is not used anywhere. It will be permanently deleted."
        }
        confirmLabel="Delete"
        destructive
        onConfirm={attemptDelete}
      />
      <ConfirmDialog
        open={forceDelete !== null}
        onClose={() => setForceDelete(null)}
        title="Media is in use"
        description={`The server reports this file is referenced ${forceDelete ?? 0} time(s). Force-delete anyway? Articles using it will show a broken image.`}
        confirmLabel="Force delete"
        destructive
        onConfirm={() => doDelete(true)}
      />
    </>
  );
}
