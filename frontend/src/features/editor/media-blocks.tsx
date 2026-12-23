"use client";

/**
 * Batch 3 media blocks — image NodeView, safe embed node, and the
 * drag-drop / clipboard-paste upload flow.
 *
 * Node shapes (editor ⇄ renderer lockstep; backend validator lands in
 * Batch 5 and must allow exactly these):
 *
 *   image  attrs { src: string, alt: string|null, title: string|null
 *                  (legacy caption), caption: string|null,
 *                  width: "wide"|"full"|null  (null = default),
 *                  align: "left"|"right"|null (null = center),
 *                  mediaId: string|null }
 *          [legacy docs: { src, alt, title, mediaId } only — the new
 *           attrs default null and render exactly as before]
 *   embed  attrs { provider: "youtube"|"codepen", embedId: string,
 *                  title: string|null }   (see @/lib/embed for the
 *                  embedId shape; never a raw URL)
 *
 * Upload placeholders are widget DECORATIONS, not document nodes: they
 * never appear in editor.getJSON(), so autosave during an upload can
 * never persist a blob:/placeholder URL. The final image node (real
 * src + mediaId) is inserted only after the upload succeeds, which is
 * also what makes post_media sync happen (backend extractMediaIds
 * reads image.attrs.mediaId on save).
 */

import { Decoration, Extension, Node, mergeAttributes, type Editor } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Code2,
  SquarePlay,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { embedLabel, type EmbedProvider } from "@/lib/embed";
import { safeHref } from "@/lib/content";
import { cn } from "@/lib/cn";
import { uploadMedia } from "@/services/api";

export type ImageWidth = "wide" | "full" | null;
export type ImageAlign = "left" | "right" | null;
export type UploadMessage = (message: string, kind: "error" | "info") => void;

/** Text input bound to a node attr: local state while typing, commit on change. */
function useAttrText(value: string | null, commit: (next: string | null) => void) {
  const [local, setLocal] = useState(value ?? "");
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setLocal(value ?? "");
  }, [value]);
  return {
    value: local,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      setLocal(value ?? "");
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      setLocal(event.target.value);
      // Empty-field normalization: blank input stores null, never "".
      commit(event.target.value.trim() ? event.target.value : null);
    },
  };
}

const segBtn = (active: boolean) =>
  cn(
    "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary",
    active ? "bg-pill text-primary" : "text-muted hover:bg-surface-subtle hover:text-ink",
  );

/* ------------------------------------------------------------------ */
/* Image                                                               */
/* ------------------------------------------------------------------ */

