"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import {
  Archive,
  Bold,
  CalendarClock,
  Code,
  ChevronRight,
  Code2,
  Heading2,
  Heading3,
  Heading4,
  Gauge,
  ImagePlus,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  ListTree,
  Maximize2,
  Minimize2,
  Minus,
  Quote,
  Redo2,
  Save,
  Send,
  Settings2,
  SquarePlay,
  Strikethrough,
  Table as TableIcon,
  Terminal,
  TriangleAlert,
  Undo2,
  Undo2 as UnpublishIcon,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ErrorState, LoadingRows } from "@/components/admin/page-heading";
import { ContentRenderer } from "@/components/content/renderer";
import { MediaPicker } from "@/components/media/media-picker";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SafeImage } from "@/components/ui/safe-image";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { BlockGutter } from "@/features/editor/block-gutter";
import { EditorBubbleMenu } from "@/features/editor/bubble-menu";
import { deriveContent, seoAudit, useDebouncedValue } from "@/features/editor/derived";
import {
  editorExtensions,
  handleSmartUrlPaste,
  type CalloutVariant,
} from "@/features/editor/extensions";
import {
  handleImageDrop,
  handleImagePaste,
  insertEmbed,
} from "@/features/editor/media-blocks";
import { OutlinePanel, SeoAuditPanel, scrollToHeading } from "@/features/editor/outline-panel";
import {
  clearRecoveryBuffer,
  readRecoveryBuffer,
  writeRecoveryBuffer,
  type RecoveryBuffer,
  type RecoveryForm,
} from "@/features/editor/recovery-buffer";
import { TableToolbar } from "@/features/editor/table-toolbar";
import { embedLabel, parseEmbedUrl, type EmbedProvider } from "@/lib/embed";
import {
  calloutMeta,
  detailsNode,
  insertCodeOutput,
} from "@/features/editor/technical-blocks";
import { useAsync } from "@/hooks/use-async";
import { safeHref } from "@/lib/content";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ApiError, api } from "@/services/api";
import type { Category, MediaAsset, Post, Revision, Tag, TiptapNode } from "@/types";

/** The studio form is exactly what the recovery buffer stores. */
type FormState = RecoveryForm;

function formFromPost(post: Post): FormState {
  return {
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt ?? "",
    coverMediaId: post.coverMediaId,
    coverMedia: post.coverMedia,
    isFeatured: post.isFeatured,
    categoryIds: post.categories.map((c) => c.id),
    tagIds: post.tags.map((t) => t.id),
    seoTitle: post.seoTitle ?? "",
    metaDescription: post.metaDescription ?? "",
    canonicalUrl: post.canonicalUrl ?? "",
    robotsIndex: post.robotsIndex,
    robotsFollow: post.robotsFollow,
  };
}

function payloadFromForm(form: FormState, contentJson: TiptapNode | null): Record<string, unknown> {
  return {
    title: form.title,
    // Omit an empty slug (backend rejects slug:"") and null content.
    ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
    excerpt: form.excerpt,
    ...(contentJson ? { contentJson } : {}),
    coverMediaId: form.coverMediaId,
    isFeatured: form.isFeatured,
    categoryIds: form.categoryIds,
    tagIds: form.tagIds,
    seoTitle: form.seoTitle,
    metaDescription: form.metaDescription,
    canonicalUrl: form.canonicalUrl.trim(),
    robotsIndex: form.robotsIndex,
    robotsFollow: form.robotsFollow,
  };
}

type SaveState = "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

/** A save failure the network caused (vs a validation/conflict response). */
function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  // api() wraps fetch rejections as NETWORK_ERROR/status 0; the CSRF
  // prefetch can still surface a raw TypeError ("Failed to fetch").
  if (err instanceof ApiError) return err.status === 0 || err.code === "NETWORK_ERROR";
  return err instanceof TypeError;
}

function blankPost(): Post {
  const now = new Date().toISOString();
  return {
    id: "",
    title: "",
    slug: "",
    excerpt: "",
    status: "draft",
    authorId: "",
    coverMediaId: null,
    coverMedia: null,
    isFeatured: false,
    version: 1,
    readingTimeMinutes: 1,
    seoTitle: "",
    metaDescription: "",
    canonicalUrl: "",
    robotsIndex: true,
    robotsFollow: true,
    publishedAt: null,
    scheduledAt: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    categories: [],
    tags: [],
    viewCount: 0,
    contentJson: { type: "doc", content: [{ type: "paragraph" }] },
  };
}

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

/**
 * Crash recovery, decided once at mount: offer a local buffer that
 * differs from the server copy and is newer than it (or based on another
 * version). A buffer the server has already superseded — or one that
 * matches the server payload — is dropped. Client-only (localStorage);
 * the studio renders after a client fetch, so this never runs on the
 * server, but the window guard keeps it safe regardless.
 */
