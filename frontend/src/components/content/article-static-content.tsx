import { Node as TiptapNodeExt } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import katex from "katex";
import { buildStaticMappings } from "@/components/content/static-renderer-mapping";
import { cn } from "@/lib/cn";
import { createHeadingIdAssigner } from "@/lib/content";
import { precomputeArticleShiki } from "@/lib/shiki-server";
import type { TiptapNode } from "@/types";

/**
 * Server-only headless schema extensions for `@tiptap/static-renderer/pm/react`.
 * Zero React NodeViews, zero ProseMirror plugins, zero client editor JS.
 */

const StaticCodeBlock = TiptapNodeExt.create({
  name: "codeBlock",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,
  addAttributes() {
    return {
      language: { default: null },
      filename: { default: null },
      highlightLines: { default: null },
      wrap: { default: false },
      wrapLines: { default: false },
      lineNumbers: { default: false },
      showLineNumbers: { default: false },
    };
  },
  renderHTML() {
    return ["pre", ["code", 0]];
  },
});

const StaticCodeGroup = TiptapNodeExt.create({
  name: "codeGroup",
  group: "block",
  content: "codeBlock+",
  renderHTML() {
    return ["div", 0];
  },
});

const StaticCodeOutput = TiptapNodeExt.create({
  name: "codeOutput",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  addAttributes() {
    return {
      label: { default: "Output" },
      collapsed: { default: false },
      collapsible: { default: false },
    };
  },
  renderHTML() {
    return ["pre", ["code", 0]];
  },
});

const StaticMermaidBlock = TiptapNodeExt.create({
  name: "mermaidBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      code: { default: "" },
      caption: { default: null },
      height: { default: null },
    };
  },
  renderHTML() {
    return ["div"];
  },
});

const StaticInlineMath = TiptapNodeExt.create({
  name: "inlineMath",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { latex: { default: "" } };
  },
  renderHTML() {
    return ["span"];
  },
});

const StaticBlockMath = TiptapNodeExt.create({
  name: "blockMath",
  group: "block",
  atom: true,
  addAttributes() {
    return { latex: { default: "" } };
  },
  renderHTML() {
    return ["div"];
  },
});

const StaticCallout = TiptapNodeExt.create({
  name: "callout",
  group: "block",
  content: "block+",
  addAttributes() {
    return {
      variant: { default: "info" },
      title: { default: null },
    };
  },
  renderHTML() {
    return ["aside", 0];
  },
});

const StaticDetailsSummary = TiptapNodeExt.create({
  name: "detailsSummary",
  content: "text*",
  marks: "",
  renderHTML() {
    return ["summary", 0];
  },
});

const StaticDetails = TiptapNodeExt.create({
  name: "details",
  group: "block",
  content: "detailsSummary block+",
  addAttributes() {
    return { open: { default: false } };
  },
  renderHTML() {
    return ["details", 0];
  },
});

const StaticMediaImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: { default: null },
      caption: { default: null },
      width: { default: null },
      align: { default: null },
    };
  },
});

const StaticEmbed = TiptapNodeExt.create({
  name: "embed",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      provider: { default: "youtube" },
      embedId: { default: "" },
      title: { default: null },
    };
  },
  renderHTML() {
    return ["div"];
  },
});

const StaticSafeEmbed = StaticEmbed.extend({ name: "safeEmbed" });

const STATIC_EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    link: { openOnClick: false },
    underline: false,
    codeBlock: false,
  }),
  StaticCodeBlock,
  StaticCodeGroup,
  StaticCodeOutput,
  StaticMermaidBlock,
  StaticInlineMath,
  StaticBlockMath,
  StaticCallout,
  StaticDetails,
  StaticDetailsSummary,
  TaskList,
  TaskItem.configure({ nested: true }),
  StaticMediaImage,
  StaticEmbed,
  StaticSafeEmbed,
  TableKit,
];

const SAFE_SERVER_KATEX = {
  throwOnError: false,
  strict: "warn" as const,
  trust: false,
  maxExpand: 500,
};

function renderServerMath(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, { ...SAFE_SERVER_KATEX, displayMode });
  } catch {
    return latex;
  }
}

/**
 * Async Server Component for public `/articles/[slug]`.
 * Executes `@tiptap/static-renderer/pm/react`, Shiki dual-theme highlighting,
 * and KaTeX HTML generation 100% on the server:
 *   - 0 KB Tiptap/ProseMirror JS shipped to readers
 *   - 0 KB Shiki JS shipped to readers
 *   - 0 KB KaTeX JS shipped to readers
 *   - Mermaid JS lazy-loaded ONLY if the article contains a `mermaidBlock`
 */
export async function ArticleStaticContent({
  doc,
  className,
}: {
  doc: TiptapNode | null;
  className?: string;
}) {
  if (!doc?.content?.length) {
    return <p className="text-muted italic">This article has no content yet.</p>;
  }

  const shikiMap = await precomputeArticleShiki(doc);
  const assignHeadingId = createHeadingIdAssigner();
  const mappings = buildStaticMappings({
    assignHeadingId,
    shikiMap,
    renderMathHtml: renderServerMath,
  });

  const rendered = renderToReactElement({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    content: doc as any,
    extensions: STATIC_EXTENSIONS,
    options: mappings,
  });

  return <div className={cn("text-[16px]", className)}>{rendered}</div>;
}
