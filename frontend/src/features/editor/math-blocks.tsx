"use client";

import { InputRule } from "@tiptap/core";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import type { KatexOptions } from "katex";
import katex from "katex";
import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const INLINE_MATH_MAX_CHARS = 1_000;
export const BLOCK_MATH_MAX_CHARS = 4_000;

/** Locked safe KaTeX options — prevents macro DoS and HTML/URL injection. */
export const SAFE_KATEX_OPTIONS: KatexOptions = {
  throwOnError: false,
  strict: "warn",
  trust: false,
  maxExpand: 500,
};

export interface MathEditTarget {
  kind: "inline" | "block";
  pos: number;
  latex: string;
}

/**
 * Extended BlockMath adding a standard `$$...$$` input rule (upstream
 * @tiptap/extension-mathematics@3.35.3 ships with `$$$...$$$`).
 */
const DevnotesBlockMath = BlockMath.extend({
  addInputRules() {
    const parent = this.parent?.() ?? [];
    return [
      ...parent,
      new InputRule({
        find: /^\$\$([^$]+)\$\$$/,
        handler: ({ state, range, match }) => {
          const latex = match[1]?.trim();
          if (!latex) return;
          const { tr } = state;
          const $from = state.doc.resolve(range.from);
          const node = this.type.create({ latex: latex.slice(0, BLOCK_MATH_MAX_CHARS) });
          const replacementRange =
            $from.depth > 0 &&
            $from.parent.isTextblock &&
            range.from === $from.start() &&
            range.to === $from.end() &&
            $from.node(-1).canReplaceWith($from.index(-1), $from.indexAfter(-1), this.type)
              ? { from: $from.before(), to: $from.after() }
              : range;
          tr.replaceWith(replacementRange.from, replacementRange.to, node);
        },
      }),
    ];
  },
});

export function createMathExtensions(onEditMath?: (target: MathEditTarget) => void) {
  return [
    InlineMath.configure({
      katexOptions: { ...SAFE_KATEX_OPTIONS, displayMode: false },
      onClick: onEditMath
        ? (node, pos) =>
            onEditMath({
              kind: "inline",
              pos,
              latex: typeof node.attrs.latex === "string" ? node.attrs.latex : "",
            })
        : undefined,
    }),
    DevnotesBlockMath.configure({
      katexOptions: { ...SAFE_KATEX_OPTIONS, displayMode: true },
      onClick: onEditMath
        ? (node, pos) =>
            onEditMath({
              kind: "block",
              pos,
              latex: typeof node.attrs.latex === "string" ? node.attrs.latex : "",
            })
        : undefined,
    }),
  ];
}

/** Clean live-preview LaTeX editor dialog for both inlineMath and blockMath. */
export function MathEditorDialog({
  target,
  onClose,
  onSave,
  onDelete,
}: {
  target: MathEditTarget | null;
  onClose: () => void;
  onSave: (target: MathEditTarget, nextLatex: string) => void;
  onDelete: (target: MathEditTarget) => void;
}) {
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={target?.kind === "inline" ? "Edit inline math" : "Edit block equation"}
      description="Rendered safely with KaTeX (trust: false, maxExpand: 500)."
      className="max-w-lg"
    >
      {target && (
        <MathEditorForm
          key={`${target.kind}:${target.pos}:${target.latex}`}
          target={target}
          onClose={onClose}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </Dialog>
  );
}

function MathEditorForm({
  target,
  onClose,
  onSave,
  onDelete,
}: {
  target: MathEditTarget;
  onClose: () => void;
  onSave: (target: MathEditTarget, nextLatex: string) => void;
  onDelete: (target: MathEditTarget) => void;
}) {
  const [draft, setDraft] = useState(target.latex);
  const maxChars = target.kind === "inline" ? INLINE_MATH_MAX_CHARS : BLOCK_MATH_MAX_CHARS;

  const previewHtml = useMemo(() => {
    if (!draft.trim()) return "";
    try {
      return katex.renderToString(draft, {
        ...SAFE_KATEX_OPTIONS,
        displayMode: target.kind === "block",
      });
    } catch {
      return "";
    }
  }, [draft, target.kind]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="math-latex-input">
          LaTeX ({draft.length}/{maxChars})
        </Label>
        <Textarea
          id="math-latex-input"
          value={draft}
          maxLength={maxChars}
          autoFocus
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={
            target.kind === "inline"
              ? "O(n \\log n)"
              : "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}"
          }
          className="min-h-24 font-mono text-[13px]"
        />
      </div>

      <div className="rounded-xl border border-border bg-surface-subtle p-4">
        <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
          Live preview
        </p>
        <div className="devnotes-math-display overflow-x-auto text-center text-ink">
          {previewHtml ? (
            <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
          ) : (
            <span className="text-sm text-muted">Enter a LaTeX expression above.</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        {target.pos >= 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(target)}
            className="text-error-strong hover:bg-error-soft"
          >
            <Trash2 className="h-4 w-4" /> Remove
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!draft.trim()}
            onClick={() => onSave(target, draft.trim().slice(0, maxChars))}
          >
            Save formula
          </Button>
        </div>
      </div>
    </div>
  );
}
