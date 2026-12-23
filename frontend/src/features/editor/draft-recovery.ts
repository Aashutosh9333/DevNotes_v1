import type { EditorFormState } from "@/features/editor/editor-types";
import { payloadFromForm } from "@/features/editor/editor-types";
import type { MediaAsset, Post, TiptapNode } from "@/types";
import { formFromPost } from "@/features/editor/editor-types";

/**
 * Local-first IndexedDB write-ahead draft recovery store (Milestone 1).
 *
 * Keyed by `postId ?? "new"` inside `devnotes-editor-recovery` DB (`drafts`
 * object store). Persists `{ title, excerpt, contentJson, form, version,
 * baseUpdatedAt, savedAt }` locally every 500ms of unsaved edits so crashes,
 * reloads, or API outages never lose text.
 *
 * Graceful degradation: if IndexedDB is unavailable (e.g. strict private
 * browsing or quota refusal), operations fall back cleanly to `localStorage`
 * and then to a harmless no-op so typing or saving is never interrupted.
 */

export interface DraftRecoveryRecord {
  key: string;
  v: 2;
  postId: string | null;
  title: string;
  excerpt: string;
  contentJson: TiptapNode | null;
  form: EditorFormState;
  version: number | null;
  baseUpdatedAt: string | null;
  savedAt: number;
}

const DB_NAME = "devnotes-editor-recovery";
const DB_VERSION = 1;
const STORE_NAME = "drafts";
const LEGACY_PREFIX = "devnotes:recovery:";

export function draftKey(postId: string | null): string {
  return postId ?? "new";
}

function lsKey(postId: string | null): string {
  return `${LEGACY_PREFIX}${draftKey(postId)}`;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function asCoverMedia(value: unknown): MediaAsset | null {
  if (!value || typeof value !== "object") return null;
  const media = value as Partial<MediaAsset>;
  if (typeof media.id !== "string" || typeof media.url !== "string") return null;
  return media as MediaAsset;
}

function coerceRecord(
  value: unknown,
  expectedPostId: string | null,
): DraftRecoveryRecord | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  // Accept both v2 (IndexedDB) and legacy v1 (localStorage) shapes.
  if (raw.v !== 2 && raw.v !== 1) return null;
  const postId = typeof raw.postId === "string" ? raw.postId : null;
  if (postId !== expectedPostId) return null;
  if (typeof raw.savedAt !== "number" || !Number.isFinite(raw.savedAt)) return null;
  if (!raw.form || typeof raw.form !== "object") return null;
  const form = raw.form as Record<string, unknown>;
  const contentRaw = raw.contentJson ?? raw.content;
  const contentJson =
    contentRaw &&
    typeof contentRaw === "object" &&
    (contentRaw as TiptapNode).type === "doc"
      ? (contentRaw as TiptapNode)
      : null;
  const baseUpdatedAt =
    typeof raw.baseUpdatedAt === "string"
      ? raw.baseUpdatedAt
      : typeof raw.serverUpdatedAt === "string"
        ? raw.serverUpdatedAt
        : null;
  const normalizedForm: EditorFormState = {
    title: asString(form.title),
    slug: asString(form.slug),
    excerpt: asString(form.excerpt),
    coverMediaId: typeof form.coverMediaId === "string" ? form.coverMediaId : null,
    coverMedia: asCoverMedia(form.coverMedia),
    isFeatured: form.isFeatured === true,
    categoryIds: asStringArray(form.categoryIds),
    tagIds: asStringArray(form.tagIds),
    seoTitle: asString(form.seoTitle),
    metaDescription: asString(form.metaDescription),
    canonicalUrl: asString(form.canonicalUrl),
    robotsIndex: form.robotsIndex !== false,
    robotsFollow: form.robotsFollow !== false,
  };
  return {
    key: draftKey(postId),
    v: 2,
    postId,
    title: asString(raw.title) || normalizedForm.title,
    excerpt: asString(raw.excerpt) || normalizedForm.excerpt,
    contentJson,
    form: normalizedForm,
    version: typeof raw.version === "number" ? raw.version : null,
    baseUpdatedAt,
    savedAt: raw.savedAt,
  };
}

function readLocalFallback(postId: string | null): DraftRecoveryRecord | null {
  try {
    const raw = window.localStorage.getItem(lsKey(postId));
    if (!raw) return null;
    return coerceRecord(JSON.parse(raw) as unknown, postId);
  } catch {
    return null;
  }
}

function writeLocalFallback(record: DraftRecoveryRecord): void {
  try {
    window.localStorage.setItem(lsKey(record.postId), JSON.stringify(record));
  } catch {
    // Private browsing / quota exceeded — ignore safely.
  }
}

function clearLocalFallback(postId: string | null): void {
  try {
    window.localStorage.removeItem(lsKey(postId));
  } catch {
    // Ignore.
  }
}

export async function readRecoveryDraft(
  postId: string | null,
): Promise<DraftRecoveryRecord | null> {
  if (typeof window === "undefined") return null;
  const db = await openDb();
  if (db) {
    try {
      const value = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(draftKey(postId));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      const coerced = coerceRecord(value, postId);
      if (coerced) return coerced;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  return readLocalFallback(postId);
}

export async function writeRecoveryDraft(record: Omit<DraftRecoveryRecord, "key" | "v">): Promise<void> {
  if (typeof window === "undefined") return;
  const full: DraftRecoveryRecord = {
    ...record,
    key: draftKey(record.postId),
    v: 2,
  };
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(full);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      // Mirror clearing legacy key once IndexedDB holds the authoritative copy.
      clearLocalFallback(record.postId);
      return;
    } catch {
      // Fall back to localStorage below.
    }
  }
  writeLocalFallback(full);
}

export async function clearRecoveryDraft(postId: string | null): Promise<void> {
  if (typeof window === "undefined") return;
  clearLocalFallback(postId);
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(draftKey(postId));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Best effort.
    }
  }
}

/**
 * Synchronous best-effort write for `beforeunload` / `visibilitychange`,
 * where async IndexedDB commits may be killed before completing.
 */
export function flushRecoveryDraftSync(record: Omit<DraftRecoveryRecord, "key" | "v">): void {
  if (typeof window === "undefined") return;
  const full: DraftRecoveryRecord = {
    ...record,
    key: draftKey(record.postId),
    v: 2,
  };
  writeLocalFallback(full);
  // Also fire IndexedDB write opportunistically.
  void writeRecoveryDraft(record);
}

/**
 * Compare a stored local draft against the fetched server copy.
 * Returns the draft only if it differs from the server payload AND has newer
 * edits (or is based on another version / is an unsaved new article).
 * Otherwise deletes the stale record automatically.
 */
export async function checkRecoveryAgainstServer(
  post: Post,
): Promise<DraftRecoveryRecord | null> {
  const postId = post.id || null;
  const record = await readRecoveryDraft(postId);
  if (!record) return null;

  const serverPayload = JSON.stringify(payloadFromForm(formFromPost(post), post.contentJson));
  const localPayload = JSON.stringify(payloadFromForm(record.form, record.contentJson));
  if (localPayload === serverPayload) {
    await clearRecoveryDraft(postId);
    return null;
  }

  const serverTime = post.id ? Date.parse(post.updatedAt) : Number.NaN;
  const newerThanServer =
    !post.id ||
    record.version !== post.version ||
    (Number.isFinite(serverTime) && record.savedAt > serverTime);
  if (!newerThanServer) {
    await clearRecoveryDraft(postId);
    return null;
  }
  return record;
}