function ImageView({ node, updateAttributes, selected, deleteNode }: NodeViewProps) {
  const src = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const alt = (node.attrs.alt as string | null) ?? null;
  const caption = (node.attrs.caption as string | null) ?? null;
  const legacyTitle = (node.attrs.title as string | null) ?? null;
  const width = (node.attrs.width as ImageWidth) ?? null;
  const align = (node.attrs.align as ImageAlign) ?? null;

  const altInput = useAttrText(alt, (next) => updateAttributes({ alt: next }));
  // Caption editor shows the legacy title until edited; the first edit
  // migrates it into `caption` and clears `title` so clearing the
  // caption cannot resurrect the legacy text.
  const captionInput = useAttrText(caption ?? legacyTitle, (next) =>
    updateAttributes({ caption: next, title: null }),
  );

  return (
    <NodeViewWrapper
      className={cn(
        "devnotes-image my-6 flex flex-col",
        align === "left" ? "items-start" : align === "right" ? "items-end" : "items-center",
      )}
    >
      <figure
        className={cn(
          "m-0 max-w-full",
          width === null && align === null && "w-full",
          selected && "rounded-xl outline-2 outline-primary outline-offset-2",
        )}
      >
        {src && safeHref(src) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt ?? ""}
            loading="lazy"
            draggable={false}
            className={cn(
              "max-w-full rounded-xl border border-border",
              width === null && align === null && "w-full",
            )}
          />
        ) : (
          <div className="flex min-h-24 items-center justify-center rounded-xl border border-dashed border-border bg-surface-subtle px-4 text-sm text-muted">
            Image source unavailable
          </div>
        )}
        {(caption ?? legacyTitle) && (
          <figcaption
            className={cn(
              "mt-2 text-[13px] text-muted",
              align === "left" ? "text-left" : align === "right" ? "text-right" : "text-center",
            )}
          >
            {caption ?? legacyTitle}
          </figcaption>
        )}
      </figure>

      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="mt-2 w-full max-w-xl space-y-1.5 rounded-xl border border-border bg-surface p-2.5"
      >
        <div className="flex items-center gap-2">
          <input
            aria-label="Alt text"
            placeholder="Alt text — describe this image"
            {...altInput}
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-[13px] text-ink placeholder:text-muted focus:outline-2 focus:outline-primary"
          />
          {!alt?.trim() && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-soft px-2 py-1 text-[11px] font-semibold text-warning-strong">
              <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
              Alt text missing
            </span>
          )}
        </div>
        <input
          aria-label="Caption (optional)"
          placeholder="Caption (optional)"
          {...captionInput}
          className="h-8 w-full rounded-md border border-border bg-surface px-2 text-[13px] text-ink placeholder:text-muted focus:outline-2 focus:outline-primary"
        />
        <div className="flex flex-wrap items-center gap-1">
          <span className="px-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
            Width
          </span>
          {(
            [
              { value: null, label: "Default" },
              { value: "wide", label: "Wide" },
              { value: "full", label: "Full" },
            ] as { value: ImageWidth; label: string }[]
          ).map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={width === option.value}
              onClick={() => updateAttributes({ width: option.value })}
              className={segBtn(width === option.value)}
            >
              {option.label}
            </button>
          ))}
          <span className="ml-2 px-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
            Align
          </span>
          {(
            [
              { value: "left", label: "Align left", icon: AlignLeft },
              { value: null, label: "Align center", icon: AlignCenter },
              { value: "right", label: "Align right", icon: AlignRight },
            ] as { value: ImageAlign; label: string; icon: typeof AlignLeft }[]
          ).map((option) => (
            <button
              key={option.label}
              type="button"
              title={option.label}
              aria-label={option.label}
              aria-pressed={align === option.value}
              onClick={() => updateAttributes({ align: option.value })}
              className={segBtn(align === option.value)}
            >
              <option.icon className="h-3.5 w-3.5" />
            </button>
          ))}
          <button
            type="button"
            title="Delete image"
            aria-label="Delete image"
            onClick={() => deleteNode()}
            className={cn(segBtn(false), "ml-auto hover:bg-error-soft hover:text-error-strong")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
        {(width === "wide" || width === "full") && (
          <p className="px-1 text-[11px] text-muted">
            {width === "wide" ? "Wide" : "Full"} width applies on the published article; the
            editor keeps it inside the canvas.
          </p>
        )}
      </div>
    </NodeViewWrapper>
  );
}

/** Image node with mediaId/caption/width/align attrs + editor NodeView. */
export const MediaImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-media-id"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.mediaId ? { "data-media-id": attributes.mediaId } : {},
      },
      caption: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-caption"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.caption ? { "data-caption": attributes.caption } : {},
      },
      width: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const value = element.getAttribute("data-width");
          return value === "wide" || value === "full" ? value : null;
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.width === "wide" || attributes.width === "full"
            ? { "data-width": attributes.width }
            : {},
      },
      align: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const value = element.getAttribute("data-align");
          return value === "left" || value === "right" ? value : null;
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.align === "left" || attributes.align === "right"
            ? { "data-align": attributes.align }
            : {},
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
});

/* ------------------------------------------------------------------ */
/* Embed                                                               */
/* ------------------------------------------------------------------ */

