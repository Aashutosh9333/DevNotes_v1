"use client";

import { ContentRenderer } from "@/components/content/renderer";
import { MediaPicker } from "@/components/media/media-picker";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SafeImage } from "@/components/ui/safe-image";
import type { EditorFormState } from "@/features/editor/editor-types";
import { cn } from "@/lib/cn";
import type { EmbedProvider } from "@/lib/embed";
import type { MediaAsset, TiptapNode } from "@/types";

export function EditorDialogs({
  form,
  contentSnapshot,
  embedDialog,
  embedUrl,
  embedTitle,
  embedError,
  onChangeEmbedDialog,
  onChangeEmbedUrl,
  onChangeEmbedTitle,
  onClearEmbedError,
  onSubmitEmbed,
  pickerMode,
  onClosePicker,
  onSelectMedia,
  previewOpen,
  onClosePreview,
  scheduleOpen,
  scheduleAt,
  onChangeScheduleAt,
  onCloseSchedule,
  onConfirmSchedule,
  archiveConfirm,
  onCloseArchive,
  onConfirmArchive,
}: {
  form: EditorFormState;
  contentSnapshot: TiptapNode | null;
  embedDialog: EmbedProvider | null;
  embedUrl: string;
  embedTitle: string;
  embedError: string | null;
  onChangeEmbedDialog: (provider: EmbedProvider | null) => void;
  onChangeEmbedUrl: (url: string) => void;
  onChangeEmbedTitle: (title: string) => void;
  onClearEmbedError: () => void;
  onSubmitEmbed: () => void;
  pickerMode: "insert" | "cover" | null;
  onClosePicker: () => void;
  onSelectMedia: (asset: MediaAsset) => void;
  previewOpen: boolean;
  onClosePreview: () => void;
  scheduleOpen: boolean;
  scheduleAt: string;
  onChangeScheduleAt: (value: string) => void;
  onCloseSchedule: () => void;
  onConfirmSchedule: () => void;
  archiveConfirm: boolean;
  onCloseArchive: () => void;
  onConfirmArchive: () => void;
}) {
  return (
    <>
      <Dialog
        open={embedDialog !== null}
        onClose={() => onChangeEmbedDialog(null)}
        title="Insert embed"
        description="Only YouTube and CodePen URLs are accepted. The article stores the provider and id, never the raw URL."
      >
        <div className="flex gap-1" role="tablist" aria-label="Embed provider">
          {(["youtube", "codepen"] as EmbedProvider[]).map((provider) => (
            <button
              key={provider}
              type="button"
              role="tab"
              aria-selected={embedDialog === provider}
              onClick={() => {
                onChangeEmbedDialog(provider);
                onClearEmbedError();
              }}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary",
                embedDialog === provider
                  ? "bg-pill text-primary"
                  : "text-muted hover:bg-surface-subtle hover:text-ink",
              )}
            >
              {provider === "youtube" ? "YouTube" : "CodePen"}
            </button>
          ))}
        </div>
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="embed-url">
            {embedDialog === "codepen" ? "CodePen URL" : "YouTube URL"}
          </Label>
          <Input
            id="embed-url"
            type="url"
            value={embedUrl}
            autoFocus
            onChange={(event) => {
              onChangeEmbedUrl(event.target.value);
              onClearEmbedError();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSubmitEmbed();
              }
            }}
            placeholder={
              embedDialog === "codepen"
                ? "https://codepen.io/<user>/pen/<id>"
                : "https://www.youtube.com/watch?v=…"
            }
          />
        </div>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="embed-title">Title (optional)</Label>
          <Input
            id="embed-title"
            value={embedTitle}
            onChange={(event) => onChangeEmbedTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSubmitEmbed();
              }
            }}
            placeholder="Shown as the caption and iframe title"
          />
        </div>
        {embedError && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong"
          >
            {embedError}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => onChangeEmbedDialog(null)}>
            Cancel
          </Button>
          <Button disabled={!embedUrl.trim()} onClick={onSubmitEmbed}>
            Insert embed
          </Button>
        </div>
      </Dialog>

      <MediaPicker
        open={pickerMode !== null}
        onClose={onClosePicker}
        title={pickerMode === "cover" ? "Choose cover image" : "Insert image"}
        onSelect={onSelectMedia}
      />

      <Dialog
        open={previewOpen}
        onClose={onClosePreview}
        title="Preview"
        className="max-w-[800px]"
      >
        <div className="max-h-[70vh] overflow-y-auto pr-1">
          <h2 className="font-display text-[34px] leading-tight font-bold tracking-tight text-ink sm:text-[42px]">
            {form.title || "Untitled article"}
          </h2>
          {form.excerpt && <p className="mt-3 text-lg leading-8 text-muted">{form.excerpt}</p>}
          {form.coverMedia && (
            <figure className="mt-8">
              <SafeImage
                src={form.coverMedia.url}
                alt={form.coverMedia.altText ?? ""}
                width={form.coverMedia.width ?? undefined}
                height={form.coverMedia.height ?? undefined}
                className="w-full rounded-2xl border border-border"
              />
              {form.coverMedia.altText && (
                <figcaption className="mt-2 text-center text-[13px] text-muted">
                  {form.coverMedia.altText}
                </figcaption>
              )}
            </figure>
          )}
          <div className="mt-4">
            <ContentRenderer doc={contentSnapshot} />
          </div>
        </div>
      </Dialog>

      <Dialog
        open={scheduleOpen}
        onClose={onCloseSchedule}
        title="Schedule article"
        description="The article becomes public at the chosen time."
      >
        <div className="space-y-1.5">
          <Label htmlFor="schedule-at">Publish at</Label>
          <Input
            id="schedule-at"
            type="datetime-local"
            value={scheduleAt}
            onChange={(event) => onChangeScheduleAt(event.target.value)}
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onCloseSchedule}>
            Cancel
          </Button>
          <Button disabled={!scheduleAt} onClick={onConfirmSchedule}>
            Schedule
          </Button>
        </div>
      </Dialog>

      <ConfirmDialog
        open={archiveConfirm}
        onClose={onCloseArchive}
        title="Archive this article?"
        description="Archived articles are hidden from the public site. You can restore it to a draft later."
        confirmLabel="Archive"
        onConfirm={onConfirmArchive}
      />
    </>
  );
}