function initialRecoveryBuffer(initialPost: Post): RecoveryBuffer | null {
  if (typeof window === "undefined") return null;
  const buffer = readRecoveryBuffer(initialPost.id || null);
  if (!buffer) return null;
  const serverPayload = JSON.stringify(
    payloadFromForm(formFromPost(initialPost), initialPost.contentJson),
  );
  if (JSON.stringify(payloadFromForm(buffer.form, buffer.content)) === serverPayload) {
    clearRecoveryBuffer(buffer.postId);
    return null;
  }
  const serverTime = initialPost.id ? Date.parse(initialPost.updatedAt) : Number.NaN;
  const newerThanServer =
    !initialPost.id ||
    buffer.version !== initialPost.version ||
    (Number.isFinite(serverTime) && buffer.savedAt > serverTime);
  if (!newerThanServer) {
    clearRecoveryBuffer(buffer.postId);
    return null;
  }
  return buffer;
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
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
  const [post, setPost] = useState(initialPost);
  const [form, setForm] = useState<FormState>(() => formFromPost(initialPost));
  const [categories] = useState(initialCategories);
  const [tags, setTags] = useState(initialTags);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(() =>
    initialPost.id ? new Date(initialPost.updatedAt) : null,
  );
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const [pendingRecovery, setPendingRecovery] = useState<RecoveryBuffer | null>(() =>
    initialRecoveryBuffer(initialPost),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<"insert" | "cover" | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [seedContent, setSeedContent] = useState<TiptapNode | null>(initialPost.contentJson);
  const [zen, setZen] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{
    text: string;
    kind: "error" | "info";
  } | null>(null);
  const [embedDialog, setEmbedDialog] = useState<EmbedProvider | null>(null);
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedTitle, setEmbedTitle] = useState("");
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"outline" | "settings" | "seo" | null>(null);
  // Content lives in a ref, not form state: typing updates the ref and
  // schedules autosave + a 400ms-debounced snapshot for derived panels,
  // so keystrokes never re-render the whole studio.
  const contentRef = useRef<TiptapNode | null>(initialPost.contentJson);
  const [contentSnapshot, setContentSnapshot] = useState<TiptapNode | null>(
    initialPost.contentJson,
  );

  const versionRef = useRef(initialPost.version);
  const postIdRef = useRef<string | null>(initialPost.id || null);
  const lastSavedRef = useRef(
    JSON.stringify(payloadFromForm(formFromPost(initialPost), initialPost.contentJson)),
  );
  const savingRef = useRef(false);
  const failedPayloadRef = useRef<string | null>(null);
  const formRef = useRef(form);
  useEffect(() => {
    formRef.current = form;
  }, [form]);
  const saveStateRef = useRef<SaveState>("saved");
  // Keep the ref in lockstep synchronously: online/offline handlers and
  // markDirty read it between renders.
  const updateSaveState = useCallback((next: SaveState) => {
    saveStateRef.current = next;
    setSaveState(next);
  }, []);
  const autosaveTimerRef = useRef<number | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);
  const bufferTimerRef = useRef<number | null>(null);
  const serverUpdatedAtRef = useRef<string | null>(
    initialPost.id ? initialPost.updatedAt : null,
  );
  const pendingRecoveryRef = useRef<RecoveryBuffer | null>(pendingRecovery);
  const lastSaveFailureRef = useRef<"offline" | "conflict" | "error" | null>(null);
  const suppressFormAutosaveRef = useRef(false);
  const lastSeenFormRef = useRef(form);
  const scheduleAutosaveRef = useRef<() => void>(() => {});
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<Editor | null>(null);

  const markDirty = useCallback(() => {
    const current = saveStateRef.current;
    // A conflict stays visible until resolved; an in-flight save settles
    // into saved/dirty itself when it completes.
    if (current === "conflict" || current === "saving") return;
    if (!navigator.onLine) {
      if (current !== "offline") updateSaveState("offline");
      return;
    }
    if (current !== "dirty") updateSaveState("dirty");
  }, [updateSaveState]);

  /**
   * Persist the crash-recovery buffer for the current edits, or clear it
   * when the current payload matches the last saved one. While a restore
   * banner is pending the stored buffer is left untouched, so typing over
   * the server content cannot overwrite the recoverable copy.
   */
  const flushRecoveryBuffer = useCallback((formOverride?: FormState) => {
    if (pendingRecoveryRef.current) return;
    const form = formOverride ?? formRef.current;
    const payloadJson = JSON.stringify(payloadFromForm(form, contentRef.current));
    if (payloadJson === lastSavedRef.current) {
      clearRecoveryBuffer(postIdRef.current);
      return;
    }
    writeRecoveryBuffer({
      v: 1,
      postId: postIdRef.current,
      title: form.title,
      version: postIdRef.current ? versionRef.current : null,
      serverUpdatedAt: serverUpdatedAtRef.current,
      savedAt: Date.now(),
      form,
      content: contentRef.current,
    });
  }, []);

  const scheduleRecoveryBuffer = useCallback(() => {
    if (bufferTimerRef.current !== null) window.clearTimeout(bufferTimerRef.current);
    bufferTimerRef.current = window.setTimeout(() => flushRecoveryBuffer(), 500);
  }, [flushRecoveryBuffer]);

  const scheduleSnapshot = useCallback(() => {
    if (snapshotTimerRef.current !== null) window.clearTimeout(snapshotTimerRef.current);
    snapshotTimerRef.current = window.setTimeout(() => {
      setContentSnapshot(contentRef.current);
    }, 400);
  }, []);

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

  const editor = useEditor(
    {
      extensions: editorExtensions({
        onInsertImage: openInsertPicker,
        onInsertEmbed: openEmbedDialog,
      }),
      content: (seedContent as never) ?? "",
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: "devnotes-editor min-h-[420px] px-5 py-4 md:pl-10 focus:outline-none",
          "aria-label": "Article content",
        },
        // Image files first (upload + insert); anything else falls
        // through to smart-URL paste / normal paste. A pasted external
        // image URL is plain text here — never fetched.
        handlePaste: (_view, event) => {
          const instance = editorRef.current;
          if (!instance) return false;
          return (
            handleImagePaste(instance, event, onUploadMessage) ||
            handleSmartUrlPaste(instance, event)
          );
        },
        handleDrop: (view, event, _slice, moved) =>
          editorRef.current
            ? handleImageDrop(editorRef.current, view, event, moved, onUploadMessage)
            : false,
      },
      onUpdate: ({ editor: instance }) => {
        contentRef.current = instance.getJSON() as TiptapNode;
        markDirty();
        scheduleRecoveryBuffer();
        scheduleAutosaveRef.current();
        scheduleSnapshot();
      },
    },
    [editorKey],
  );
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const save = useCallback(
    async (manual = false): Promise<boolean> => {
      if (savingRef.current) return false;
      const payload = payloadFromForm(formRef.current, contentRef.current);
      const payloadJson = JSON.stringify(payload);
      if (payloadJson === lastSavedRef.current) {
        lastSaveFailureRef.current = null;
        updateSaveState("saved");
        return true;
      }
      // Autosave never retries an identical failed payload on a timer;
      // a manual Save / publish action (or the single retry when the
      // browser comes back online) may.
      if (!manual && payloadJson === failedPayloadRef.current) return false;
      if (!navigator.onLine) {
        // Known-offline: don't burn a request. Edits stay in the local
        // recovery buffer and retry once on the 'online' event.
        lastSaveFailureRef.current = "offline";
        flushRecoveryBuffer();
        updateSaveState("offline");
        return false;
      }
      savingRef.current = true;
      updateSaveState("saving");
      setSaveError(null);
      try {
        const wasNew = !postIdRef.current;
        const updated = postIdRef.current
          ? await api<Post>(`/admin/posts/${postIdRef.current}`, {
              method: "PATCH",
              body: { version: versionRef.current, ...payload },
            })
          : await api<Post>("/admin/posts", { method: "POST", body: payload });
        let savedPayloadJson = payloadJson;
        if (wasNew) {
          postIdRef.current = updated.id;
          // The draft now has a real id: the 'new' recovery buffer must
          // not resurface for the next brand-new article.
          clearRecoveryBuffer(null);
          // Reflect the real editor URL without remounting/losing edits.
          window.history.replaceState(null, "", `/admin/editor/${updated.id}`);
          // Adopt the server-generated slug into the form baseline so it
          // does not read as a fresh unsaved edit (which used to trigger
          // a spurious no-op PATCH + version bump right after creating).
          if (!payload.slug && updated.slug) {
            savedPayloadJson = JSON.stringify({ ...payload, slug: updated.slug });
          }
          setForm((prev) => ({ ...prev, slug: prev.slug || updated.slug }));
        }
        versionRef.current = updated.version;
        serverUpdatedAtRef.current = updated.updatedAt;
        lastSavedRef.current = savedPayloadJson;
        failedPayloadRef.current = null;
        lastSaveFailureRef.current = null;
        setPost(updated);
        setLastSavedAt(new Date(updated.updatedAt));
        const currentForm = wasNew
          ? { ...formRef.current, slug: formRef.current.slug || updated.slug }
          : formRef.current;
        const clean =
          JSON.stringify(payloadFromForm(currentForm, contentRef.current)) ===
          savedPayloadJson;
        if (clean) {
          // Successful save: the local buffer has served its purpose.
          clearRecoveryBuffer(updated.id);
        } else {
          // Typed during the save: keep those newer edits buffered
          // under the (possibly just-created) post id.
          flushRecoveryBuffer(currentForm);
        }
        updateSaveState(clean ? "saved" : navigator.onLine ? "dirty" : "offline");
        return true;
      } catch (err) {
        failedPayloadRef.current = payloadJson;
        // Whatever the failure, the edits are safe locally first.
        flushRecoveryBuffer();
        if (err instanceof ApiError && err.status === 409) {
          lastSaveFailureRef.current = "conflict";
          updateSaveState("conflict");
        } else if (isNetworkFailure(err)) {
          lastSaveFailureRef.current = "offline";
          setSaveError(null);
          updateSaveState("offline");
        } else {
          lastSaveFailureRef.current = "error";
          updateSaveState("error");
          setSaveError(err instanceof Error ? err.message : "Save failed.");
        }
        return false;
      } finally {
        savingRef.current = false;
      }
    },
    [flushRecoveryBuffer, updateSaveState],
  );

  // Autosave: debounce 1.5s after any change (content edits schedule via
  // onUpdate, form-field edits via the effect below). A failed payload is
  // NOT retried on a timer — only the next edit (new payload) or a manual
  // Save retries, so a persistent error cannot loop forever.
  const scheduleAutosave = useCallback(() => {
    if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => void save(false), 1500);
  }, [save]);
  useEffect(() => {
    scheduleAutosaveRef.current = scheduleAutosave;
  }, [scheduleAutosave]);
  useEffect(
    () => () => {
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      if (snapshotTimerRef.current !== null) window.clearTimeout(snapshotTimerRef.current);
      if (bufferTimerRef.current !== null) window.clearTimeout(bufferTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (form === lastSeenFormRef.current) return;
    lastSeenFormRef.current = form;
    if (suppressFormAutosaveRef.current) {
      suppressFormAutosaveRef.current = false;
      return;
    }
    markDirty();
    scheduleRecoveryBuffer();
    scheduleAutosave();
  }, [form, markDirty, scheduleAutosave, scheduleRecoveryBuffer]);

  // Warn before leaving with unsaved changes (including the offline /
  // locally-buffered state and a save still in flight). Flush the buffer
  // synchronously first so even a confirmed leave keeps the latest edits
  // recoverable on return.
  useEffect(() => {
    if (saveState === "saved") return;
    const handler = (event: BeforeUnloadEvent) => {
      flushRecoveryBuffer();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveState, flushRecoveryBuffer]);

  // Keep the recovery buffer current when the tab is backgrounded (the
  // 500ms debounce may not fire before a mobile browser kills the tab).
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushRecoveryBuffer();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [flushRecoveryBuffer]);

  // Connectivity: going offline with unsaved edits shows the offline
  // state; coming back online retries exactly once (manual semantics, so
  // the identical-payload timer guard does not block it). A validation
  // error is in the "error" state, not "offline", so it is never
  // auto-retried here.
  useEffect(() => {
    const onOffline = () => {
      // Only unsaved edits become "offline". A validation "error" stays
      // an error so reconnecting never auto-retries that payload.
      if (saveStateRef.current === "dirty") updateSaveState("offline");
    };
    const onOnline = () => {
      if (saveStateRef.current === "offline") void save(true);
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [save, updateSaveState]);

  function dismissRecovery() {
    const buffer = pendingRecoveryRef.current;
    pendingRecoveryRef.current = null;
    setPendingRecovery(null);
    if (buffer) clearRecoveryBuffer(buffer.postId);
    // Edits typed while the banner was up now become the buffered copy.
    scheduleRecoveryBuffer();
  }

  function restoreRecovery() {
    const buffer = pendingRecoveryRef.current;
    if (!buffer) return;
    pendingRecoveryRef.current = null;
    setPendingRecovery(null);
    formRef.current = buffer.form;
    suppressFormAutosaveRef.current = true;
    setForm(buffer.form);
    contentRef.current = buffer.content;
    setContentSnapshot(buffer.content);
    const instance = editorRef.current;
    if (instance) {
      // Normal editor path: setContent fires onUpdate, which marks dirty,
      // re-buffers, and schedules autosave. versionRef still holds the
      // live server version, so the save PATCHes against current state
      // and a moved-on article surfaces the usual 409 — never a force
      // overwrite with the buffer's stale version.
      instance.commands.setContent((buffer.content as never) ?? "", { emitUpdate: true });
      // Explicit too: if only form fields differed, setContent may not
      // fire onUpdate, and the restored form still needs its autosave.
      markDirty();
      scheduleRecoveryBuffer();
      scheduleAutosave();
    } else {
      setSeedContent(buffer.content);
      setEditorKey((key) => key + 1);
      markDirty();
      scheduleRecoveryBuffer();
      scheduleAutosave();
    }
  }

  async function reloadFromServer() {
    if (!postIdRef.current) return;
    try {
      const fresh = await api<Post>(`/admin/posts/${postIdRef.current}`);
      versionRef.current = fresh.version;
      serverUpdatedAtRef.current = fresh.updatedAt;
      // Reloading (conflict resolution / revision restore) adopts the
      // server copy as truth: any local buffer is superseded.
      pendingRecoveryRef.current = null;
      setPendingRecovery(null);
      clearRecoveryBuffer(fresh.id);
      lastSaveFailureRef.current = null;
      const nextForm = formFromPost(fresh);
      lastSavedRef.current = JSON.stringify(payloadFromForm(nextForm, fresh.contentJson));
      failedPayloadRef.current = null;
      contentRef.current = fresh.contentJson;
      setContentSnapshot(fresh.contentJson);
      suppressFormAutosaveRef.current = true;
      setPost(fresh);
      setForm(nextForm);
      setLastSavedAt(new Date(fresh.updatedAt));
      updateSaveState("saved");
      setSaveError(null);
      // Remount the editor seeded with the fresh content (the old code
      // called setContent on the about-to-be-destroyed instance, so the
      // remounted editor showed the initial content again).
      setSeedContent(fresh.contentJson);
      setEditorKey((key) => key + 1);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not reload the article.");
    }
  }

  async function runAction(label: string, action: (id: string) => Promise<Post>): Promise<boolean> {
    setNotice(null);
    setSaveError(null);
    // Never publish/schedule/archive on top of a failed or conflicted
    // save — that would act on stale server content.
    const saved = await save(true);
    if (!saved) {
      setSaveError(
        (prev) =>
          prev ??
          (lastSaveFailureRef.current === "offline"
            ? "You are offline — changes are saved locally and will sync when you reconnect. Publishing needs a connection."
            : lastSaveFailureRef.current === "conflict"
              ? "Resolve the version conflict above before continuing."
              : "Fix the save error above before continuing."),
      );
      return false;
    }
    try {
      const updated = await action(postIdRef.current as string);
      versionRef.current = updated.version;
      serverUpdatedAtRef.current = updated.updatedAt;
      setLastSavedAt(new Date(updated.updatedAt));
      // Publish/schedule/archive succeeded on the saved payload: no
      // local buffer should outlive it — unless newer edits were typed
      // while the action ran, which stay buffered.
      if (
        JSON.stringify(payloadFromForm(formRef.current, contentRef.current)) ===
        lastSavedRef.current
      ) {
        clearRecoveryBuffer(updated.id);
      }
      setPost(updated);
      setNotice(label);
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Action failed.");
      return false;
    }
  }

  // Derived panels recompute from the 400ms-debounced content snapshot,
  // never per keystroke.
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
  }, []);

  const goToHeading = useCallback(
    (index: number) => {
      if (editor) scrollToHeading(editor, index);
      setSheet(null);
    },
    [editor],
  );

  function toggleId(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  async function createTag() {
    const name = newTagName.trim();
    if (!name) return;
    try {
      const tag = await api<Tag>("/admin/tags", { method: "POST", body: { name } });
      setTags((prev) => [...prev, tag]);
      setForm((prev) => ({ ...prev, tagIds: [...prev.tagIds, tag.id] }));
      setNewTagName("");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not create tag.");
    }
  }

  function insertImage(asset: MediaAsset) {
    editor
      ?.chain()
      .focus()
      .setImage({
        src: asset.url,
        // Empty-field normalization: blank alt stores null (the image
        // NodeView then shows its "Alt text missing" badge); caption
        // starts empty instead of duplicating the alt text as before.
        alt: asset.altText?.trim() ? asset.altText : null,
        title: null,
        caption: null,
        width: null,
        align: null,
        // mediaId is our extended attribute; typed loosely on purpose.
        mediaId: asset.id,
      } as never)
      .run();
  }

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

  // Panels render in the desktop aside and in mobile bottom sheets;
  // the id prefix keeps label/input ids unique when both are mounted.
  function renderSettings(prefix: string) {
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
            onChange={(event) => setForm({ ...form, excerpt: event.target.value })}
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
                <Button size="sm" variant="outline" onClick={() => setPickerMode("cover")}>
                  Change
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setForm({ ...form, coverMediaId: null, coverMedia: null })}
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="mt-1.5"
              onClick={() => setPickerMode("cover")}
            >
              <ImagePlus className="h-4 w-4" strokeWidth={1.5} /> Choose cover
            </Button>
          )}
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={form.isFeatured}
            onChange={(event) => setForm({ ...form, isFeatured: event.target.checked })}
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
                        setForm({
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
                      onClick={() => setForm({ ...form, tagIds: toggleId(form.tagIds, tag.id) })}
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
                  void createTag();
                }
              }}
              placeholder="New tag…"
              className="h-9"
            />
            <Button size="sm" variant="outline" onClick={() => void createTag()}>
              Add
            </Button>
          </div>
        </fieldset>
      </section>
    );
  }

  function renderSeo(prefix: string) {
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
            onChange={(event) => setForm({ ...form, seoTitle: event.target.value })}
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
            onChange={(event) => setForm({ ...form, metaDescription: event.target.value })}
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
            onChange={(event) => setForm({ ...form, canonicalUrl: event.target.value })}
            placeholder="Defaults to this article's URL"
          />
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={form.robotsIndex}
            onChange={(event) => setForm({ ...form, robotsIndex: event.target.checked })}
            className="h-4 w-4 accent-[var(--primary)]"
          />
          Allow search engines to index
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={form.robotsFollow}
            onChange={(event) => setForm({ ...form, robotsFollow: event.target.checked })}
            className="h-4 w-4 accent-[var(--primary)]"
          />
          Allow following links
        </label>
        <SeoAuditPanel items={auditItems} />
      </section>
    );
  }

  const savedTimeText = lastSavedAt
    ? lastSavedAt.toDateString() === new Date().toDateString()
      ? lastSavedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
      : formatDateTime(lastSavedAt.toISOString())
    : null;
  const saveStatusText =
    saveState === "saving"
      ? "Saving…"
      : saveState === "dirty"
        ? "Unsaved changes"
        : saveState === "offline"
          ? "Offline (saved locally)"
          : saveState === "error"
            ? "Save failed"
            : saveState === "conflict"
              ? "Conflict detected"
              : savedTimeText
                ? `Saved ${savedTimeText}${isOnline ? "" : " · Offline"}`
                : "New article — not saved yet";
  const showRetry = saveState === "error" || saveState === "offline";
  const retrySave = () => void save(true);

  return (
    <div className={zen ? undefined : "pb-28 xl:pb-0"}>
      {!zen && (
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[24px] font-bold tracking-tight text-ink">
            Writing Studio
          </h1>
          <StatusBadge status={post.status} />
          {form.isFeatured && <Badge variant="warning">Featured</Badge>}
          <span
            className={cn(
              "inline-flex items-center gap-2 text-[13px]",
              saveState === "error" || saveState === "conflict"
                ? "font-medium text-error-strong"
                : saveState === "offline"
                  ? "font-medium text-warning-strong"
                  : "text-muted",
            )}
            role="status"
          >
            {saveStatusText}
            {showRetry && (
              <button
                type="button"
                onClick={retrySave}
                className="font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              >
                Retry
              </button>
            )}
          </span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setContentSnapshot(contentRef.current);
                setPreviewOpen(true);
              }}
            >
              Preview
            </Button>
            <Button
              variant="outline"
              onClick={() => setZen(true)}
              title="Zen / focus mode (Ctrl+Shift+F)"
            >
              <Maximize2 className="h-4 w-4" strokeWidth={1.5} /> Zen
            </Button>
            <Button
              variant="outline"
              onClick={() => void save(true)}
              disabled={saveState === "saving"}
            >
              <Save className="h-4 w-4" strokeWidth={1.5} /> Save
            </Button>
            {post.status !== "published" && (
              <Button
                onClick={() =>
                  runAction("Article published.", (id) =>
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
                    runAction("Article moved back to draft.", (id) =>
                      api<Post>(`/admin/posts/${id}/unpublish`, { method: "POST", body: {} }),
                    )
                  }
                >
                  <UnpublishIcon className="h-4 w-4" strokeWidth={1.5} /> Unpublish
                </Button>
              </>
            )}
            {post.status !== "archived" && post.status !== "trashed" && (
              <Button variant="outline" onClick={() => setScheduleOpen(true)}>
                <CalendarClock className="h-4 w-4" strokeWidth={1.5} /> Schedule
              </Button>
            )}
            {post.status !== "archived" && post.status !== "trashed" && (
              <Button variant="ghost" onClick={() => setArchiveConfirm(true)}>
                <Archive className="h-4 w-4" strokeWidth={1.5} /> Archive
              </Button>
            )}
            {(post.status === "archived" || post.status === "trashed") && (
              <Button
                variant="outline"
                onClick={() =>
                  runAction("Article restored as draft.", (id) =>
                    api<Post>(`/admin/posts/${id}/restore`, { method: "POST", body: {} }),
                  )
                }
              >
                Restore to draft
              </Button>
            )}
          </div>
        </div>
      )}

      {!zen && post.scheduledAt && post.status === "scheduled" && (
        <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-strong">
          Scheduled for {formatDateTime(post.scheduledAt)}.
        </p>
      )}
      {!zen && notice && (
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
            Unsaved local changes
            {pendingRecovery.title ? (
              <>
                {" "}
                for “<span className="font-medium">{pendingRecovery.title}</span>”
              </>
            ) : null}{" "}
            from {formatDateTime(new Date(pendingRecovery.savedAt).toISOString())} were found on
            this device. Restoring replaces the editor content and saves through the normal
            version check.
          </span>
          <span className="ml-auto flex shrink-0 gap-2">
            <Button size="sm" onClick={restoreRecovery}>
              Restore unsaved local changes
            </Button>
            <Button size="sm" variant="outline" onClick={dismissRecovery}>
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
          <Button size="sm" variant="outline" onClick={() => void reloadFromServer()}>
            Reload latest
          </Button>
        </div>
      )}

      <div
        className={
          zen
            ? "mx-auto mt-2 w-full max-w-3xl"
            : "mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]"
        }
      >
        <div className="min-w-0 rounded-xl border border-border bg-surface">
          <div className="space-y-3 border-b border-border p-5 pb-4">
            <div>
              <Label htmlFor="post-title" className="sr-only">
                Title
              </Label>
              <input
                id="post-title"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Article title"
                className="w-full bg-transparent font-display text-[28px] font-bold tracking-tight text-ink placeholder:text-muted focus:outline-none"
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
                  onChange={(event) => setForm({ ...form, slug: event.target.value })}
                  className="h-8 w-56 font-mono text-[13px]"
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
                onClick={() => setUploadMessage(null)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {!zen && editor && (
            <Toolbar
              editor={editor}
              onInsertImage={() => setPickerMode("insert")}
              onInsertEmbed={() => openEmbedDialog("youtube")}
            />
          )}
          {editor && <TableToolbar editor={editor} />}
          <div ref={editorContainerRef} className="relative">
            {editor && <BlockGutter editor={editor} containerRef={editorContainerRef} />}
            {editor && <EditorBubbleMenu editor={editor} />}
            <EditorContent editor={editor} />
          </div>
        </div>

        <aside className={zen ? "hidden" : "hidden space-y-5 xl:block"}>
          {renderSettings("desk-")}

          {renderSeo("desk-")}

          <OutlinePanel headings={headings} onSelect={goToHeading} />

          {post.id && (
            <RevisionsPanel postId={post.id} onRestored={() => void reloadFromServer()} />
          )}
        </aside>
      </div>

      {/* Mobile: single canvas + bottom bar opening bottom sheets. */}
      {!zen && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(3.625rem+env(safe-area-inset-bottom))] z-40 flex items-center justify-center gap-2 border-t border-border bg-surface px-4 py-1.5 text-[12px] text-muted xl:hidden"
        >
          <span
            className={cn(
              saveState === "error" || saveState === "conflict"
                ? "font-medium text-error-strong"
                : saveState === "offline" && "font-medium text-warning-strong",
            )}
          >
            {saveStatusText}
          </span>
          {showRetry && (
            <button
              type="button"
              onClick={retrySave}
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
                runAction("Article published.", (id) =>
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
              onClick={() => void save(true)}
              disabled={saveState === "saving"}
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
            aria-label="Close panel"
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
            {sheet === "settings" && renderSettings("mob-")}
            {sheet === "seo" && renderSeo("mob-")}
          </div>
        </div>
      )}

      {/* Zen floating status footer. */}
      {zen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div
            role="status"
            className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full border border-border bg-surface/95 px-4 py-2 text-[13px] text-muted shadow-lg"
          >
            <span>
              {words} words · ~{readingMinutes} min read
            </span>
            <span>{saveStatusText}</span>
            {showRetry && (
              <button
                type="button"
                onClick={retrySave}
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

      <Dialog
        open={embedDialog !== null}
        onClose={() => setEmbedDialog(null)}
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
                setEmbedDialog(provider);
                setEmbedError(null);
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
              setEmbedUrl(event.target.value);
              setEmbedError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitEmbed();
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
            onChange={(event) => setEmbedTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitEmbed();
              }
            }}
            placeholder="Shown as the caption and iframe title"
          />
        </div>
        {embedError && (
          <p role="alert" className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong">
            {embedError}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setEmbedDialog(null)}>
            Cancel
          </Button>
          <Button disabled={!embedUrl.trim()} onClick={submitEmbed}>
            Insert embed
          </Button>
        </div>
      </Dialog>

      <MediaPicker
        open={pickerMode !== null}
        onClose={() => setPickerMode(null)}
        title={pickerMode === "cover" ? "Choose cover image" : "Insert image"}
        onSelect={(asset) => {
          if (pickerMode === "cover") {
            setForm((prev) => ({ ...prev, coverMediaId: asset.id, coverMedia: asset }));
          } else {
            insertImage(asset);
          }
        }}
      />

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Preview"
        className="max-w-[800px]"
      >
        <div className="max-h-[70vh] overflow-y-auto pr-1">
          {/* Header/cover mirror the public article page exactly; the
              body below is the same ContentRenderer the public page uses. */}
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
        onClose={() => setScheduleOpen(false)}
        title="Schedule article"
        description="The article becomes public at the chosen time."
      >
        <div className="space-y-1.5">
          <Label htmlFor="schedule-at">Publish at</Label>
          <Input
            id="schedule-at"
            type="datetime-local"
            value={scheduleAt}
            onChange={(event) => setScheduleAt(event.target.value)}
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setScheduleOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={!scheduleAt}
            onClick={() => {
              const when = new Date(scheduleAt);
              if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
                setSaveError("Choose a valid future date and time to schedule.");
                return;
              }
              setScheduleOpen(false);
              void runAction("Article scheduled.", (id) =>
                api<Post>(`/admin/posts/${id}/schedule`, {
                  method: "POST",
                  body: { scheduledAt: when.toISOString() },
                }),
              );
            }}
          >
            Schedule
          </Button>
        </div>
      </Dialog>

      <ConfirmDialog
        open={archiveConfirm}
        onClose={() => setArchiveConfirm(false)}
        title="Archive this article?"
        description="Archived articles are hidden from the public site. You can restore it to a draft later."
        confirmLabel="Archive"
        onConfirm={async () => {
          const done = await runAction("Article archived.", (id) =>
            api<Post>(`/admin/posts/${id}/archive`, { method: "POST", body: {} }),
          );
          if (done) router.push("/admin/articles?status=archived");
        }}
      />
    </div>
  );
}

const Toolbar = memo(function Toolbar({
  editor,
  onInsertImage,
  onInsertEmbed,
}: {
  editor: Editor;
  onInsertImage: () => void;
  onInsertEmbed: () => void;
}) {
  // Re-render only the toolbar on selection/transaction changes, not the
  // whole studio (which re-rendered on every cursor move before).
  const [, forceRender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const onTransaction = () => forceRender();
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);
  const btn = (active: boolean) =>
    cn(
      "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-primary",
      active && "bg-pill text-primary",
    );
  const chain = () => editor.chain().focus();

  function insertCallout(variant: CalloutVariant) {
    chain()
      .insertContent({
        type: "callout",
        attrs: { variant, title: calloutMeta(variant).label },
        content: [{ type: "paragraph", content: [{ type: "text", text: "Callout text…" }] }],
      })
      .run();
  }

  function setLink() {
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", previous ?? "https://");
    if (url === null) return;
    if (url === "") {
      chain().unsetLink().run();
      return;
    }
    const href = safeHref(url);
    if (!href) {
      window.alert("Only http(s), mailto and internal links are allowed.");
      return;
    }
    chain().extendMarkRange("link").setLink({ href }).run();
  }

  const items: { label: string; icon: React.ReactNode; active: boolean; run: () => void }[] = [
    {
      label: "Heading 2",
      icon: <Heading2 className="h-4 w-4" />,
      active: editor.isActive("heading", { level: 2 }),
      run: () => chain().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Heading 3",
      icon: <Heading3 className="h-4 w-4" />,
      active: editor.isActive("heading", { level: 3 }),
      run: () => chain().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "Heading 4",
      icon: <Heading4 className="h-4 w-4" />,
      active: editor.isActive("heading", { level: 4 }),
      run: () => chain().toggleHeading({ level: 4 }).run(),
    },
    {
      label: "Bold",
      icon: <Bold className="h-4 w-4" />,
      active: editor.isActive("bold"),
      run: () => chain().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: <Italic className="h-4 w-4" />,
      active: editor.isActive("italic"),
      run: () => chain().toggleItalic().run(),
    },
    {
      label: "Strikethrough",
      icon: <Strikethrough className="h-4 w-4" />,
      active: editor.isActive("strike"),
      run: () => chain().toggleStrike().run(),
    },
    {
      label: "Inline code",
      icon: <Code className="h-4 w-4" />,
      active: editor.isActive("code"),
      run: () => chain().toggleCode().run(),
    },
    {
      label: "Bullet list",
      icon: <List className="h-4 w-4" />,
      active: editor.isActive("bulletList"),
      run: () => chain().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: <ListOrdered className="h-4 w-4" />,
      active: editor.isActive("orderedList"),
      run: () => chain().toggleOrderedList().run(),
    },
    {
      label: "Blockquote",
      icon: <Quote className="h-4 w-4" />,
      active: editor.isActive("blockquote"),
      run: () => chain().toggleBlockquote().run(),
    },
    {
      label: "Code block",
      icon: <Code2 className="h-4 w-4" />,
      active: editor.isActive("codeBlock"),
      run: () => chain().toggleCodeBlock().run(),
    },
    {
      label: "Code output (below code block)",
      icon: <Terminal className="h-4 w-4" />,
      active: editor.isActive("codeOutput"),
      run: () => insertCodeOutput(editor),
    },
    {
      label: "Task list",
      icon: <ListTodo className="h-4 w-4" />,
      active: editor.isActive("taskList"),
      run: () => chain().toggleTaskList().run(),
    },
    {
      label: "Details / accordion",
      icon: <ChevronRight className="h-4 w-4" />,
      active: editor.isActive("details"),
      run: () => chain().insertContent(detailsNode()).run(),
    },
    {
      label: "Horizontal rule",
      icon: <Minus className="h-4 w-4" />,
      active: false,
      run: () => chain().setHorizontalRule().run(),
    },
    {
      label: "Link",
      icon: <Link2 className="h-4 w-4" />,
      active: editor.isActive("link"),
      run: setLink,
    },
    {
      label: "Insert image",
      icon: <ImagePlus className="h-4 w-4" />,
      active: false,
      run: onInsertImage,
    },
    {
      label: "Insert embed (YouTube / CodePen)",
      icon: <SquarePlay className="h-4 w-4" />,
      active: editor.isActive("embed"),
      run: onInsertEmbed,
    },
    {
      label: "Insert table",
      icon: <TableIcon className="h-4 w-4" />,
      active: editor.isActive("table"),
      run: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      label: "Info callout",
      icon: <Info className="h-4 w-4" />,
      active: editor.isActive("callout", { variant: "info" }),
      run: () => insertCallout("info"),
    },
    {
      label: "Warning callout",
      icon: <TriangleAlert className="h-4 w-4" />,
      active: editor.isActive("callout", { variant: "warning" }),
      run: () => insertCallout("warning"),
    },
    {
      label: "Undo",
      icon: <Undo2 className="h-4 w-4" />,
      active: false,
      run: () => chain().undo().run(),
    },
    {
      label: "Redo",
      icon: <Redo2 className="h-4 w-4" />,
      active: false,
      run: () => chain().redo().run(),
    },
  ];

  return (
    <div
      className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface-subtle/50 px-3 py-2"
      role="toolbar"
      aria-label="Formatting"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          title={item.label}
          aria-label={item.label}
          aria-pressed={item.active}
          onMouseDown={(event) => event.preventDefault()}
          onClick={item.run}
          className={btn(item.active)}
        >
          {item.icon}
        </button>
      ))}
      <select
        aria-label="Callout variant"
        className="ml-1 h-8 rounded-md border border-border bg-surface px-2 text-[13px] text-muted"
        defaultValue=""
        onChange={(event) => {
          if (event.target.value) insertCallout(event.target.value as CalloutVariant);
          event.target.value = "";
        }}
      >
        <option value="">Callout…</option>
        <option value="info">Info</option>
        <option value="tip">Tip</option>
        <option value="success">Success</option>
        <option value="warning">Warning</option>
        <option value="danger">Danger</option>
        <option value="architecture">Architecture</option>
      </select>
    </div>
  );
});

function RevisionsPanel({ postId, onRestored }: { postId: string; onRestored: () => void }) {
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
