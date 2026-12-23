import { z } from "zod";

/**
 * Allowlist validator for Tiptap `contentJson` (Batch 5 hardening).
 *
 * The editor (frontend/src/features/editor/{extensions,technical-blocks,
 * media-blocks}.tsx, frontend/src/lib/embed.ts) and the public renderer
 * (frontend/src/components/content/renderer.tsx) agree on exactly this
 * node/mark set; this schema is the backend copy of that contract, so a
 * hand-crafted API payload can never store a document the renderer would
 * have to guess at.
 *
 * Rules:
 * - Unknown node/mark TYPES are rejected (400). Underline is not a real
 *   mark here (StarterKit runs with `underline: false`), so it rejects too.
 * - Unknown ATTRS (and unknown keys on a node) are stripped, not rejected,
 *   for forward compatibility with newer editor builds.
 * - Attrs the editor sends as `null` (language, filename, caption, title,
 *   width, align, mediaId, …) are nullable; legacy docs that omit the
 *   newer attrs entirely (seed articles: codeBlock {language} only,
 *   callout {variant} only, image {src,alt,title,mediaId}) still pass.
 * - Link hrefs mirror the editor's `safeHref`: http(s)://, mailto:,
 *   site-relative `/path` and `#anchor` (internal links are an editor
 *   feature); javascript:/data:/vbscript:, protocol-relative `//host`
 *   and backslash tricks reject. Image srcs are http(s):// or a
 *   site-relative `/uploads/…` path; data:/blob: reject. URLs carrying
 *   embedded credentials reject.
 * - Embeds store provider + id only, never a raw URL; ids are validated
 *   with the same strict regexes as frontend/src/lib/embed.ts.
 * - Size limits (iterative pre-check, before the recursive parse, so a
 *   deeply nested payload cannot exhaust the stack): ≤5000 typed nodes,
 *   ≤20 node levels, ≤1,000,000 total text characters. A 3,000+ word
 *   article is ~20k characters and a few hundred nodes, far below these.
 *   The 2 MB express.json body limit caps total JSON size on top.
 */

export const CONTENT_LIMITS = {
  maxNodes: 5000,
  maxDepth: 20,
  maxTextChars: 1_000_000,
  /** Any object/array nesting (attrs junk included), stack-safety bound. */
  maxStructuralDepth: 64,
  /** Total visited values, bounds unknown-attr junk the stripper walks. */
  maxValues: 40_000,
} as const;

const MAX_TEXT_NODE_CHARS = 200_000;
const MAX_URL_CHARS = 2048;

/* ------------------------------------------------------------------ */
/* URL validation                                                      */
/* ------------------------------------------------------------------ */

/** Whitespace, control characters and backslashes never belong in a URL. */
function hasUnsafeUrlChars(value: string): boolean {
  if (/\s/.test(value)) return true;
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code <= 0x20 || code === 0x7f || ch === "\\") return true;
  }
  return false;
}

function parseHttpUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.length > 0 &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

/** Mirrors frontend safeHref, plus credential rejection. */
export function isSafeLinkHref(value: string): boolean {
  if (!value || hasUnsafeUrlChars(value)) return false;
  if (value.startsWith("#")) return true;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (/^mailto:/i.test(value)) {
    try {
      const url = new URL(value);
      return url.protocol === "mailto:" && url.pathname.length > 0;
    } catch {
      return false;
    }
  }
  return parseHttpUrl(value);
}

export function isSafeImageSrc(value: string): boolean {
  if (!value || hasUnsafeUrlChars(value)) return false;
  if (value.startsWith("/uploads/")) {
    // No traversal out of the uploads root, raw or percent-encoded.
    return !/(^|\/)\.\.(\/|$)/.test(value) && !/%2e%2e/i.test(value);
  }
  return parseHttpUrl(value);
}

const linkHref = z
  .string()
  .trim()
  .max(MAX_URL_CHARS)
  .refine(isSafeLinkHref, { message: "Link href must be http(s), mailto, /path or #anchor" });

const imageSrc = z
  .string()
  .trim()
  .max(MAX_URL_CHARS)
  .refine(isSafeImageSrc, { message: "Image src must be http(s) or /uploads/…" });

/* ------------------------------------------------------------------ */
/* Attr helpers                                                        */
/* ------------------------------------------------------------------ */

/** String attr the editor may send as null or omit (legacy docs). */
const nullableString = (max: number) => z.string().max(max).nullable().optional();
/** Boolean attr; null tolerated, renderer checks `=== true`. */
const nullableBool = z.boolean().nullable().optional();
/** Attrs object for nodes that carry none: unknown attrs strip away. */
const noAttrs = z.object({}).optional();

/* ------------------------------------------------------------------ */
/* Marks                                                               */
/* ------------------------------------------------------------------ */

const plainMark = (type: "bold" | "italic" | "strike" | "code") =>
  z.object({ type: z.literal(type), attrs: noAttrs });

