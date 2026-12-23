"use client";

import type { Editor } from "@tiptap/react";
import { Check, TriangleAlert } from "lucide-react";
import { memo } from "react";
import type { HeadingItem } from "@/lib/content";
import { cn } from "@/lib/cn";
import type { SeoAuditItem } from "@/features/editor/derived";

/**
 * Positions of non-empty headings in document order — aligned with
 * extractHeadings() output (which skips empty headings and does not
 * descend into tables or details), so outline index i maps to
 * positions[i].
 */
export function headingPositions(editor: Editor): number[] {
  const positions: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "table" || node.type.name === "details") return false;
    if (node.type.name === "heading" && node.textContent.trim()) {
      positions.push(pos);
      return false;
    }
    return true;
  });
  return positions;
}

export function scrollToHeading(editor: Editor, index: number): void {
  const pos = headingPositions(editor)[index];
  if (pos === undefined) return;
  editor
    .chain()
    .focus()
    .setTextSelection(pos + 1)
    .scrollIntoView()
    .run();
  const dom = editor.view.nodeDOM(pos);
  if (dom instanceof HTMLElement) {
    dom.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

export const OutlinePanel = memo(function OutlinePanel({
  headings,
  onSelect,
}: {
  headings: HeadingItem[];
  onSelect: (index: number) => void;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5" aria-label="Outline">
      <h2 className="font-display text-base font-semibold text-ink">Outline</h2>
      {headings.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Headings you add will appear here. Type <span className="font-mono">##</span> or{" "}
          <span className="font-mono">/heading</span> in the editor.
        </p>
      ) : (
        <ul className="mt-2 space-y-0.5 text-sm">
          {headings.map((heading, index) => (
            <li key={heading.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                title={`Go to “${heading.text}”`}
                className={cn(
                  "block w-full truncate rounded-md px-2 py-1 text-left text-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-primary",
                  heading.level === 2 && "font-medium text-ink",
                )}
                style={{ paddingLeft: 8 + (heading.level - 2) * 14 }}
              >
                {heading.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});

export const SeoAuditPanel = memo(function SeoAuditPanel({ items }: { items: SeoAuditItem[] }) {
  return (
    <div className="mt-4 border-t border-border pt-4" aria-label="SEO audit">
      <h3 className="text-sm font-medium text-ink">SEO audit</h3>
      <ul className="mt-2 space-y-1.5 text-[13px]">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-2">
            {item.ok ? (
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-label="OK" />
            ) : (
              <TriangleAlert
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                aria-label="Needs attention"
              />
            )}
            <span className="min-w-0">
              <span className="text-ink">{item.label}</span>{" "}
              <span className="text-muted">— {item.hint}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
});