function EmbedView({ node, selected, deleteNode }: NodeViewProps) {
  const provider = (node.attrs.provider as EmbedProvider) ?? "youtube";
  const embedId = typeof node.attrs.embedId === "string" ? node.attrs.embedId : "";
  const title = typeof node.attrs.title === "string" ? node.attrs.title : null;
  const Icon = provider === "youtube" ? SquarePlay : Code2;
  return (
    <NodeViewWrapper
      className={cn(
        "devnotes-embed my-6 rounded-xl border border-border bg-surface-subtle",
        selected && "outline-2 outline-primary outline-offset-2",
      )}
    >
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 px-4 text-center"
      >
        <Icon className="h-8 w-8 text-muted" strokeWidth={1.5} aria-hidden />
        <p className="text-sm font-semibold text-ink">{title || embedLabel(provider)}</p>
        <p className="font-mono text-[12px] break-all text-muted">
          {provider} · {embedId}
        </p>
        <p className="text-[12px] text-muted">Preview plays on the published article.</p>
        <button
          type="button"
          onClick={() => deleteNode()}
          className={cn(segBtn(false), "mt-1 hover:bg-error-soft hover:text-error-strong")}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete embed
        </button>
      </div>
    </NodeViewWrapper>
  );
}

export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      provider: {
        default: "youtube",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-provider") ?? "youtube",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-provider": attributes.provider,
        }),
      },
      embedId: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-embed-id") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-embed-id": attributes.embedId,
        }),
      },
      title: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-title"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.title ? { "data-title": attributes.title } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-embed]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-embed": "", class: "devnotes-embed" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedView);
  },
});

/**
 * A block node cannot land inside code/output (text-only) or a heading;
 * nudge the insertion point to just after such a block. Paragraphs are
 * left alone — inserting there splits the paragraph, as expected.
 */
export function normalizeInsertPos(editor: Editor, pos: number): number {
  const clamped = Math.max(0, Math.min(pos, editor.state.doc.content.size));
  const $pos = editor.state.doc.resolve(clamped);
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const type = $pos.node(depth).type.name;
    if (type === "codeBlock" || type === "codeOutput" || type === "heading") {
      return $pos.after(depth);
    }
  }
  return clamped;
}

export function insertEmbed(
  editor: Editor,
  attrs: { provider: EmbedProvider; embedId: string; title: string | null },
): boolean {
  const pos = normalizeInsertPos(editor, editor.state.selection.from);
  const next = editor.state.doc.nodeAt(pos);
  const content: Record<string, unknown>[] = [{ type: "embed", attrs }];
  // Keep a paragraph after the atom when it would end the document (or
  // butt against another atom), so the cursor always has somewhere to go.
  if (!next || next.type.name !== "paragraph") content.push({ type: "paragraph" });
  return editor
    .chain()
    .focus()
    .insertContentAt(pos, content)
    .setTextSelection(pos + 2)
    .run();
}

/* ------------------------------------------------------------------ */
/* Upload placeholders (decorations — never saved)                     */
/* ------------------------------------------------------------------ */

interface UploadPlaceholder {
  id: string;
  pos: number;
  filename: string;
  getPos: (() => number | undefined) | null;
  fillEl: HTMLElement | null;
  statusEl: HTMLElement | null;
}

interface UploadPlaceholderStorage {
  placeholders: UploadPlaceholder[];
}

function placeholderStorage(editor: Editor): UploadPlaceholderStorage | null {
  const storage = (editor.storage as unknown as Record<string, unknown>).uploadPlaceholder as
    | UploadPlaceholderStorage
    | undefined;
  return storage ?? null;
}

let placeholderSeq = 0;

