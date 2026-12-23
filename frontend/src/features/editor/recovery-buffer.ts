import type { MediaAsset, TiptapNode } from "@/types";

/**
 * Local crash-recovery buffer (Batch 4).
 *
 * Decision: the buffer stores the FULL form (title, slug, excerpt, cover,
 * featured, categories, tags, SEO fields) plus the content document — not
 * just content+title — so a crash mid-SEO-edit recovers everything the
 * autosave payload would have carried. `coverMedia` is stored alongside
 * `coverMediaId` so the restored settings panel can render the cover
 * thumbnail without a refetch.
 *
 * One buffer per article, keyed by post id; a brand-new (unsaved) article
 * uses the stable "new" key. The buffer records its own `postId` and reads
 * verify it matches the article being opened, so a buffer can never be
 * restored into the wrong post. `version` / `serverUpdatedAt` record the
 * server state the edits were based on; restoring never adopts them as the
 * current version — the restored edits go through the normal autosave,
 * which PATCHes with the live server version and surfaces a 409 if the
 * article moved on meanwhile.
 *
 * All storage access is try/catch: quota errors, private-mode denial, or
 * corrupt JSON simply mean "no buffer", never a crashed editor.
 */

export interface RecoveryForm {
  title: string;
  slug: string;
  excerpt: string;
  coverMediaId: string | null;
  coverMedia: MediaAsset | null;
  isFeatured: boolean;
  categoryIds: string[];
  tagIds: string[];
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  robotsIndex: boolean;
  robotsFollow: boolean;
}

export interface RecoveryBuffer {
  /** Schema version of the stored buffer itself. */
  v: 1;
  /** Post the edits belong to; null for a not-yet-created article. */
  postId: string | null;
  /** Title at buffer time, for the restore banner. */
  title: string;
  /** Server version the edits were based on; null for a new article. */
  version: number | null;
  /** Server updatedAt the edits were based on; null for a new article. */
  serverUpdatedAt: string | null;
  /** Epoch ms when the buffer was last written (client clock). */
  savedAt: number;
  form: RecoveryForm;
  content: TiptapNode | null;
}

const KEY_PREFIX = "devnotes:recovery:";

export function recoveryKey(postId: string | null): string {
  return `${KEY_PREFIX}${postId ?? "new"}`;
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
  // Only the fields the studio renders are required; anything malformed
  // drops the thumbnail (coverMediaId still restores the cover itself).
  if (typeof media.id !== "string" || typeof media.url !== "string") return null;
  return media as MediaAsset;
}

/** Validate/coerce a parsed buffer; returns null for anything unusable. */
function coerceBuffer(value: unknown, expectedPostId: string | null): RecoveryBuffer | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.v !== 1) return null;
  // Wrong-post guard: the buffer must claim the article being opened
  // (null only for the new-article buffer).
  const postId = typeof raw.postId === "string" ? raw.postId : null;
  if (postId !== expectedPostId) return null;
  if (typeof raw.savedAt !== "number" || !Number.isFinite(raw.savedAt)) return null;
  if (!raw.form || typeof raw.form !== "object") return null;
  const form = raw.form as Record<string, unknown>;
  const content =
    raw.content &&
    typeof raw.content === "object" &&
    (raw.content as TiptapNode).type === "doc"
      ? (raw.content as TiptapNode)
      : null;
  return {
    v: 1,
    postId,
    title: asString(raw.title),
    version: typeof raw.version === "number" ? raw.version : null,
    serverUpdatedAt: typeof raw.serverUpdatedAt === "string" ? raw.serverUpdatedAt : null,
    savedAt: raw.savedAt,
    form: {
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
    },
    content,
  };
}

export function readRecoveryBuffer(postId: string | null): RecoveryBuffer | null {
  try {
    const raw = window.localStorage.getItem(recoveryKey(postId));
    if (!raw) return null;
    return coerceBuffer(JSON.parse(raw) as unknown, postId);
  } catch {
    return null;
  }
}

export function writeRecoveryBuffer(buffer: RecoveryBuffer): void {
  try {
    window.localStorage.setItem(recoveryKey(buffer.postId), JSON.stringify(buffer));
  } catch {
    // Quota exceeded / storage unavailable: recovery is best-effort and
    // must never interrupt typing or saving.
  }
}

export function clearRecoveryBuffer(postId: string | null): void {
  try {
    window.localStorage.removeItem(recoveryKey(postId));
  } catch {
    // Ignore — a stale buffer is re-validated against the server on load.
  }
}
