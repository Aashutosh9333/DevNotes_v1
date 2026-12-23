import {
  CircleCheck,
  Info,
  Lightbulb,
  Network,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { CodeBlock, type ShikiCodeResultClient } from "@/components/content/code-block";
import { CodeGroupTabs } from "@/components/content/code-group";
import { ImageLightbox } from "@/components/content/image-lightbox";
import { MermaidDiagramClient } from "@/components/content/mermaid-diagram-client";
import { OutputBlock } from "@/components/content/output-block";
import { cn } from "@/lib/cn";
import { embedLabel, embedSrc, type EmbedProvider } from "@/lib/embed";
import { safeHref } from "@/lib/content";
import type { HastNode } from "@/lib/highlight";

/**
 * Shared allowlisted static-renderer node & mark mappings (Milestone 2).
 * Used identically by:
 *  - Server Component `ArticleStaticContent` (`@tiptap/static-renderer/pm/react`)
 *    with Shiki dual-theme tokens & server-rendered KaTeX HTML (0 KB editor/KaTeX JS).
 *  - Client Preview `ContentRenderer` (`@tiptap/static-renderer/json/react`)
 *    with fast `lowlight` fallback & preview KaTeX HTML.
 */

export const CALLOUT_STYLES: Record<string, string> = {
  info: "border-primary/40 bg-pill/60 text-ink",
  note: "border-primary/40 bg-pill/60 text-ink",
  warning: "border-warning/50 bg-warning-soft text-warning-strong",
  success: "border-success/50 bg-success-soft text-success-strong",
  tip: "border-accent-cyan/50 bg-surface-subtle text-ink",
  danger: "border-error/50 bg-error-soft text-error-strong",
  architecture: "border-accent-purple/50 bg-surface-subtle text-ink",
};

const CALLOUT_ICONS: Record<string, LucideIcon> = {
  info: Info,
  note: Info,
  tip: Lightbulb,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: OctagonAlert,
  architecture: Network,
};

function cellSpan(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 1
    ? Math.min(value, 50)
    : undefined;
}

/** Works for both ProseMirror Node (`node.type.name`) and JSONContent (`node.type`). */
export function getNodeType(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const t = (node as { type?: unknown }).type;
  if (typeof t === "string") return t;
  if (t && typeof t === "object" && "name" in t && typeof (t as { name?: unknown }).name === "string") {
    return (t as { name: string }).name;
  }
  return "";
}

/** Extract plain text from either a ProseMirror Node or a JSONContent node. */
export function getNodeText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: unknown; textContent?: unknown; content?: unknown };
  if (typeof n.text === "string") return n.text;
  if (typeof n.textContent === "string") return n.textContent;
  const content = n.content;
  if (Array.isArray(content)) return content.map(getNodeText).join("");
  if (content && typeof (content as { forEach?: unknown }).forEach === "function") {
    const parts: string[] = [];
    (content as { forEach: (cb: (child: unknown) => void) => void }).forEach((child) => {
      parts.push(getNodeText(child));
    });
    return parts.join("");
  }
  return "";
}

function getChildrenArray(node: unknown): unknown[] {
  if (!node || typeof node !== "object") return [];
  const content = (node as { content?: unknown }).content;
  if (Array.isArray(content)) return content;
  if (content && typeof (content as { forEach?: unknown }).forEach === "function") {
    const items: unknown[] = [];
    (content as { forEach: (cb: (child: unknown) => void) => void }).forEach((child) => {
      items.push(child);
    });
    return items;
  }
  return [];
}

export function codeBlockLookupKey(
  index: number,
  code: string,
  language: string | null,
  highlightLines?: string | null,
): string {
  return `${index}:${language ?? "plaintext"}:${highlightLines ?? ""}:${code.length}`;
}

export interface StaticMappingContext {
  assignHeadingId: (text: string) => string;
  /** Optional server-precomputed Shiki tokens keyed by `codeBlockLookupKey`. */
  shikiMap?: Record<string, ShikiCodeResultClient | null>;
  /** Optional `lowlight` fallback for Writing Studio Preview. */
  highlightFallback?: (code: string, language: string | null) => HastNode[] | null;
  /** Renders KaTeX HTML safely (precomputed on server for public pages). */
  renderMathHtml: (latex: string, displayMode: boolean) => string;
  /**
   * Optional precomputed set of heading IDs that belong to `extractHeadings()`
   * so headings inside excluded containers (tables/details) do not drift TOC IDs.
   */
  isExcludedParent?: (parent: unknown) => boolean;
}

