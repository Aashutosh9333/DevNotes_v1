"use client";

import type { Editor } from "@tiptap/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
} from "react";
import {
  checkRecoveryAgainstServer,
  clearRecoveryDraft,
  flushRecoveryDraftSync,
  writeRecoveryDraft,
  type DraftRecoveryRecord,
} from "@/features/editor/draft-recovery";
import {
  formFromPost,
  isNetworkFailure,
  payloadFromForm,
  type EditorFormState,
  type SaveState,
} from "@/features/editor/editor-types";
import { ApiError, api } from "@/services/api";
import type { Post, TiptapNode } from "@/types";

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export interface UseAutosaveOptions {
  initialPost: Post;
  post: Post;
  setPost: (next: Post) => void;
  form: EditorFormState;
  setForm: React.Dispatch<React.SetStateAction<EditorFormState>>;
  contentRef: MutableRefObject<TiptapNode | null>;
  setContentSnapshot: (doc: TiptapNode | null) => void;
  editorRef: MutableRefObject<Editor | null>;
  setSeedContent: (doc: TiptapNode | null) => void;
  setEditorKey: React.Dispatch<React.SetStateAction<number>>;
}

/**
 * Encapsulates autosave (1.5s debounce), version-conflict (409) checks,
 * local-first IndexedDB write-ahead crash recovery (500ms debounce),
 * online/offline retry, and React 19 StrictMode-safe dirty tracking.
 */
