"use client";

import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SafeImage } from "@/components/ui/safe-image";
import { Skeleton } from "@/components/ui/skeleton";
import { useAsync } from "@/hooks/use-async";
import { api, apiList, queryString } from "@/services/api";
import type { MediaAsset } from "@/types";

/** Reusable image picker: browse the library or upload, then select. */
export function MediaPicker({
  open,
  onClose,
  onSelect,
  title = "Choose an image",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAsset) => void;
  title?: string;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, loading, error } = useAsync(
    () =>
      open
        ? apiList<MediaAsset>(
            `/admin/media${queryString({ type: "image", search: debouncedSearch, pageSize: 60 })}`,
          ).then((result) => result.items)
        : Promise.resolve([] as MediaAsset[]),
    [open, debouncedSearch],
  );
  const items = data ?? [];

  async function upload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api<MediaAsset>("/admin/media/upload", {
        method: "POST",
        formData: form,
      });
      onSelect(asset);
      onClose();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} className="max-w-2xl">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search media…"
          aria-label="Search media"
        />
        <Button
          variant="outline"
          className="shrink-0"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="h-4 w-4" strokeWidth={1.5} />
          {uploading ? "Uploading…" : "Upload"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Upload image"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />
      </div>

      {(error || uploadError) && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong"
        >
          {uploadError ?? error}
        </p>
      )}

      {loading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label="Loading media">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No images yet"
          description="Upload an image to use it here, or add media from the Media Library."
        />
      ) : (
        <ul className="grid max-h-[50vh] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-4">
          {items.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(asset);
                  onClose();
                }}
                className="group block w-full overflow-hidden rounded-lg border border-border text-left focus-visible:outline-2 focus-visible:outline-primary"
                aria-label={`Select ${asset.altText || asset.originalName}`}
              >
                <SafeImage
                  src={asset.url}
                  alt={asset.altText ?? ""}
                  className="aspect-square w-full"
                />
                <span className="block truncate px-2 py-1.5 text-[12px] text-muted group-hover:text-ink">
                  {asset.originalName}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