const linkMark = z.object({
  type: z.literal("link"),
  attrs: z.object({
    href: linkHref,
    target: z.enum(["_blank", "_self", "_parent", "_top"]).nullable().optional(),
    rel: nullableString(200),
    class: nullableString(200),
  }),
});

const markSchema = z.discriminatedUnion("type", [
  plainMark("bold"),
  plainMark("italic"),
  plainMark("strike"),
  plainMark("code"),
  linkMark,
]);

/* ------------------------------------------------------------------ */
/* Inline nodes                                                        */
/* ------------------------------------------------------------------ */

const textNode = z.object({
  type: z.literal("text"),
  text: z.string().max(MAX_TEXT_NODE_CHARS),
  marks: z.array(markSchema).max(8).optional(),
});

const hardBreakNode = z.object({ type: z.literal("hardBreak"), attrs: noAttrs });

const inlineNode = z.discriminatedUnion("type", [textNode, hardBreakNode]);
const inlineContent = () => z.array(inlineNode).optional();
/** Code/output/summary bodies: text only (marks, if present, are allowlisted). */
const textContent = () => z.array(textNode).optional();

/* ------------------------------------------------------------------ */
/* Block nodes (recursive via getters; content optional because       */
/* Tiptap omits empty content arrays)                                  */
/* ------------------------------------------------------------------ */

const paragraphNode = z.object({
  type: z.literal("paragraph"),
  attrs: noAttrs,
  get content() {
    return inlineContent();
  },
});

const headingNode = z.object({
  type: z.literal("heading"),
  // Editor stores 2–4 (title is the H1); 1–6 accepted so a legacy doc
  // re-saved from the editor never 400s — the renderer clamps to h2–h4.
  attrs: z
    .object({ level: z.number().int().min(1).max(6).nullable().optional() })
    .optional(),
  get content() {
    return inlineContent();
  },
});

const blockquoteNode = z.object({
  type: z.literal("blockquote"),
  attrs: noAttrs,
  get content() {
    return z.array(blockNode).optional();
  },
});

const listItemNode = z.object({
  type: z.literal("listItem"),
  attrs: noAttrs,
  get content() {
    return z.array(blockNode).optional();
  },
});

const bulletListNode = z.object({
  type: z.literal("bulletList"),
  attrs: noAttrs,
  get content() {
    return z.array(listItemNode).optional();
  },
});

const orderedListNode = z.object({
  type: z.literal("orderedList"),
  attrs: z
    .object({ start: z.number().int().min(0).max(100_000).nullable().optional() })
    .optional(),
  get content() {
    return z.array(listItemNode).optional();
  },
});

const taskItemNode = z.object({
  type: z.literal("taskItem"),
  attrs: z.object({ checked: nullableBool }).optional(),
  get content() {
    return z.array(blockNode).optional();
  },
});

const taskListNode = z.object({
  type: z.literal("taskList"),
  attrs: noAttrs,
  get content() {
    return z.array(taskItemNode).optional();
  },
});

const horizontalRuleNode = z.object({
  type: z.literal("horizontalRule"),
  attrs: noAttrs,
});

const codeBlockNode = z.object({
  type: z.literal("codeBlock"),
  attrs: z
    .object({
      language: nullableString(64),
      filename: nullableString(255),
      wrap: nullableBool,
      lineNumbers: nullableBool,
    })
    .optional(),
  get content() {
    return textContent();
  },
});

const codeOutputNode = z.object({
  type: z.literal("codeOutput"),
  attrs: z
    .object({ label: nullableString(120), collapsible: nullableBool })
    .optional(),
  get content() {
    return textContent();
  },
});

const calloutNode = z.object({
  type: z.literal("callout"),
  attrs: z
    .object({
      variant: z
        .enum(["info", "tip", "success", "warning", "danger", "architecture"])
        .nullable()
        .optional(),
      title: nullableString(300),
    })
    .optional(),
  get content() {
    return z.array(blockNode).optional();
  },
});

const detailsSummaryNode = z.object({
  type: z.literal("detailsSummary"),
  attrs: noAttrs,
  get content() {
    return textContent();
  },
});

const detailsNode = z.object({
  type: z.literal("details"),
  attrs: z.object({ open: nullableBool }).optional(),
  get content() {
    // detailsSummary first, then blocks; order tolerated (renderer is).
    return z.array(z.discriminatedUnion("type", [detailsSummaryNode, ...blockNodes])).optional();
  },
});

const imageNode = z.object({
  type: z.literal("image"),
  attrs: z.object({
    src: imageSrc,
    alt: nullableString(1000),
    title: nullableString(1000),
    caption: nullableString(2000),
    width: z.enum(["wide", "full"]).nullable().optional(),
    align: z.enum(["left", "right"]).nullable().optional(),
    mediaId: nullableString(128),
  }),
});

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CODEPEN_ID_RE = /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9]{1,64}$/;

