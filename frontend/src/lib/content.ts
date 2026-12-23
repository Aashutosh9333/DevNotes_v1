import { slugify } from "@/lib/format";
import type { TiptapNode } from "@/types";

export interface HeadingItem {
  id: string;
  level: number;
  text: string;
}

export function nodeText(node: TiptapNode): string {
  if (node.type === "text") return node.text ?? "";
  return (node.content ?? []).map(nodeText).join("");
}

/**
 * Deterministic heading ids shared by the renderer and the TOC:
 * slugified heading text, de-duplicated with -2, -3, … suffixes.
 * Both sides must feed the assigner the same headings in the same order:
 * non-empty headings outside tables/details/code/output (extractHeadings
 * below and the renderer's excluded-ancestor tracking enforce this).
 */
export function createHeadingIdAssigner(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = slugify(text) || "section";
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  };
}

export function extractHeadings(doc: TiptapNode | null | undefined): HeadingItem[] {
  if (!doc?.content) return [];
  const assign = createHeadingIdAssigner();
  const headings: HeadingItem[] = [];
  const walk = (nodes: TiptapNode[]) => {
    for (const node of nodes) {
      if (node.type === "heading") {
        const text = nodeText(node).trim();
        if (text) {
          const rawLevel = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
          headings.push({
            id: assign(text),
            // Clamp exactly as the renderer does (<=2 renders h2, >=4 h4)
            // so TOC/outline indentation matches the rendered heading.
            level: Math.min(4, Math.max(2, rawLevel)),
            text,
          });
        }
      } else if (
        node.content &&
        // Headings inside tables, collapsed details, or code/output blocks
        // are not article sections (detailsSummary is never a heading).
        node.type !== "table" &&
        node.type !== "details" &&
        node.type !== "codeBlock" &&
        node.type !== "codeGroup" &&
        node.type !== "codeOutput" &&
        node.type !== "mermaidBlock" &&
        node.type !== "blockMath"
      ) {
        walk(node.content);
      }
    }
  };
  walk(doc.content);
  return headings;
}

export function countWords(doc: TiptapNode | null | undefined): number {
  if (!doc) return 0;
  // Prose words only: code/output text is not reading time. Task items,
  // callouts and details summaries count like normal prose.
  const parts: string[] = [];
  const walk = (node: TiptapNode) => {
    if (node.type === "codeBlock" || node.type === "codeOutput") return;
    if (node.type === "text") parts.push(node.text ?? "");
    for (const child of node.content ?? []) walk(child);
    if (node.content) parts.push(" ");
  };
  walk(doc);
  const text = parts.join("").trim();
  return text ? text.split(/\s+/).length : 0;
}

export function extractPlainText(doc: TiptapNode | null | undefined, maxLength = 155): string {
  if (!doc) return "";
  const parts: string[] = [];
  const walk = (node: TiptapNode) => {
    if (node.type === "codeBlock" || node.type === "codeOutput") return;
    if (node.type === "text") parts.push(node.text ?? "");
    for (const child of node.content ?? []) walk(child);
    if (node.content) parts.push(" ");
  };
  walk(doc);
  const normalized = parts.join("").replace(/\s+/g, " ").trim();
  return normalized.length > maxLength ? normalized.slice(0, maxLength).trimEnd() : normalized;
}

export function safeHref(href: unknown): string | null {
  if (typeof href !== "string" || !href.trim()) return null;
  const value = href.trim();
  // Block protocol-relative (//evil.com) and backslash tricks (/\evil.com)
  // as well as javascript:/data: schemes.
  if (/^(\/\/|\/\\)/.test(value) || value.includes("\\")) return null;
  if (/^(https?:\/\/|mailto:|\/(?![\/\\])|#)/i.test(value)) return value;
  return null;
}
