"use client";

import { renderJSONContentToReactElement } from "@tiptap/static-renderer/json/react";
import katex from "katex";
import { buildStaticMappings } from "@/components/content/static-renderer-mapping";
import { cn } from "@/lib/cn";
import { createHeadingIdAssigner } from "@/lib/content";
import { highlightCode } from "@/lib/highlight";
import type { TiptapNode } from "@/types";

const SAFE_PREVIEW_KATEX = {
  throwOnError: false,
  strict: "warn" as const,
  trust: false,
  maxExpand: 500,
};

function renderPreviewMath(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, { ...SAFE_PREVIEW_KATEX, displayMode });
  } catch {
    return latex;
  }
}

/**
 * Client-safe preview renderer used by Writing Studio Preview.
 * Shares the EXACT same `buildStaticMappings` as server-rendered
 * `ArticleStaticContent` (`/articles/[slug]`), using fast `lowlight`
 * instead of shipping Shiki wasm to the browser.
 */
export function ContentRenderer({
  doc,
  className,
}: {
  doc: TiptapNode | null;
  className?: string;
}) {
  if (!doc?.content?.length) {
    return <p className="text-muted italic">This article has no content yet.</p>;
  }
  const assignHeadingId = createHeadingIdAssigner();
  const mappings = buildStaticMappings({
    assignHeadingId,
    highlightFallback: highlightCode,
    renderMathHtml: renderPreviewMath,
  });
  const renderer = renderJSONContentToReactElement(mappings);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rendered = renderer({ content: doc as any });

  return <div className={cn("text-[16px]", className)}>{rendered}</div>;
}