export const UploadPlaceholderExtension = Extension.create({
  name: "uploadPlaceholder",

  addStorage(): UploadPlaceholderStorage {
    return { placeholders: [] };
  },

  // Keep stored positions mapped through edits so a placeholder (and
  // the image that replaces it) stays where the author dropped it.
  // assoc=1: content inserted at the placeholder (the previous image
  // of a multi-file drop) pushes later placeholders after it, which
  // preserves drop order.
  onTransaction({ transaction }) {
    const storage = this.storage as UploadPlaceholderStorage;
    if (!transaction.docChanged) return;
    for (const placeholder of storage.placeholders) {
      placeholder.pos = transaction.mapping.map(placeholder.pos, 1);
    }
  },

  addDecorations() {
    const storage = this.storage as UploadPlaceholderStorage;
    return {
      update: "manual" as const,
      create: ({ state }) =>
        storage.placeholders.map((placeholder) =>
          Decoration.Widget(
            Math.max(0, Math.min(placeholder.pos, state.doc.content.size)),
            (_view, getPos) => {
              placeholder.getPos = getPos;
              const root = document.createElement("div");
              root.contentEditable = "false";
              root.className =
                "devnotes-upload-placeholder my-6 rounded-xl border border-dashed border-border bg-surface-subtle p-4";
              root.setAttribute("role", "status");
              root.setAttribute("aria-label", `Uploading ${placeholder.filename}`);

              const row = document.createElement("div");
              row.className = "flex items-center gap-2.5 text-sm text-muted";
              const spinner = document.createElement("span");
              spinner.className =
                "h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-border border-t-primary";
              spinner.setAttribute("aria-hidden", "true");
              const label = document.createElement("span");
              label.className = "min-w-0 truncate";
              label.textContent = `Uploading ${placeholder.filename}…`;
              const status = document.createElement("span");
              status.className = "ml-auto shrink-0 font-mono text-[12px]";
              status.textContent = "0%";
              placeholder.statusEl = status;
              row.append(spinner, label, status);

              const track = document.createElement("div");
              track.className = "mt-3 h-1.5 overflow-hidden rounded-full bg-border";
              const fill = document.createElement("div");
              fill.className = "h-full rounded-full bg-primary transition-[width]";
              fill.style.width = "0%";
              placeholder.fillEl = fill;
              track.append(fill);

              root.append(row, track);
              return root;
            },
            { key: placeholder.id, side: 1 },
          ),
        ),
    };
  },
});

function addPlaceholder(editor: Editor, pos: number, filename: string): UploadPlaceholder | null {
  const storage = placeholderStorage(editor);
  if (!storage) return null;
  placeholderSeq += 1;
  const placeholder: UploadPlaceholder = {
    id: `upload-${placeholderSeq}`,
    pos,
    filename,
    getPos: null,
    fillEl: null,
    statusEl: null,
  };
  storage.placeholders.push(placeholder);
  editor.commands.updateDecorations("uploadPlaceholder");
  return placeholder;
}

function removePlaceholder(editor: Editor, placeholder: UploadPlaceholder) {
  const storage = placeholderStorage(editor);
  if (!storage) return;
  storage.placeholders = storage.placeholders.filter((item) => item !== placeholder);
  if (!editor.isDestroyed) editor.commands.updateDecorations("uploadPlaceholder");
}

function setPlaceholderProgress(placeholder: UploadPlaceholder, percent: number) {
  if (placeholder.fillEl) placeholder.fillEl.style.width = `${percent}%`;
  if (placeholder.statusEl) placeholder.statusEl.textContent = `${percent}%`;
}

/* ------------------------------------------------------------------ */
/* Drop / paste upload flow                                            */
/* ------------------------------------------------------------------ */

// Mirrors the backend allowlist (adminMedia.ts): raster only, SVG and
// PDF are not insertable images.
export const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
export const ALLOWED_IMAGE_MIME_LIST = [...ALLOWED_IMAGE_TYPES];
const GENERIC_FILENAME_RE =
  /^(image|img|photo|picture|screenshot|clipboard|pasted|untitled|download)[\s_-]*\d*$/i;

/** Filename-derived alt text; generic camera/clipboard names yield "". */
export function altFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  if (!base || GENERIC_FILENAME_RE.test(base) || /^img[_-]?\d+$/i.test(base)) return "";
  return base.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
}

/**
 * Drop/paste upload helper used by Tiptap 3's FileHandler extension.
 * All placeholders render immediately as decorations (never saved to doc);
 * uploads run sequentially through the authenticated Express CSRF endpoint
 * (`uploadMedia` -> Sharp WebP -> Cloudinary/local disk).
 */