const embedNode = z.object({
  type: z.literal("embed"),
  attrs: z
    .object({
      provider: z.enum(["youtube", "codepen"]),
      embedId: z.string().max(160),
      title: nullableString(300),
    })
    .superRefine((attrs, ctx) => {
      const valid =
        attrs.provider === "youtube"
          ? YOUTUBE_ID_RE.test(attrs.embedId)
          : CODEPEN_ID_RE.test(attrs.embedId);
      if (!valid) {
        ctx.addIssue({
          code: "custom",
          path: ["embedId"],
          message: `Invalid ${attrs.provider} embed id`,
        });
      }
    }),
});

const tableCellAttrs = z
  .object({
    colspan: z.number().int().min(1).max(50).nullable().optional(),
    rowspan: z.number().int().min(1).max(50).nullable().optional(),
    colwidth: z.array(z.number().int().min(1).max(10_000)).max(100).nullable().optional(),
  })
  .optional();

const tableHeaderNode = z.object({
  type: z.literal("tableHeader"),
  attrs: tableCellAttrs,
  get content() {
    return z.array(blockNode).optional();
  },
});

const tableCellNode = z.object({
  type: z.literal("tableCell"),
  attrs: tableCellAttrs,
  get content() {
    return z.array(blockNode).optional();
  },
});

const tableRowNode = z.object({
  type: z.literal("tableRow"),
  attrs: noAttrs,
  get content() {
    return z.array(z.discriminatedUnion("type", [tableHeaderNode, tableCellNode])).optional();
  },
});

const tableNode = z.object({
  type: z.literal("table"),
  attrs: noAttrs,
  get content() {
    return z.array(tableRowNode).optional();
  },
});

const blockNodes = [
  paragraphNode,
  headingNode,
  blockquoteNode,
  bulletListNode,
  orderedListNode,
  taskListNode,
  horizontalRuleNode,
  codeBlockNode,
  codeOutputNode,
  calloutNode,
  detailsNode,
  imageNode,
  embedNode,
  tableNode,
] as const;

const blockNode = z.discriminatedUnion("type", [...blockNodes]);

const docNode = z.object({
  type: z.literal("doc"),
  attrs: noAttrs,
  get content() {
    return z.array(blockNode).optional();
  },
});

/* ------------------------------------------------------------------ */
/* Size limits: iterative pre-check before the recursive parse        */
/* ------------------------------------------------------------------ */

function checkLimits(value: unknown, ctx: z.RefinementCtx): void {
  let nodes = 0;
  let values = 0;
  let textChars = 0;
  // Explicit stack: [value, nodeDepth, structuralDepth]. Node depth only
  // grows through `content` children (doc = 1); structural depth grows
  // through every object/array so junk attrs cannot nest unboundedly.
  const stack: Array<[unknown, number, number]> = [[value, 1, 1]];
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });

  while (stack.length > 0) {
    const [current, nodeDepth, structuralDepth] = stack.pop() as [
      unknown,
      number,
      number,
    ];
    values += 1;
    if (values > CONTENT_LIMITS.maxValues) {
      fail(`contentJson exceeds ${CONTENT_LIMITS.maxValues} values`);
      return;
    }
    if (structuralDepth > CONTENT_LIMITS.maxStructuralDepth) {
      fail(`contentJson nesting exceeds ${CONTENT_LIMITS.maxStructuralDepth} levels`);
      return;
    }
    if (Array.isArray(current)) {
      for (const item of current) stack.push([item, nodeDepth, structuralDepth + 1]);
      continue;
    }
    if (typeof current !== "object" || current === null) continue;

    const record = current as Record<string, unknown>;
    if (typeof record.type === "string") {
      nodes += 1;
      if (nodes > CONTENT_LIMITS.maxNodes) {
        fail(`contentJson exceeds ${CONTENT_LIMITS.maxNodes} nodes`);
        return;
      }
      if (nodeDepth > CONTENT_LIMITS.maxDepth) {
        fail(`contentJson exceeds ${CONTENT_LIMITS.maxDepth} node levels`);
        return;
      }
    }
    if (typeof record.text === "string") {
      textChars += record.text.length;
      if (textChars > CONTENT_LIMITS.maxTextChars) {
        fail(`contentJson exceeds ${CONTENT_LIMITS.maxTextChars} text characters`);
        return;
      }
    }
    for (const [key, child] of Object.entries(record)) {
      if (key === "content" && Array.isArray(child)) {
        for (const item of child) stack.push([item, nodeDepth + 1, structuralDepth + 2]);
      } else {
        stack.push([child, nodeDepth, structuralDepth + 1]);
      }
    }
  }
}

/**
 * Full contentJson schema: size pre-check, then the recursive allowlist.
 * Unknown attrs are stripped from the parsed output that gets stored.
 */
export const contentJsonSchema = z.unknown().superRefine(checkLimits).pipe(docNode);

export type ContentJson = z.infer<typeof docNode>;
