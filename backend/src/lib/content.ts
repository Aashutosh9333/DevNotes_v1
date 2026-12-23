// Helpers for Tiptap document JSON: plain-text extraction (search +
// reading time) and embedded-media discovery (post_media sync).

type Node = {
  type?: unknown;
  text?: unknown;
  attrs?: Record<string, unknown>;
  content?: unknown;
};

function isNode(v: unknown): v is Node {
  return typeof v === "object" && v !== null;
}

// Walks every node generically, so Batch 2 blocks (codeBlock, codeOutput,
// callout title is an attr and not indexed, details/detailsSummary,
// taskList/taskItem) are covered without per-type handling: code and
// output text is searchable, summaries and task text read as prose.
export function extractText(contentJson: unknown): string {
  const parts: string[] = [];
  const walk = (node: unknown): void => {
    if (!isNode(node)) return;
    if (typeof node.text === "string") parts.push(node.text);
    // Index captions & math formulas for full-text search without leaking raw Mermaid syntax noise.
    if (node.type === "mermaidBlock" && typeof node.attrs?.caption === "string") {
      parts.push(node.attrs.caption, " ");
    }
    if (
      (node.type === "inlineMath" || node.type === "blockMath") &&
      typeof node.attrs?.latex === "string"
    ) {
      parts.push(node.attrs.latex, " ");
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
      // Block boundaries become spaces so words never fuse together.
      parts.push(" ");
    }
  };
  walk(contentJson);
  return parts.join("").replace(/\s+/g, " ").trim();
}

export function readingTimeMinutes(contentText: string): number {
  const words = contentText ? contentText.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(1, Math.ceil(words / 200));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function extractMediaIds(contentJson: unknown): string[] {
  const ids = new Set<string>();
  const walk = (node: unknown): void => {
    if (!isNode(node)) return;
    if (node.type === "image" && node.attrs && typeof node.attrs.mediaId === "string") {
      if (UUID_RE.test(node.attrs.mediaId)) ids.add(node.attrs.mediaId);
    }
    if (Array.isArray(node.content)) for (const child of node.content) walk(child);
  };
  walk(contentJson);
  return [...ids];
}

export const emptyDoc = { type: "doc", content: [{ type: "paragraph" }] };