export async function uploadAndInsert(
  editor: Editor,
  files: File[],
  pos: number,
  onMessage: UploadMessage,
) {
  const { images, rejected } = splitFiles(files);
  reportRejected(rejected, onMessage);
  if (images.length === 0) return;

  const insertPos = normalizeInsertPos(editor, pos);
  // All placeholders appear immediately; uploads run sequentially so
  // order (and server load) stays predictable.
  const queue = images
    .map((file) => ({ file, placeholder: addPlaceholder(editor, insertPos, file.name) }))
    .filter(
      (item): item is { file: File; placeholder: UploadPlaceholder } => item.placeholder !== null,
    );

  let inserted = 0;
  for (const { file, placeholder } of queue) {
    try {
      const alt = altFromFilename(file.name);
      const asset = await uploadMedia(file, {
        altText: alt,
        onProgress: (percent) => setPlaceholderProgress(placeholder, percent),
      });
      if (editor.isDestroyed) return;
      const target = normalizeInsertPos(
        editor,
        placeholder.getPos?.() ?? placeholder.pos,
      );
      const ok = editor
        .chain()
        .focus()
        .insertContentAt(target, {
          type: "image",
          attrs: {
            src: asset.url,
            alt: asset.altText?.trim() ? asset.altText : alt || null,
            title: null,
            caption: null,
            width: null,
            align: null,
            mediaId: asset.id,
          },
        })
        .run();
      if (!ok) throw new Error("The image could not be inserted here.");
      inserted += 1;
    } catch (err) {
      if (!editor.isDestroyed) {
        onMessage(
          `${file.name}: ${err instanceof Error ? err.message : "upload failed."}`,
          "error",
        );
      }
    } finally {
      if (!editor.isDestroyed) removePlaceholder(editor, placeholder);
    }
  }
  if (inserted > 1 && !editor.isDestroyed) {
    onMessage(`${inserted} images inserted.`, "info");
  }
}

function splitFiles(files: File[]): { images: File[]; rejected: File[] } {
  const images: File[] = [];
  const rejected: File[] = [];
  for (const file of files) {
    if (ALLOWED_IMAGE_TYPES.has(file.type)) images.push(file);
    else rejected.push(file);
  }
  return { images, rejected };
}

function reportRejected(rejected: File[], onMessage: UploadMessage) {
  if (rejected.length === 0) return;
  const names = rejected.map((file) => file.name).join(", ");
  onMessage(
    `Only JPEG, PNG, WebP or GIF images can be inserted — skipped: ${names}.`,
    "error",
  );
}

/**
 * editorProps.handleDrop for image files. Returns false for internal
 * drags and text/HTML drops so ProseMirror handles them normally.
 */
export function handleImageDrop(
  editor: Editor,
  view: { posAtCoords: (coords: { left: number; top: number }) => { pos: number } | null },
  event: DragEvent,
  moved: boolean,
  onMessage: UploadMessage,
): boolean {
  if (moved || !event.dataTransfer?.files?.length) return false;
  const { images, rejected } = splitFiles([...event.dataTransfer.files]);
  event.preventDefault();
  reportRejected(rejected, onMessage);
  if (images.length === 0) return true;
  const pos =
    view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ??
    editor.state.selection.from;
  void uploadAndInsert(editor, images, pos, onMessage);
  return true;
}

/**
 * editorProps.handlePaste for image files (clipboard screenshots etc.).
 * Returns false when the clipboard carries no files, so text paste —
 * including a pasted external image URL — keeps its normal behaviour
 * and nothing is fetched remotely.
 */
export function handleImagePaste(
  editor: Editor,
  event: ClipboardEvent,
  onMessage: UploadMessage,
): boolean {
  const files = event.clipboardData?.files;
  if (!files?.length) return false;
  const { images, rejected } = splitFiles([...files]);
  event.preventDefault();
  reportRejected(rejected, onMessage);
  if (images.length === 0) return true;
  const { from, to, empty } = editor.state.selection;
  if (!empty) editor.chain().focus().deleteRange({ from, to }).run();
  void uploadAndInsert(editor, images, from, onMessage);
  return true;
}
