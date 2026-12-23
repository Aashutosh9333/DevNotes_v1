"use client";

import { EditorContent, type Editor } from "@tiptap/react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BlockGutter } from "@/features/editor/block-gutter";
import { EditorBubbleMenu } from "@/features/editor/bubble-menu";
import { EditorToolbar } from "@/features/editor/editor-toolbar";
import type { EditorFormState } from "@/features/editor/editor-types";
import { TableToolbar } from "@/features/editor/table-toolbar";
import { cn } from "@/lib/cn";

export function EditorCanvas({
  editor,
  form,
  onChangeForm,
  words,
  readingMinutes,
  zen,
  uploadMessage,
  onDismissUploadMessage,
  onInsertImage,
  onInsertEmbed,
}: {
  editor: Editor | null;
  form: EditorFormState;
  onChangeForm: (next: EditorFormState) => void;
  words: number;
  readingMinutes: number;
  zen: boolean;
  uploadMessage: { text: string; kind: "error" | "info" } | null;
  onDismissUploadMessage: () => void;
  onInsertImage: () => void;
  onInsertEmbed: () => void;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-border bg-surface",
        zen && "border-transparent bg-transparent sm:border-border/50 sm:bg-surface sm:shadow-sm",
      )}
    >
      <div className={cn("space-y-3 border-b border-border p-5 pb-4", zen && "border-border/50")}>
        <div>
          <Label htmlFor="post-title" className="sr-only">
            Title
          </Label>
          <input
            id="post-title"
            value={form.title}
            onChange={(event) => onChangeForm({ ...form, title: event.target.value })}
            placeholder="Article title"
            className="w-full bg-transparent font-display text-[28px] font-bold tracking-tight text-ink placeholder:text-muted focus:outline-none sm:text-[32px]"
          />
        </div>
        {!zen && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <Label htmlFor="post-slug" className="text-[13px]">
              Slug
            </Label>
            <span aria-hidden>/articles/</span>
            <Input
              id="post-slug"
              value={form.slug}
              onChange={(event) => onChangeForm({ ...form, slug: event.target.value })}
              className="h-8 w-full max-w-56 font-mono text-[13px]"
            />
            <span className="ml-auto text-[13px]">
              {words} words · ~{readingMinutes} min read
            </span>
          </div>
        )}
      </div>

      {uploadMessage && (
        <div
          role={uploadMessage.kind === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center gap-3 border-b border-border px-5 py-2 text-sm",
            uploadMessage.kind === "error"
              ? "bg-error-soft text-error-strong"
              : "bg-success-soft text-success-strong",
          )}
        >
          <span className="min-w-0 flex-1">{uploadMessage.text}</span>
          <button
            type="button"
            aria-label="Dismiss upload message"
            onClick={onDismissUploadMessage}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!zen && editor && (
        <EditorToolbar
          editor={editor}
          onInsertImage={onInsertImage}
          onInsertEmbed={onInsertEmbed}
        />
      )}
      {editor && <TableToolbar editor={editor} />}

      <div className="relative">
        {editor && <BlockGutter editor={editor} />}
        {editor && <EditorBubbleMenu editor={editor} />}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
