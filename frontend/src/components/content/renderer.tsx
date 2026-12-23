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
import { CodeBlock } from "@/components/content/code-block";
import { OutputBlock } from "@/components/content/output-block";
import { SafeImage } from "@/components/ui/safe-image";
import { createHeadingIdAssigner, nodeText, safeHref } from "@/lib/content";
import { embedLabel, embedSrc, type EmbedProvider } from "@/lib/embed";
import { highlightCode } from "@/lib/highlight";
import { cn } from "@/lib/cn";
import type { TiptapNode } from "@/types";

/**
 * Allowlisted renderer for Tiptap JSON (contract node/mark set only).
 * Unknown nodes render their children; unknown marks are dropped.
 * Safe in server components except the code-block copy button.
 */

const calloutStyles: Record<string, string> = {
  info: "border-primary/40 bg-pill/60 text-ink",
  warning: "border-warning/50 bg-warning-soft text-warning-strong",
  success: "border-success/50 bg-success-soft text-success-strong",
  tip: "border-accent-cyan/50 bg-surface-subtle text-ink",
  danger: "border-error/50 bg-error-soft text-error-strong",
  architecture: "border-accent-purple/50 bg-surface-subtle text-ink",
};

const calloutIcons: Record<string, LucideIcon> = {
  info: Info,
  tip: Lightbulb,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: OctagonAlert,
  architecture: Network,
};

/** Merged-cell span from table attrs, clamped to a sane range. */
function cellSpan(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 1
    ? Math.min(value, 50)
    : undefined;
}

function renderMarks(node: TiptapNode, key: string): ReactNode {
  let content: ReactNode = node.text ?? "";
  for (const mark of node.marks ?? []) {
    switch (mark.type) {
      case "bold":
        content = (
          <strong key={`${key}-b`} className="font-semibold text-ink">
            {content}
          </strong>
        );
        break;
      case "italic":
        content = <em key={`${key}-i`}>{content}</em>;
        break;
      case "strike":
        content = <s key={`${key}-s`}>{content}</s>;
        break;
      case "code":
        content = (
          <code
            key={`${key}-c`}
            className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-mono text-[0.85em] text-primary"
          >
            {content}
          </code>
        );
        break;
      case "link": {
        const href = safeHref(mark.attrs?.href);
        if (href) {
          const external = /^https?:\/\//i.test(href);
          content = (
            <a
              key={`${key}-a`}
              href={href}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
            >
              {content}
            </a>
          );
        }
        break;
      }
      default:
        break;
    }
  }
  return content;
}

/**
 * Node types whose subtree extractHeadings() does not descend into.
 * Headings inside them must not consume ids from the shared assigner,
 * or every later duplicate heading would drift from its TOC entry.
 */
const HEADING_EXCLUDED = new Set(["table", "details", "codeBlock", "codeOutput"]);

function renderChildren(
  nodes: TiptapNode[] | undefined,
  assignHeadingId: (text: string) => string,
  keyPrefix: string,
  inExcluded = false,
): ReactNode[] {
  return (nodes ?? []).map((node, index) =>
    renderNode(node, assignHeadingId, `${keyPrefix}-${index}`, inExcluded),
  );
}