const EXCLUDED_PARENT_TYPES = new Set([
  "table",
  "tableRow",
  "tableCell",
  "tableHeader",
  "details",
]);

function renderCodeBlockNode(
  node: { attrs?: Record<string, unknown> },
  ctx: StaticMappingContext,
  codeIndexRef: { value: number },
  embedded = false,
): ReactNode {
  const attrs = node.attrs ?? {};
  const language =
    typeof attrs.language === "string" && attrs.language ? attrs.language : null;
  const filename = typeof attrs.filename === "string" ? attrs.filename : null;
  const highlightLines =
    typeof attrs.highlightLines === "string" ? attrs.highlightLines : null;
  const wrap = attrs.wrapLines === true || attrs.wrap === true;
  const lineNumbers = attrs.showLineNumbers === true || attrs.lineNumbers === true;
  const code = getNodeText(node);
  const idx = codeIndexRef.value;
  codeIndexRef.value += 1;

  const lookupKey = codeBlockLookupKey(idx, code, language, highlightLines);
  const shiki = ctx.shikiMap ? (ctx.shikiMap[lookupKey] ?? null) : null;
  const highlighted = !shiki && ctx.highlightFallback ? ctx.highlightFallback(code, language) : null;

  return (
    <CodeBlock
      key={`${lookupKey}-w${wrap ? 1 : 0}-ln${lineNumbers ? 1 : 0}`}
      code={code}
      language={language}
      filename={filename}
      highlightLines={highlightLines}
      wrap={wrap}
      lineNumbers={lineNumbers}
      highlighted={highlighted}
      shiki={shiki}
      embedded={embedded}
    />
  );
}