export function useAutosave({
  initialPost,
  setPost,
  form,
  setForm,
  contentRef,
  setContentSnapshot,
  editorRef,
  setSeedContent,
  setEditorKey,
}: UseAutosaveOptions) {
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(() =>
    initialPost.id ? new Date(initialPost.updatedAt) : null,
  );
  const [pendingRecovery, setPendingRecovery] = useState<DraftRecoveryRecord | null>(null);

  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

  const versionRef = useRef(initialPost.version);
  const postIdRef = useRef<string | null>(initialPost.id || null);
  const serverUpdatedAtRef = useRef<string | null>(
    initialPost.id ? initialPost.updatedAt : null,
  );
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
  const updateSaveState = useCallback((next: SaveState) => {
    saveStateRef.current = next;
    setSaveState(next);
  }, []);

  const pendingRecoveryRef = useRef<DraftRecoveryRecord | null>(null);
  useEffect(() => {
    pendingRecoveryRef.current = pendingRecovery;
  }, [pendingRecovery]);

  const lastSaveFailureRef = useRef<"offline" | "conflict" | "error" | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const bufferTimerRef = useRef<number | null>(null);
  // StrictMode-safe: only real identity changes after mount trigger dirty/autosave.
  const lastSeenFormRef = useRef(form);
  const suppressFormAutosaveRef = useRef(false);

  // Check IndexedDB (with localStorage fallback) once per article mount.
  useEffect(() => {
    let cancelled = false;
    void checkRecoveryAgainstServer(initialPost).then((record) => {
      if (!cancelled && record) {
        pendingRecoveryRef.current = record;
        setPendingRecovery(record);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialPost]);

  const markDirty = useCallback(() => {
    const current = saveStateRef.current;
    if (current === "conflict" || current === "saving") return;
    if (!navigator.onLine) {
      if (current !== "offline") updateSaveState("offline");
      return;
    }
    if (current !== "dirty") updateSaveState("dirty");
  }, [updateSaveState]);

  const buildDraftPayload = useCallback((formOverride?: EditorFormState) => {
    const current = formOverride ?? formRef.current;
    return {
      postId: postIdRef.current,
      title: current.title,
      excerpt: current.excerpt,
      contentJson: contentRef.current,
      form: current,
      version: postIdRef.current ? versionRef.current : null,
      baseUpdatedAt: serverUpdatedAtRef.current,
      savedAt: Date.now(),
    };
  }, [contentRef]);

  const flushRecoveryBuffer = useCallback(
    (formOverride?: EditorFormState, sync = false) => {
      if (pendingRecoveryRef.current) return;
      const current = formOverride ?? formRef.current;
      const payloadJson = JSON.stringify(payloadFromForm(current, contentRef.current));
      if (payloadJson === lastSavedRef.current) {
        void clearRecoveryDraft(postIdRef.current);
        return;
      }
      const record = buildDraftPayload(current);
      if (sync) flushRecoveryDraftSync(record);
      else void writeRecoveryDraft(record);
    },
    [buildDraftPayload, contentRef],
  );

  const scheduleRecoveryBuffer = useCallback(() => {
    if (bufferTimerRef.current !== null) window.clearTimeout(bufferTimerRef.current);
    bufferTimerRef.current = window.setTimeout(() => flushRecoveryBuffer(), 500);
  }, [flushRecoveryBuffer]);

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
      if (!manual && payloadJson === failedPayloadRef.current) return false;
      if (!navigator.onLine) {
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
          void clearRecoveryDraft(null);
          window.history.replaceState(null, "", `/admin/editor/${updated.id}`);
          if (!payload.slug && updated.slug) {
            savedPayloadJson = JSON.stringify({ ...payload, slug: updated.slug });
          }
          suppressFormAutosaveRef.current = true;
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
          void clearRecoveryDraft(updated.id);
        } else {
          flushRecoveryBuffer(currentForm);
        }
        updateSaveState(clean ? "saved" : navigator.onLine ? "dirty" : "offline");
        return true;
      } catch (err) {
        failedPayloadRef.current = payloadJson;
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
    [contentRef, flushRecoveryBuffer, setForm, setPost, updateSaveState],
  );

  const scheduleAutosave = useCallback(() => {
    if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => void save(false), 1500);
  }, [save]);

  const scheduleAutosaveRef = useRef(scheduleAutosave);
  useEffect(() => {
    scheduleAutosaveRef.current = scheduleAutosave;
  }, [scheduleAutosave]);

  useEffect(
    () => () => {
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      if (bufferTimerRef.current !== null) window.clearTimeout(bufferTimerRef.current);
    },
    [],
  );

  // Trigger dirty + local buffer + autosave only when form actually changes.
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

  useEffect(() => {
    if (saveState === "saved") return;
    const handler = (event: BeforeUnloadEvent) => {
      flushRecoveryBuffer(undefined, true);
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveState, flushRecoveryBuffer]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushRecoveryBuffer(undefined, true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [flushRecoveryBuffer]);

  useEffect(() => {
    const onOffline = () => {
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

  const dismissRecovery = useCallback(() => {
    const buffer = pendingRecoveryRef.current;
    pendingRecoveryRef.current = null;
    setPendingRecovery(null);
    if (buffer) void clearRecoveryDraft(buffer.postId);
    scheduleRecoveryBuffer();
  }, [scheduleRecoveryBuffer]);

  const restoreRecovery = useCallback(() => {
    const buffer = pendingRecoveryRef.current;
    if (!buffer) return;
    pendingRecoveryRef.current = null;
    setPendingRecovery(null);
    formRef.current = buffer.form;
    suppressFormAutosaveRef.current = true;
    setForm(buffer.form);
    contentRef.current = buffer.contentJson;
    setContentSnapshot(buffer.contentJson);
    const instance = editorRef.current;
    if (instance) {
      instance.commands.setContent((buffer.contentJson as never) ?? "", { emitUpdate: true });
    } else {
      setSeedContent(buffer.contentJson);
      setEditorKey((key) => key + 1);
    }
    markDirty();
    scheduleRecoveryBuffer();
    scheduleAutosave();
  }, [
    contentRef,
    editorRef,
    markDirty,
    scheduleAutosave,
    scheduleRecoveryBuffer,
    setContentSnapshot,
    setEditorKey,
    setForm,
    setSeedContent,
  ]);

  const reloadFromServer = useCallback(async () => {
    if (!postIdRef.current) return;
    try {
      const fresh = await api<Post>(`/admin/posts/${postIdRef.current}`);
      versionRef.current = fresh.version;
      serverUpdatedAtRef.current = fresh.updatedAt;
      pendingRecoveryRef.current = null;
      setPendingRecovery(null);
      void clearRecoveryDraft(fresh.id);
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
      setSeedContent(fresh.contentJson);
      setEditorKey((key) => key + 1);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not reload the article.");
    }
  }, [
    contentRef,
    setContentSnapshot,
    setEditorKey,
    setForm,
    setPost,
    setSeedContent,
    updateSaveState,
  ]);

  const runAction = useCallback(
    async (label: string, action: (id: string) => Promise<Post>): Promise<boolean> => {
      setNotice(null);
      setSaveError(null);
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
        if (
          JSON.stringify(payloadFromForm(formRef.current, contentRef.current)) ===
          lastSavedRef.current
        ) {
          void clearRecoveryDraft(updated.id);
        }
        setPost(updated);
        setNotice(label);
        return true;
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Action failed.");
        return false;
      }
    },
    [contentRef, save, setPost],
  );

  return {
    saveState,
    saveError,
    setSaveError,
    notice,
    lastSavedAt,
    isOnline,
    pendingRecovery,
    markDirty,
    scheduleRecoveryBuffer,
    scheduleAutosaveRef,
    save,
    dismissRecovery,
    restoreRecovery,
    reloadFromServer,
    runAction,
  };
}
