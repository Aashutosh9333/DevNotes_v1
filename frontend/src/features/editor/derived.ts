"use client";

import { useEffect, useState } from "react";
import { countWords, extractHeadings, type HeadingItem } from "@/lib/content";
import type { TiptapNode } from "@/types";

/**
 * Returns `value` delayed by `delayMs` of quiet time. Used for derived
 * panels (word count, outline, SEO counters/audit) so typing in the
 * editor does not recompute or re-render them on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export interface DerivedContent {
  words: number;
  readingMinutes: number;
  headings: HeadingItem[];
}

export function deriveContent(doc: TiptapNode | null): DerivedContent {
  const words = countWords(doc);
  return {
    words,
    readingMinutes: Math.max(1, Math.ceil(words / 200)),
    headings: extractHeadings(doc),
  };
}

export interface SeoAuditItem {
  id: string;
  label: string;
  ok: boolean;
  hint: string;
}

export interface SeoSnapshot {
  title: string;
  seoTitle: string;
  metaDescription: string;
  excerpt: string;
  hasCover: boolean;
  words: number;
  headingCount: number;
}

/** Lightweight, honest SEO checks — lengths and presence only, no score theatre. */
export function seoAudit(snapshot: SeoSnapshot): SeoAuditItem[] {
  const effectiveTitle = snapshot.seoTitle.trim() || snapshot.title.trim();
  const effectiveDescription = snapshot.metaDescription.trim() || snapshot.excerpt.trim();
  return [
    {
      id: "title",
      label: "SEO title length",
      ok: effectiveTitle.length >= 15 && effectiveTitle.length <= 60,
      hint: `${effectiveTitle.length}/60 characters${snapshot.seoTitle.trim() ? "" : " (article title)"}`,
    },
    {
      id: "description",
      label: "Meta description length",
      ok: effectiveDescription.length >= 50 && effectiveDescription.length <= 160,
      hint: `${effectiveDescription.length}/160 characters${snapshot.metaDescription.trim() ? "" : " (excerpt)"}`,
    },
    {
      id: "cover",
      label: "Cover image",
      ok: snapshot.hasCover,
      hint: snapshot.hasCover
        ? "Set — used in cards and social previews"
        : "Missing — cards fall back to no image",
    },
    {
      id: "headings",
      label: "Headings",
      ok: snapshot.headingCount > 0,
      hint:
        snapshot.headingCount > 0
          ? `${snapshot.headingCount} heading${snapshot.headingCount === 1 ? "" : "s"} in the outline`
          : "No H2/H3 yet — long articles need structure",
    },
    {
      id: "words",
      label: "Article length",
      ok: snapshot.words >= 300,
      hint: `${snapshot.words} words${snapshot.words >= 300 ? "" : " — under 300 is thin for search"}`,
    },
  ];
}
