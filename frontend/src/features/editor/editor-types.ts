import { ApiError } from "@/services/api";
import type { MediaAsset, Post, TiptapNode } from "@/types";

export interface EditorFormState {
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

export type SaveState = "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

export function formFromPost(post: Post): EditorFormState {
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

export function payloadFromForm(
  form: EditorFormState,
  contentJson: TiptapNode | null,
): Record<string, unknown> {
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

/** A save failure the network caused (vs a validation/conflict response). */
export function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err instanceof ApiError) return err.status === 0 || err.code === "NETWORK_ERROR";
  return err instanceof TypeError;
}

export function blankPost(): Post {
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

export function formatSaveStatusText({
  saveState,
  savedTimeText,
  isOnline,
}: {
  saveState: SaveState;
  savedTimeText: string | null;
  isOnline: boolean;
}): string {
  switch (saveState) {
    case "saving":
      return "Saving…";
    case "dirty":
      return "Unsaved (Saved locally)";
    case "offline":
      return "Offline (Saved locally)";
    case "error":
      return "Save failed";
    case "conflict":
      return "Conflict detected";
    default:
      return savedTimeText
        ? `Saved ${savedTimeText}${isOnline ? "" : " · Offline"}`
        : "New article — not saved yet";
  }
}