export function buildStaticMappings(ctx: StaticMappingContext) {
  const codeIndexRef = { value: 0 };

  const renderEmbed = ({ node }: { node: { attrs?: Record<string, unknown> } }) => {
    const provider = node.attrs?.provider as EmbedProvider;
    const src = embedSrc(provider, node.attrs?.embedId);
    if (!src) return null;
    const title =
      typeof node.attrs?.title === "string" && node.attrs.title.trim()
        ? node.attrs.title.trim()
        : embedLabel(provider);
    return (
      <figure className="my-6">
        <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-surface-subtle">
          <iframe
            src={src}
            title={title}
            loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full border-0"
          />
        </div>
        {typeof node.attrs?.title === "string" && node.attrs.title.trim() && (
          <figcaption className="mt-2 text-center text-[13px] text-muted">
            {node.attrs.title.trim()}
          </figcaption>
        )}
      </figure>
    );
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nodeMapping: Record<string, (props: any) => ReactNode> = {
    doc: ({ children }) => <>{children}</>,
    text: ({ node }) => getNodeText(node),
    paragraph: ({ children }) => (
      <p className="my-4 leading-7 text-ink/90">{children}</p>
    ),
    heading: ({ node, parent, children }) => {
      const level = typeof node?.attrs?.level === "number" ? node.attrs.level : 2;
      const text = getNodeText(node).trim();
      const parentType = getNodeType(parent);
      const excluded = ctx.isExcludedParent
        ? ctx.isExcludedParent(parent)
        : EXCLUDED_PARENT_TYPES.has(parentType);
      const id = text && !excluded ? ctx.assignHeadingId(text) : undefined;
      if (level <= 2) {
        return (
          <h2
            id={id}
            className="mt-10 mb-3 scroll-mt-24 font-display text-[26px] font-bold tracking-tight text-ink"
          >
            {children}
          </h2>
        );
      }
      if (level === 3) {
        return (
          <h3
            id={id}
            className="mt-8 mb-2 scroll-mt-24 font-display text-xl font-semibold text-ink"
          >
            {children}
          </h3>
        );
      }
      return (
        <h4
          id={id}
          className="mt-6 mb-2 scroll-mt-24 font-display text-base font-semibold text-ink"
        >
          {children}
        </h4>
      );
    },
    bulletList: ({ children }) => (
      <ul className="my-4 list-disc space-y-1.5 pl-6 leading-7 text-ink/90 marker:text-primary">
        {children}
      </ul>
    ),
    orderedList: ({ node, children }) => (
      <ol
        start={typeof node?.attrs?.start === "number" ? node.attrs.start : undefined}
        className="my-4 list-decimal space-y-1.5 pl-6 leading-7 text-ink/90 marker:text-primary"
      >
        {children}
      </ol>
    ),
    listItem: ({ children }) => <li className="[&>p]:my-0">{children}</li>,
    blockquote: ({ children }) => (
      <blockquote className="my-6 border-l-4 border-primary bg-surface-subtle/60 px-5 py-3 text-ink/90 italic [&>p]:my-1">
        {children}
      </blockquote>
    ),
    horizontalRule: () => <hr className="my-8 border-border" />,
    hardBreak: () => <br />,
    codeBlock: ({ node }) => renderCodeBlockNode(node, ctx, codeIndexRef, false),
    codeGroup: ({ node }) => {
      const codeBlocks = getChildrenArray(node).filter(
        (child) => getNodeType(child) === "codeBlock",
      ) as Array<{ attrs?: Record<string, unknown> }>;
      if (codeBlocks.length === 0) return null;
      const tabs = codeBlocks.map((block) => {
        const fn = typeof block.attrs?.filename === "string" ? block.attrs.filename.trim() : "";
        const lang = typeof block.attrs?.language === "string" ? block.attrs.language.trim() : "";
        return fn || lang || "code";
      });
      const panels = codeBlocks.map((block) =>
        renderCodeBlockNode(block, ctx, codeIndexRef, true),
      );
      return (
        <CodeGroupTabs
          tabs={tabs}
          panels={panels}
          useLightSurface={Boolean(ctx.shikiMap)}
        />
      );
    },
    codeOutput: ({ node }) => {
      const attrs = node?.attrs ?? {};
      const defaultCollapsed = attrs.collapsed === true;
      const collapsible = attrs.collapsible === true || defaultCollapsed;
      return (
        <OutputBlock
          text={getNodeText(node)}
          label={typeof attrs.label === "string" && attrs.label ? attrs.label : "Output"}
          collapsible={collapsible}
          defaultCollapsed={defaultCollapsed}
        />
      );
    },
    mermaidBlock: ({ node }) => {
      const code = typeof node?.attrs?.code === "string" ? node.attrs.code : "";
      if (!code.trim()) return null;
      const caption =
        typeof node?.attrs?.caption === "string" && node.attrs.caption.trim()
          ? node.attrs.caption.trim()
          : null;
      const height =
        typeof node?.attrs?.height === "number" ? node.attrs.height : null;
      return <MermaidDiagramClient code={code} caption={caption} height={height} />;
    },
    inlineMath: ({ node }) => {
      const latex = typeof node?.attrs?.latex === "string" ? node.attrs.latex : "";
      if (!latex) return null;
      const html = ctx.renderMathHtml(latex, false);
      return (
        <span
          className="inline-block max-w-full overflow-x-auto align-middle"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    },
    blockMath: ({ node }) => {
      const latex = typeof node?.attrs?.latex === "string" ? node.attrs.latex : "";
      if (!latex) return null;
      const html = ctx.renderMathHtml(latex, true);
      return (
        <div
          className="devnotes-math-display my-6 overflow-x-auto rounded-xl border border-border bg-surface-subtle/50 px-4 py-4 text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    },
    taskList: ({ children }) => (
      <ul className="my-4 space-y-1.5 leading-7 text-ink/90">{children}</ul>
    ),
    taskItem: ({ node, children }) => {
      const checked = node?.attrs?.checked === true;
      return (
        <li className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={checked}
            disabled
            aria-label={checked ? "Completed task" : "Pending task"}
            className="mt-[7px] h-4 w-4 shrink-0 accent-[var(--primary)]"
          />
          <div className={cn("min-w-0 flex-1 [&>p]:my-0", checked && "text-muted line-through")}>
            {children}
          </div>
        </li>
      );
    },
    details: ({ node, children }) => (
      <details
        open={node?.attrs?.open === true}
        className="group my-6 rounded-xl border border-border bg-surface px-5 py-3 [&>p]:my-2"
      >
        {children}
      </details>
    ),
    detailsSummary: ({ children }) => (
      <summary className="cursor-pointer font-semibold text-ink marker:text-primary">
        {children}
      </summary>
    ),
    image: ({ node }) => {
      const attrs = node?.attrs ?? {};
      const src = typeof attrs.src === "string" ? attrs.src : null;
      if (!src || !safeHref(src)) return null;
      const alt = typeof attrs.alt === "string" ? attrs.alt : "";
      const caption =
        typeof attrs.caption === "string" && attrs.caption.trim()
          ? attrs.caption
          : typeof attrs.title === "string" && attrs.title.trim()
            ? attrs.title
            : null;
      const width = attrs.width === "wide" || attrs.width === "full" ? attrs.width : null;
      const align = attrs.align === "left" || attrs.align === "right" ? attrs.align : null;
      return (
        <figure
          className={cn(
            "my-6 flex flex-col",
            width === "wide" &&
              "relative left-1/2 w-[min(56rem,calc(100vw-2rem))] -translate-x-1/2",
            width === "full" &&
              "relative left-1/2 w-[min(72rem,calc(100vw-2rem))] -translate-x-1/2",
            align === "left" ? "items-start" : align === "right" ? "items-end" : "items-center",
          )}
        >
          <ImageLightbox
            src={src}
            alt={alt}
            caption={caption}
            className={cn("max-w-full", width || !align ? "w-full" : "w-auto")}
          />
          {caption && (
            <figcaption
              className={cn(
                "mt-2 text-[13px] text-muted",
                align === "left" ? "text-left" : align === "right" ? "text-right" : "text-center",
              )}
            >
              {caption}
            </figcaption>
          )}
        </figure>
      );
    },
    embed: renderEmbed,
    safeEmbed: renderEmbed,
    table: ({ node, children }) => {
      const rows = getChildrenArray(node);
      const hasHeader = rows.length > 0 && getChildrenArray(rows[0]).some((c) => getNodeType(c) === "tableHeader");
      return (
        <div className="my-6 w-full overflow-x-auto rounded-xl border border-border">
          <table className={cn("w-full min-w-[480px] text-left text-sm", !hasHeader && "border-t-0")}>
            <tbody className="divide-y divide-border">{children}</tbody>
          </table>
        </div>
      );
    },
    tableRow: ({ children }) => <tr>{children}</tr>,
    tableHeader: ({ node, children }) => (
      <th
        colSpan={cellSpan(node?.attrs?.colspan)}
        rowSpan={cellSpan(node?.attrs?.rowspan)}
        className="bg-surface-subtle px-4 py-2.5 font-semibold text-ink [&>p]:my-0"
      >
        {children}
      </th>
    ),
    tableCell: ({ node, children }) => (
      <td
        colSpan={cellSpan(node?.attrs?.colspan)}
        rowSpan={cellSpan(node?.attrs?.rowspan)}
        className="px-4 py-2.5 text-ink/90 [&>p]:my-0"
      >
        {children}
      </td>
    ),
    callout: ({ node, children }) => {
      const rawVariant = typeof node?.attrs?.variant === "string" ? node.attrs.variant : "info";
      const variant = rawVariant in CALLOUT_STYLES ? rawVariant : "info";
      const title = typeof node?.attrs?.title === "string" ? node.attrs.title.trim() : "";
      const Icon = CALLOUT_ICONS[variant];
      return (
        <aside
          className={cn("my-6 rounded-xl border-l-4 px-5 py-3 [&>p]:my-1", CALLOUT_STYLES[variant])}
        >
          {title && (
            <p className="mb-1 flex items-center gap-2 font-semibold">
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {title}
            </p>
          )}
          {children}
        </aside>
      );
    },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markMapping: Record<string, (props: any) => ReactNode> = {
    bold: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
    italic: ({ children }) => <em>{children}</em>,
    strike: ({ children }) => <s>{children}</s>,
    code: ({ children }) => (
      <code className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-mono text-[0.85em] text-primary">
        {children}
      </code>
    ),
    link: ({ mark, children }) => {
      const href = safeHref(mark?.attrs?.href);
      if (!href) return <>{children}</>;
      const external = /^https?:\/\//i.test(href);
      return (
        <a
          href={href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        >
          {children}
        </a>
      );
    },
  };

  return {
    nodeMapping,
    markMapping,
    unhandledNode: ({ children }: { children?: ReactNode }) => <>{children}</>,
    unhandledMark: ({ children }: { children?: ReactNode }) => <>{children}</>,
  };
}