function renderNode(
  node: TiptapNode,
  assignHeadingId: (text: string) => string,
  key: string,
  inExcluded = false,
): ReactNode {
  const childExcluded = inExcluded || HEADING_EXCLUDED.has(node.type);
  switch (node.type) {
    case "text":
      return <span key={key}>{renderMarks(node, key)}</span>;
    case "paragraph":
      return (
        <p key={key} className="my-4 leading-7 text-ink/90">
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </p>
      );
    case "heading": {
      const level = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
      const text = nodeText(node).trim();
      // Mirror extractHeadings(): only non-empty headings outside
      // tables/details/code/output get (and consume) a TOC id.
      const id = text && !inExcluded ? assignHeadingId(text) : undefined;
      const children = renderChildren(node.content, assignHeadingId, key, childExcluded);
      if (level <= 2)
        return (
          <h2
            key={key}
            id={id}
            className="mt-10 mb-3 scroll-mt-24 font-display text-[26px] font-bold tracking-tight text-ink"
          >
            {children}
          </h2>
        );
      if (level === 3)
        return (
          <h3
            key={key}
            id={id}
            className="mt-8 mb-2 scroll-mt-24 font-display text-xl font-semibold text-ink"
          >
            {children}
          </h3>
        );
      return (
        <h4
          key={key}
          id={id}
          className="mt-6 mb-2 scroll-mt-24 font-display text-base font-semibold text-ink"
        >
          {children}
        </h4>
      );
    }
    case "bulletList":
      return (
        <ul
          key={key}
          className="my-4 list-disc space-y-1.5 pl-6 leading-7 text-ink/90 marker:text-primary"
        >
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </ul>
      );
    case "orderedList":
      return (
        <ol
          key={key}
          className="my-4 list-decimal space-y-1.5 pl-6 leading-7 text-ink/90 marker:text-primary"
        >
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </ol>
      );
    case "listItem":
      return (
        <li key={key} className="[&>p]:my-0">
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </li>
      );
    case "blockquote":
      return (
        <blockquote
          key={key}
          className="my-6 border-l-4 border-primary bg-surface-subtle/60 px-5 py-3 text-ink/90 italic [&>p]:my-1"
        >
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </blockquote>
      );
    case "codeBlock": {
      // Legacy docs carry only { language }; filename/wrap/lineNumbers
      // default off. Highlighting runs here (server) via the shared
      // lowlight registry; tokens render as React elements.
      const language =
        typeof node.attrs?.language === "string" && node.attrs.language
          ? node.attrs.language
          : null;
      const code = nodeText(node);
      return (
        <CodeBlock
          key={`${key}-wrap-${node.attrs?.wrap === true}`}
          code={code}
          language={language}
          filename={typeof node.attrs?.filename === "string" ? node.attrs.filename : null}
          wrap={node.attrs?.wrap === true}
          lineNumbers={node.attrs?.lineNumbers === true}
          highlighted={highlightCode(code, language)}
        />
      );
    }
    case "codeOutput":
      return (
        <OutputBlock
          key={key}
          text={nodeText(node)}
          label={
            typeof node.attrs?.label === "string" && node.attrs.label
              ? node.attrs.label
              : "Output"
          }
          collapsible={node.attrs?.collapsible === true}
        />
      );
    case "taskList":
      return (
        <ul key={key} className="my-4 space-y-1.5 leading-7 text-ink/90">
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </ul>
      );
    case "taskItem": {
      const checked = node.attrs?.checked === true;
      return (
        <li key={key} className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={checked}
            disabled
            aria-label={checked ? "Completed task" : "Pending task"}
            className="mt-[7px] h-4 w-4 shrink-0 accent-[var(--primary)]"
          />
          <div className={cn("min-w-0 flex-1 [&>p]:my-0", checked && "text-muted line-through")}>
            {renderChildren(node.content, assignHeadingId, key, childExcluded)}
          </div>
        </li>
      );
    }
    case "details": {
      const [summaryNode, ...body] = node.content ?? [];
      const hasSummary = summaryNode?.type === "detailsSummary";
      return (
        <details
          key={key}
          open={node.attrs?.open === true}
          className="group my-6 rounded-xl border border-border bg-surface px-5 py-3"
        >
          <summary className="cursor-pointer font-semibold text-ink marker:text-primary">
            {hasSummary ? nodeText(summaryNode) : "Details"}
          </summary>
          <div className="[&>p]:my-2">
            {renderChildren(hasSummary ? body : (node.content ?? []), assignHeadingId, key, childExcluded)}
          </div>
        </details>
      );
    }
    case "detailsSummary":
      // Only meaningful inside details; standalone renders its text.
      return <span key={key}>{renderChildren(node.content, assignHeadingId, key, childExcluded)}</span>;
    case "horizontalRule":
      return <hr key={key} className="my-8 border-border" />;
    case "image": {
      const src = typeof node.attrs?.src === "string" ? node.attrs.src : null;
      if (!src || !safeHref(src)) return null;
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      // caption (Batch 3) wins; legacy docs carry the caption in title.
      const caption =
        typeof node.attrs?.caption === "string" && node.attrs.caption.trim()
          ? node.attrs.caption
          : typeof node.attrs?.title === "string" && node.attrs.title.trim()
            ? node.attrs.title
            : null;
      const width =
        node.attrs?.width === "wide" || node.attrs?.width === "full" ? node.attrs.width : null;
      const align =
        node.attrs?.align === "left" || node.attrs?.align === "right" ? node.attrs.align : null;
      if (!width && !align) {
        // Legacy/default rendering, unchanged.
        return (
          <figure key={key} className="my-6">
            <SafeImage src={src} alt={alt} className="w-full rounded-xl border border-border" />
            {caption && (
              <figcaption className="mt-2 text-center text-[13px] text-muted">
                {caption}
              </figcaption>
            )}
          </figure>
        );
      }
      return (
        <figure
          key={key}
          className={cn(
            "my-6 flex flex-col",
            // wide/full break out of the prose column, capped to the
            // viewport so they can never cause page-level overflow.
            width === "wide" &&
              "relative left-1/2 w-[min(56rem,calc(100vw-2rem))] -translate-x-1/2",
            width === "full" &&
              "relative left-1/2 w-[min(72rem,calc(100vw-2rem))] -translate-x-1/2",
            align === "left" ? "items-start" : align === "right" ? "items-end" : "items-center",
          )}
        >
          <SafeImage
            src={src}
            alt={alt}
            className={cn(
              "max-w-full rounded-xl border border-border",
              width ? "w-full" : "w-auto",
            )}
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
    }
    case "embed": {
      // Src is rebuilt from validated provider+embedId only; a raw URL
      // in the document is never rendered. Invalid attrs render nothing.
      const provider = node.attrs?.provider as EmbedProvider;
      const src = embedSrc(provider, node.attrs?.embedId);
      if (!src) return null;
      const title =
        typeof node.attrs?.title === "string" && node.attrs.title.trim()
          ? node.attrs.title.trim()
          : embedLabel(provider);
      return (
        <figure key={key} className="my-6">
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
    }
    case "table": {
      const rows = node.content ?? [];
      const hasHeaderRow = rows[0]?.content?.some((cell) => cell.type === "tableHeader");
      return (
        <div key={key} className="my-6 w-full overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[480px] text-left text-sm">
            {hasHeaderRow && (
              <thead>{renderChildren(rows.slice(0, 1), assignHeadingId, `${key}-head`, childExcluded)}</thead>
            )}
            <tbody className="divide-y divide-border">
              {renderChildren(
                hasHeaderRow ? rows.slice(1) : rows,
                assignHeadingId,
                `${key}-body`,
                childExcluded,
              )}
            </tbody>
          </table>
        </div>
      );
    }
    case "tableRow":
      return <tr key={key}>{renderChildren(node.content, assignHeadingId, key, childExcluded)}</tr>;
    case "tableHeader":
      return (
        <th
          key={key}
          colSpan={cellSpan(node.attrs?.colspan)}
          rowSpan={cellSpan(node.attrs?.rowspan)}
          className="bg-surface-subtle px-4 py-2.5 font-semibold text-ink [&>p]:my-0"
        >
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </th>
      );
    case "tableCell":
      return (
        <td
          key={key}
          colSpan={cellSpan(node.attrs?.colspan)}
          rowSpan={cellSpan(node.attrs?.rowspan)}
          className="px-4 py-2.5 text-ink/90 [&>p]:my-0"
        >
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </td>
      );
    case "callout": {
      const variant =
        typeof node.attrs?.variant === "string" && node.attrs.variant in calloutStyles
          ? node.attrs.variant
          : "info";
      const title = typeof node.attrs?.title === "string" ? node.attrs.title.trim() : "";
      const Icon = calloutIcons[variant];
      return (
        <aside
          key={key}
          className={cn("my-6 rounded-xl border-l-4 px-5 py-3 [&>p]:my-1", calloutStyles[variant])}
        >
          {/* Legacy callouts have no title and render exactly as before. */}
          {title && (
            <p className="mb-1 flex items-center gap-2 font-semibold">
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {title}
            </p>
          )}
          {renderChildren(node.content, assignHeadingId, key, childExcluded)}
        </aside>
      );
    }
    case "hardBreak":
      return <br key={key} />;
    default:
      // Unknown node: render children only, never raw HTML.
      return <span key={key}>{renderChildren(node.content, assignHeadingId, key, childExcluded)}</span>;
  }
}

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
  return (
    <div className={cn("text-[16px]", className)}>
      {renderChildren(doc.content, assignHeadingId, "root")}
    </div>
  );
}
