"use client";

import { useEditor, type Editor } from "@tiptap/react";
import { Gauge, ListTree, Minimize2, Save, Send, Settings2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErrorState, LoadingRows } from "@/components/admin/page-heading";
import { useZenMode } from "@/components/layout/admin-shell";
import { deriveContent, seoAudit, useDebouncedValue } from "@/features/editor/derived";
import { EditorCanvas } from "@/features/editor/editor-canvas";
import { EditorDialogs } from "@/features/editor/editor-dialogs";
import { EditorHeader } from "@/features/editor/editor-header";
import {
  EditorSettingsPanel,
  EditorSeoPanel,
  RevisionsPanel,
} from "@/features/editor/editor-inspector";
import {
  blankPost,
  formatSaveStatusText,
  formFromPost,
  type EditorFormState,
} from "@/features/editor/editor-types";
import { editorExtensions, handleSmartUrlPaste } from "@/features/editor/extensions";
import { MathEditorDialog, type MathEditTarget } from "@/features/editor/math-blocks";
import { insertEmbed } from "@/features/editor/media-blocks";
import { OutlinePanel, scrollToHeading } from "@/features/editor/outline-panel";
import { useAutosave } from "@/features/editor/use-autosave";
import { useAsync } from "@/hooks/use-async";
import { cn } from "@/lib/cn";
import { embedLabel, parseEmbedUrl, type EmbedProvider } from "@/lib/embed";
import { formatDateTime } from "@/lib/format";
import { api } from "@/services/api";
import type { Category, MediaAsset, Post, Tag, TiptapNode } from "@/types";

/**
 * With no postId this is a brand-new article: NO database row is created
 * on mount. The draft row is created on the first save (manual Save or
 * the first autosave after typing), so opening Writing Studio and
 * leaving never leaves orphan "Untitled" drafts behind.
 */
export function WritingStudio({ postId }: { postId?: string }) {
  const { data, loading, error, reload } = useAsync(async () => {
    const [post, categories, tags] = await Promise.all([
      postId ? api<Post>(`/admin/posts/${postId}`) : Promise.resolve(blankPost()),
      api<Category[]>("/admin/categories"),
      api<Tag[]>("/admin/tags"),
    ]);
    return { post, categories, tags };
  }, [postId]);

  if (loading) return <LoadingRows rows={8} />;
  if (error || !data)
    return <ErrorState message={error ?? "Article not found."} onRetry={reload} />;
  return (
    <StudioEditor
      key={data.post.id || "new"}
      initialPost={data.post}
      initialCategories={data.categories}
      initialTags={data.tags}
    />
  );
}

function StudioEditor({
  initialPost,
  initialCategories,
  initialTags,
}: {
  initialPost: Post;
  initialCategories: Category[];
  initialTags: Tag[];
}) {
  const router = useRouter();
  const { zen, setZen } = useZenMode();
  const [post, setPost] = useState(initialPost);
  const [form, setForm] = useState<EditorFormState>(() => formFromPost(initialPost));
  const [categories] = useState(initialCategories);
  const [tags, setTags] = useState(initialTags);
  const [pickerMode, setPickerMode] = useState<"insert" | "cover" | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [seedContent, setSeedContent] = useState<TiptapNode | null>(initialPost.contentJson);
  const [uploadMessage, setUploadMessage] = useState<{
    text: string;
    kind: "error" | "info";
  } | null>(null);
  const [embedDialog, setEmbedDialog] = useState<EmbedProvider | null>(null);
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedTitle, setEmbedTitle] = useState("");
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [mathTarget, setMathTarget] = useState<MathEditTarget | null>(null);
  const [sheet, setSheet] = useState<"outline" | "settings" | "seo" | null>(null);

  // Content lives in a ref, not React state: typing updates the ref and
  // schedules autosave + a 400ms-debounced snapshot for derived panels,
  // so keystrokes never re-render the parent Writing Studio tree.
  const contentRef = useRef<TiptapNode | null>(initialPost.contentJson);
  const [contentSnapshot, setContentSnapshot] = useState<TiptapNode | null>(
    initialPost.contentJson,
  );
  const snapshotTimerRef = useRef<number | null>(null);
  const editorRef = useRef<Editor | null>(null);

  const autosave = useAutosave({
    initialPost,
    post,
    setPost,
    form,
    setForm,
    contentRef,
    setContentSnapshot,
    editorRef,
    setSeedContent,
    setEditorKey,
  });

  // Always exit Zen Mode when leaving Writing Studio so the Admin sidebar returns.
  useEffect(() => {
    return () => setZen(false);
  }, [setZen]);

  const markDirtyRef = useRef(autosave.markDirty);
  const scheduleBufferRef = useRef(autosave.scheduleRecoveryBuffer);
  useEffect(() => {
    markDirtyRef.current = autosave.markDirty;
    scheduleBufferRef.current = autosave.scheduleRecoveryBuffer;
  }, [autosave.markDirty, autosave.scheduleRecoveryBuffer]);

  const scheduleSnapshot = useCallback(() => {
    if (snapshotTimerRef.current !== null) window.clearTimeout(snapshotTimerRef.current);
    snapshotTimerRef.current = window.setTimeout(() => {
      setContentSnapshot(contentRef.current);
    }, 400);
  }, []);

  useEffect(
    () => () => {
      if (snapshotTimerRef.current !== null) window.clearTimeout(snapshotTimerRef.current);
    },
    [],
  );

  const openInsertPicker = useCallback(() => setPickerMode("insert"), []);
  const onUploadMessage = useCallback((text: string, kind: "error" | "info") => {
    setUploadMessage({ text, kind });
  }, []);
  const openEmbedDialog = useCallback((provider: EmbedProvider) => {
    setEmbedUrl("");
    setEmbedTitle("");
    setEmbedError(null);
    setEmbedDialog(provider);
  }, []);
  const openEditMath = useCallback((target: MathEditTarget) => {
    setMathTarget(target);
  }, []);
  const openInsertMath = useCallback((kind: "inline" | "block") => {
    setMathTarget({
      kind,
      pos: -1,
      latex: kind === "inline" ? "O(n \\log n)" : "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}",
    });
  }, []);

  const editor = useEditor(
    {
      extensions: editorExtensions({
        onInsertImage: openInsertPicker,
        onInsertEmbed: openEmbedDialog,
        onUploadMessage,
        onEditMath: openEditMath,
        onInsertMath: openInsertMath,
      }),
      content: (seedContent as never) ?? "",
      immediatelyRender: false,
      // Explicitly prevent parent studio re-renders on keystrokes & cursor moves.
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: "devnotes-editor min-h-[420px] px-5 py-4 md:pl-12 focus:outline-none",
          "aria-label": "Article content",
        },
        handlePaste: (_view, event) => {
          const instance = editorRef.current;
          if (!instance) return false;
          return handleSmartUrlPaste(instance, event);
        },
      },
      onUpdate: ({ editor: instance }) => {
        contentRef.current = instance.getJSON() as TiptapNode;
        markDirtyRef.current();
        scheduleBufferRef.current();
        autosave.scheduleAutosaveRef.current();
        scheduleSnapshot();
      },
    },
    [editorKey],
  );

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Derived panels recompute only from the 400ms-debounced snapshot.
  const derived = useMemo(() => deriveContent(contentSnapshot), [contentSnapshot]);
  const { headings, words, readingMinutes } = derived;
  const debouncedForm = useDebouncedValue(form, 400);
  const auditItems = useMemo(
    () =>
      seoAudit({
        title: debouncedForm.title,
        seoTitle: debouncedForm.seoTitle,
        metaDescription: debouncedForm.metaDescription,
        excerpt: debouncedForm.excerpt,
        hasCover: Boolean(debouncedForm.coverMediaId),
        words,
        headingCount: headings.length,
      }),
    [debouncedForm, words, headings.length],
  );

  // Zen / focus mode: Ctrl/Cmd+Shift+F toggles, Esc exits.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setZen((prev) => !prev);
      } else if (event.key === "Escape" && !event.defaultPrevented) {
        setZen((prev) => (prev ? false : prev));
        setSheet(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setZen]);

  const goToHeading = useCallback(
    (index: number) => {
      if (editor) scrollToHeading(editor, index);
      setSheet(null);
    },
    [editor],
  );

  const createTag = useCallback(
    async (name: string): Promise<boolean> => {
      try {
        const tag = await api<Tag>("/admin/tags", { method: "POST", body: { name } });
        setTags((prev) => [...prev, tag]);
        setForm((prev) => ({ ...prev, tagIds: [...prev.tagIds, tag.id] }));
        return true;
      } catch (err) {
        autosave.setSaveError(err instanceof Error ? err.message : "Could not create tag.");
        return false;
      }
    },
    [autosave],
  );

  const handleSelectMedia = useCallback(
    (asset: MediaAsset) => {
      if (pickerMode === "cover") {
        setForm((prev) => ({ ...prev, coverMediaId: asset.id, coverMedia: asset }));
      } else {
        editor
          ?.chain()
          .focus()
          .setImage({
            src: asset.url,
            alt: asset.altText?.trim() ? asset.altText : null,
            title: null,
            caption: null,
            width: null,
            align: null,
            mediaId: asset.id,
          } as never)
          .run();
      }
    },
    [editor, pickerMode],
  );

  function submitEmbed() {
    if (!embedDialog || !editor) return;
    const parsed = parseEmbedUrl(embedUrl);
    if (!parsed) {
      setEmbedError(
        embedDialog === "youtube"
          ? "Paste a YouTube watch, youtu.be or Shorts URL."
          : "Paste a CodePen pen URL (codepen.io/<user>/pen/<id>).",
      );
      return;
    }
    if (parsed.provider !== embedDialog) {
      setEmbedError(
        `That is a ${embedLabel(parsed.provider)} URL — switch the tab above to insert it.`,
      );
      return;
    }
    insertEmbed(editor, {
      provider: parsed.provider,
      embedId: parsed.embedId,
      title: embedTitle.trim() ? embedTitle.trim() : null,
    });
    setEmbedDialog(null);
  }

  const flatCategories = useMemo(() => {
    const flat: { category: Category; depth: number }[] = [];
    const walk = (items: Category[], depth: number) => {
      for (const item of items) {
        flat.push({ category: item, depth });
        if (item.children) walk(item.children, depth + 1);
      }
    };
    walk(categories, 0);
    return flat;
  }, [categories]);

  const savedTimeText = autosave.lastSavedAt
    ? autosave.lastSavedAt.toDateString() === new Date().toDateString()
      ? autosave.lastSavedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
      : formatDateTime(autosave.lastSavedAt.toISOString())
    : null;
  const saveStatusText = formatSaveStatusText({
    saveState: autosave.saveState,
    savedTimeText,
    isOnline: autosave.isOnline,
  });
  const showRetry = autosave.saveState === "error" || autosave.saveState === "offline";

  return (
    <div className={zen ? "pb-16" : "pb-28 xl:pb-0"}>
      {!zen && (
        <EditorHeader
          post={post}
          isFeatured={form.isFeatured}
          saveState={autosave.saveState}
          saveStatusText={saveStatusText}
          saveError={autosave.saveError}
          notice={autosave.notice}
          pendingRecovery={autosave.pendingRecovery}
          onPreview={() => {
            setContentSnapshot(contentRef.current);
            setPreviewOpen(true);
          }}
          onEnterZen={() => setZen(true)}
          onSave={() => void autosave.save(true)}
          onSchedule={() => setScheduleOpen(true)}
          onArchive={() => setArchiveConfirm(true)}
          onRunAction={autosave.runAction}
          onRestoreRecovery={autosave.restoreRecovery}
          onDismissRecovery={autosave.dismissRecovery}
          onReloadFromServer={() => void autosave.reloadFromServer()}
        />
      )}

      <div
        className={
          zen
            ? "mx-auto w-full max-w-[70ch]"
            : "mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]"
        }
      >
        <EditorCanvas
          editor={editor}
          form={form}
          onChangeForm={setForm}
          words={words}
          readingMinutes={readingMinutes}
          zen={zen}
          uploadMessage={uploadMessage}
          onDismissUploadMessage={() => setUploadMessage(null)}
          onInsertImage={openInsertPicker}
          onInsertEmbed={() => openEmbedDialog("youtube")}
        />

        <aside className={zen ? "hidden" : "hidden space-y-5 xl:block"}>
          <EditorSettingsPanel
            prefix="desk-"
            form={form}
            onChangeForm={setForm}
            flatCategories={flatCategories}
            tags={tags}
            onPickCover={() => setPickerMode("cover")}
            onCreateTag={createTag}
          />
          <EditorSeoPanel
            prefix="desk-"
            form={form}
            debouncedForm={debouncedForm}
            auditItems={auditItems}
            onChangeForm={setForm}
          />
          <OutlinePanel headings={headings} onSelect={goToHeading} />
          {post.id && (
            <RevisionsPanel postId={post.id} onRestored={() => void autosave.reloadFromServer()} />
          )}
        </aside>
      </div>

      {/* Mobile: sticky bottom save status + panel nav opening bottom sheets. */}
      {!zen && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(3.625rem+env(safe-area-inset-bottom))] z-40 flex items-center justify-center gap-2 border-t border-border bg-surface px-4 py-1.5 text-[12px] text-muted xl:hidden"
        >
          <span
            className={cn(
              autosave.saveState === "error" || autosave.saveState === "conflict"
                ? "font-medium text-error-strong"
                : autosave.saveState === "offline" && "font-medium text-warning-strong",
            )}
          >
            {saveStatusText}
          </span>
          {showRetry && (
            <button
              type="button"
              onClick={() => void autosave.save(true)}
              className="font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              Retry
            </button>
          )}
        </div>
      )}
      {!zen && (
        <nav
          aria-label="Studio panels"
          className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] xl:hidden"
        >
          {(
            [
              { id: "outline", label: "Outline", icon: ListTree },
              { id: "settings", label: "Settings", icon: Settings2 },
              { id: "seo", label: "SEO", icon: Gauge },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSheet(item.id)}
              aria-haspopup="dialog"
              className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[12px] font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
            >
              <item.icon className="h-5 w-5" strokeWidth={1.5} />
              {item.label}
            </button>
          ))}
          {post.status !== "published" ? (
            <button
              type="button"
              onClick={() =>
                void autosave.runAction("Article published.", (id) =>
                  api<Post>(`/admin/posts/${id}/publish`, { method: "POST", body: {} }),
                )
              }
              className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[12px] font-medium text-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Send className="h-5 w-5" strokeWidth={1.5} />
              Publish
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void autosave.save(true)}
              disabled={autosave.saveState === "saving"}
              className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[12px] font-medium text-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Save className="h-5 w-5" strokeWidth={1.5} />
              Save
            </button>
          )}
        </nav>
      )}

      {sheet && !zen && (
        <div
          className="fixed inset-0 z-50 xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`${sheet} panel`}
        >
          <button
            type="button"
            aria-label="Dismiss panel overlay"
            onClick={() => setSheet(null)}
            className="absolute inset-0 h-full w-full bg-ink/40"
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-base font-semibold text-ink capitalize">
                {sheet === "seo" ? "SEO" : sheet}
              </span>
              <button
                type="button"
                aria-label="Close panel"
                onClick={() => setSheet(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {sheet === "outline" && <OutlinePanel headings={headings} onSelect={goToHeading} />}
            {sheet === "settings" && (
              <EditorSettingsPanel
                prefix="mob-"
                form={form}
                onChangeForm={setForm}
                flatCategories={flatCategories}
                tags={tags}
                onPickCover={() => setPickerMode("cover")}
                onCreateTag={createTag}
              />
            )}
            {sheet === "seo" && (
              <EditorSeoPanel
                prefix="mob-"
                form={form}
                debouncedForm={debouncedForm}
                auditItems={auditItems}
                onChangeForm={setForm}
              />
            )}
          </div>
        </div>
      )}

      {/* Zen floating status bar. */}
      {zen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div
            role="status"
            className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full border border-border bg-surface/95 px-4 py-2 text-[13px] text-muted shadow-lg backdrop-blur"
          >
            <span>
              {words} words · ~{readingMinutes} min read
            </span>
            <span>{saveStatusText}</span>
            {showRetry && (
              <button
                type="button"
                onClick={() => void autosave.save(true)}
                className="font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setZen(false)}
              title="Exit zen mode (Ctrl+Shift+F or Esc)"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Minimize2 className="h-3.5 w-3.5" /> Exit zen
            </button>
          </div>
        </div>
      )}

      <MathEditorDialog
        target={mathTarget}
        onClose={() => setMathTarget(null)}
        onSave={(target, nextLatex) => {
          if (!editor) return;
          if (target.kind === "inline") {
            if (target.pos >= 0) {
              editor.chain().focus().updateInlineMath({ pos: target.pos, latex: nextLatex }).run();
            } else {
              editor.chain().focus().insertInlineMath({ latex: nextLatex }).run();
            }
          } else if (target.pos >= 0) {
            editor.chain().focus().updateBlockMath({ pos: target.pos, latex: nextLatex }).run();
          } else {
            editor.chain().focus().insertBlockMath({ latex: nextLatex }).run();
          }
          setMathTarget(null);
        }}
        onDelete={(target) => {
          if (!editor || target.pos < 0) return;
          if (target.kind === "inline") {
            editor.chain().focus().deleteInlineMath({ pos: target.pos }).run();
          } else {
            editor.chain().focus().deleteBlockMath({ pos: target.pos }).run();
          }
          setMathTarget(null);
        }}
      />

      <EditorDialogs
        form={form}
        contentSnapshot={contentSnapshot}
        embedDialog={embedDialog}
        embedUrl={embedUrl}
        embedTitle={embedTitle}
        embedError={embedError}
        onChangeEmbedDialog={setEmbedDialog}
        onChangeEmbedUrl={setEmbedUrl}
        onChangeEmbedTitle={setEmbedTitle}
        onClearEmbedError={() => setEmbedError(null)}
        onSubmitEmbed={submitEmbed}
        pickerMode={pickerMode}
        onClosePicker={() => setPickerMode(null)}
        onSelectMedia={handleSelectMedia}
        previewOpen={previewOpen}
        onClosePreview={() => setPreviewOpen(false)}
        scheduleOpen={scheduleOpen}
        scheduleAt={scheduleAt}
        onChangeScheduleAt={setScheduleAt}
        onCloseSchedule={() => setScheduleOpen(false)}
        onConfirmSchedule={() => {
          const when = new Date(scheduleAt);
          if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
            autosave.setSaveError("Choose a valid future date and time to schedule.");
            return;
          }
          setScheduleOpen(false);
          void autosave.runAction("Article scheduled.", (id) =>
            api<Post>(`/admin/posts/${id}/schedule`, {
              method: "POST",
              body: { scheduledAt: when.toISOString() },
            }),
          );
        }}
        archiveConfirm={archiveConfirm}
        onCloseArchive={() => setArchiveConfirm(false)}
        onConfirmArchive={async () => {
          const done = await autosave.runAction("Article archived.", (id) =>
            api<Post>(`/admin/posts/${id}/archive`, { method: "POST", body: {} }),
          );
          if (done) router.push("/admin/articles?status=archived");
        }}
      />
    </div>
  );
}
