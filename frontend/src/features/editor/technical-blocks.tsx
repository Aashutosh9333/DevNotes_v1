"use client";

/**
 * Batch 2 technical blocks — node definitions + editor NodeViews.
 *
 * Node shapes (editor ⇄ renderer lockstep; backend validator lands in
 * Batch 5 and must allow exactly these):
 *
 *   codeBlock   attrs { language: string|null, filename: string|null,
 *                       wrap: boolean=false, lineNumbers: boolean=false }
 *               content: text* (code)   [legacy docs: { language } only]
 *   codeOutput  attrs { label: string="Output", collapsible: boolean=false }
 *               content: text* (code, no marks)
 *   callout     attrs { variant: info|tip|success|warning|danger|architecture,
 *                       title: string|null }
 *               content: block+         [legacy docs: { variant } only]
 *   details     attrs { open: boolean=false }  (open = expanded for readers;
 *               the editor always shows the body so it stays editable)
 *               content: detailsSummary block+
 *   detailsSummary  content: text* (no marks)
 *   taskList    content: taskItem+      (from @tiptap/extension-task-list)
 *   taskItem    attrs { checked: boolean=false }
 *               content: paragraph block* (nested taskList allowed)
 */

import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import {
  Check,
  ChevronDown,
  CircleCheck,
  Code2,
  Copy,
  Files,
  Hash,
  Info,
  Lightbulb,
  Network,
  OctagonAlert,
  Plus,
  Terminal,
  Trash2,
  TriangleAlert,
  WrapText,
  type LucideIcon,
} from "lucide-react";
import { memo, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { CODE_LANGUAGES, HIGHLIGHT_LINES_RE, lowlight } from "@/lib/highlight";

export type CalloutVariant =
  | "info"
  | "note"
  | "tip"
  | "success"
  | "warning"
  | "danger"
  | "architecture";

export const CALLOUT_VARIANTS: { value: CalloutVariant; label: string; icon: LucideIcon }[] = [
  { value: "info", label: "Info", icon: Info },
  { value: "note", label: "Note", icon: Info },
  { value: "tip", label: "Tip", icon: Lightbulb },
  { value: "success", label: "Success", icon: CircleCheck },
  { value: "warning", label: "Warning", icon: TriangleAlert },
  { value: "danger", label: "Danger", icon: OctagonAlert },
  { value: "architecture", label: "Architecture", icon: Network },
];

export function calloutMeta(variant: unknown) {
  return CALLOUT_VARIANTS.find((v) => v.value === variant) ?? CALLOUT_VARIANTS[0];
}

export const CODE_OUTPUT_LABELS = ["Output", "Terminal Output", "Response"] as const;

export function codeOutputNode() {
  return {
    type: "codeOutput",
    attrs: { label: "Output", collapsible: false },
    content: [{ type: "text", text: "Output…" }],
  };
}

/**
 * Insert a codeOutput block. When the cursor is inside a codeBlock (or an
 * existing codeOutput) it lands directly below that block — the common
 * "show what this code prints" flow; otherwise at the cursor.
 */
export function insertCodeOutput(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const type = $from.node(depth).type.name;
    if (type === "codeBlock" || type === "codeOutput") {
      const after = $from.after(depth);
      return editor
        .chain()
        .focus()
        .insertContentAt(after, codeOutputNode())
        .setTextSelection(after + 1)
        .run();
    }
  }
  return editor.chain().focus().insertContent(codeOutputNode()).run();
}

export function detailsNode() {
  return {
    type: "details",
    attrs: { open: false },
    content: [
      { type: "detailsSummary", content: [{ type: "text", text: "Summary" }] },
      { type: "paragraph", content: [{ type: "text", text: "Details…" }] },
    ],
  };
}

/** Text input bound to a node attr: local state while typing, commit on change. */
function useAttrText(value: string | null, commit: (next: string | null) => void) {
  const [local, setLocal] = useState(value ?? "");
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setLocal(value ?? "");
  }, [value]);
  return {
    value: local,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      setLocal(value ?? "");
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      setLocal(event.target.value);
      commit(event.target.value.trim() ? event.target.value : null);
    },
  };
}

function useCopyFeedback() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return { copied, copy };
}

const headerBtn =
  "inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-primary";

/* ------------------------------------------------------------------ */
/* Code block                                                          */
/* ------------------------------------------------------------------ */

const CodeBlockView = memo(function CodeBlockView({
  node,
  updateAttributes,
  editor,
  getPos,
}: NodeViewProps) {
  const language = (node.attrs.language as string | null) ?? null;
  const wrap = Boolean(node.attrs.wrapLines ?? node.attrs.wrap);
  const lineNumbers = Boolean(node.attrs.showLineNumbers ?? node.attrs.lineNumbers);
  const { copied, copy } = useCopyFeedback();
  const listId = useId();
  const [languageDraft, setLanguageDraft] = useState(language ?? "");
  const languageFocused = useRef(false);
  useEffect(() => {
    if (!languageFocused.current) setLanguageDraft(language ?? "");
  }, [language]);
  const filename = useAttrText((node.attrs.filename as string | null) ?? null, (next) =>
    updateAttributes({ filename: next ? next.slice(0, 120) : null }),
  );
  const highlightLines = useAttrText(
    (node.attrs.highlightLines as string | null) ?? null,
    (next) => {
      if (next === null || HIGHLIGHT_LINES_RE.test(next)) {
        updateAttributes({ highlightLines: next });
      }
    },
  );
  const lineCount = node.textContent.split("\n").length;

  function commitLanguage(raw: string) {
    const value = raw.trim().toLowerCase();
    if (!value) {
      updateAttributes({ language: null });
      setLanguageDraft("");
    } else if ((CODE_LANGUAGES as readonly string[]).includes(value) || lowlight.registered(value)) {
      updateAttributes({ language: value });
      setLanguageDraft(value);
    } else {
      setLanguageDraft(language ?? "");
    }
  }

  function insertOutputBelow() {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (pos === undefined) return;
    const after = pos + node.nodeSize;
    editor
      .chain()
      .focus()
      .insertContentAt(after, codeOutputNode())
      .setTextSelection(after + 1)
      .run();
  }

  return (
    <NodeViewWrapper className="devnotes-codeblock my-6 overflow-hidden rounded-xl bg-code-surface">
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-3 py-1.5"
      >
        <Code2 className="h-4 w-4 shrink-0 text-white/60" aria-hidden />
        <input
          aria-label="Code language"
          list={listId}
          value={languageDraft}
          placeholder="plaintext"
          spellCheck={false}
          onFocus={() => {
            languageFocused.current = true;
          }}
          onChange={(event) => {
            setLanguageDraft(event.target.value);
            const value = event.target.value.trim().toLowerCase();
            if (value && lowlight.registered(value)) updateAttributes({ language: value });
          }}
          onBlur={(event) => {
            languageFocused.current = false;
            commitLanguage(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
          }}
          className="h-7 w-28 rounded-md bg-white/5 px-2 font-mono text-[12px] text-white/85 placeholder:text-white/40 focus:outline-2 focus:outline-primary"
        />
        <datalist id={listId}>
          {CODE_LANGUAGES.map((lang) => (
            <option key={lang} value={lang} />
          ))}
        </datalist>
        <input
          aria-label="Filename (optional)"
          placeholder="filename (optional)"
          spellCheck={false}
          maxLength={120}
          {...filename}
          className="h-7 min-w-0 flex-1 rounded-md bg-transparent px-2 font-mono text-[12px] text-white/70 placeholder:text-white/35 focus:bg-white/5 focus:outline-2 focus:outline-primary sm:max-w-44"
        />
        <input
          aria-label="Highlight lines (e.g. 3,5-7)"
          placeholder="hl: 3,5-7"
          spellCheck={false}
          maxLength={60}
          {...highlightLines}
          className="h-7 w-24 rounded-md bg-white/5 px-2 font-mono text-[11px] text-white/75 placeholder:text-white/35 focus:outline-2 focus:outline-primary"
        />
        <span className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            title="Insert output block below"
            aria-label="Insert output block below"
            onClick={insertOutputBelow}
            className={cn(headerBtn, "text-white/70 hover:bg-white/10 hover:text-white")}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Output</span>
          </button>
          <button
            type="button"
            title="Toggle line wrap"
            aria-label="Toggle line wrap"
            aria-pressed={wrap}
            onClick={() => updateAttributes({ wrapLines: !wrap, wrap: !wrap })}
            className={cn(
              headerBtn,
              wrap ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
            )}
          >
            <WrapText className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Toggle line numbers"
            aria-label="Toggle line numbers"
            aria-pressed={lineNumbers}
            onClick={() =>
              updateAttributes({ showLineNumbers: !lineNumbers, lineNumbers: !lineNumbers })
            }
            className={cn(
              headerBtn,
              lineNumbers
                ? "bg-white/15 text-white"
                : "text-white/70 hover:bg-white/10 hover:text-white",
            )}
          >
            <Hash className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Copy code"
            onClick={() => copy(node.textContent)}
            className={cn(headerBtn, "text-white/70 hover:bg-white/10 hover:text-white")}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </span>
      </div>
      <div className="flex overflow-x-auto">
        {lineNumbers && (
          <div
            contentEditable={false}
            aria-hidden
            className="shrink-0 py-4 pr-3 pl-4 text-right font-mono text-[13px] leading-6 text-white/30 select-none"
          >
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
        )}
        <pre
          className={cn(
            "min-w-0 flex-1 p-4 font-mono text-[13px] leading-6 text-[#e6e9f5]",
            lineNumbers && "pl-1",
            wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "overflow-x-auto",
          )}
        >
          <NodeViewContent<'code'> as="code" />
        </pre>
      </div>
    </NodeViewWrapper>
  );
});

/**
 * CodeBlockLowlight + DEVNOTES attrs (filename/wrap/lineNumbers) and the
 * header NodeView. StarterKit's plain codeBlock is disabled in
 * extensions.ts so this is the only `codeBlock` node; legacy
 * { language } docs load unchanged (new attrs default null/false).
 */
export const DevnotesCodeBlock = CodeBlockLowlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      filename: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-filename"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.filename ? { "data-filename": attributes.filename } : {},
      },
      highlightLines: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-highlight-lines"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.highlightLines ? { "data-highlight-lines": attributes.highlightLines } : {},
      },
      wrap: {
        default: false,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-wrap") === "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.wrap ? { "data-wrap": "true" } : {},
      },
      wrapLines: {
        default: false,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-wrap-lines") === "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.wrapLines ? { "data-wrap-lines": "true" } : {},
      },
      lineNumbers: {
        default: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-line-numbers") === "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.lineNumbers ? { "data-line-numbers": "true" } : {},
      },
      showLineNumbers: {
        default: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-show-line-numbers") === "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.showLineNumbers ? { "data-show-line-numbers": "true" } : {},
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
});

/* ------------------------------------------------------------------ */
/* Code group (multi-file 2–6 tabs)                                    */
/* ------------------------------------------------------------------ */

export function codeGroupNode() {
  return {
    type: "codeGroup",
    content: [
      {
        type: "codeBlock",
        attrs: {
          language: "typescript",
          filename: "file-a.ts",
          showLineNumbers: true,
          wrapLines: false,
        },
        content: [{ type: "text", text: "export const example = true;" }],
      },
      {
        type: "codeBlock",
        attrs: {
          language: "bash",
          filename: "terminal.sh",
          showLineNumbers: false,
          wrapLines: false,
        },
        content: [{ type: "text", text: "pnpm test" }],
      },
    ],
  };
}

const CodeGroupView = memo(function CodeGroupView({
  node,
  editor,
  getPos,
}: NodeViewProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const childCount = node.childCount;
  const clamped = Math.min(activeIndex, Math.max(0, childCount - 1));
  const tabs: { label: string; lang: string | null }[] = [];
  node.forEach((child) => {
    const fn = typeof child.attrs.filename === "string" ? child.attrs.filename.trim() : "";
    const lang = typeof child.attrs.language === "string" ? child.attrs.language.trim() : "";
    tabs.push({ label: fn || lang || "code", lang: lang || null });
  });

  function addTab() {
    if (childCount >= 6) return;
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (pos === undefined) return;
    const endPos = pos + node.nodeSize - 1;
    editor
      .chain()
      .focus()
      .insertContentAt(endPos, {
        type: "codeBlock",
        attrs: {
          language: "typescript",
          filename: `file-${childCount + 1}.ts`,
          showLineNumbers: false,
          wrapLines: false,
        },
        content: [{ type: "text", text: "// New tab" }],
      })
      .run();
    setActiveIndex(childCount);
  }

  function removeTab(index: number) {
    if (childCount <= 2) return;
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (pos === undefined) return;
    let offset = pos + 1;
    for (let i = 0; i < childCount; i += 1) {
      const child = node.child(i);
      if (i === index) {
        editor.view.dispatch(editor.state.tr.delete(offset, offset + child.nodeSize));
        setActiveIndex((prev) => Math.max(0, Math.min(prev, childCount - 2)));
        return;
      }
      offset += child.nodeSize;
    }
  }

  return (
    <NodeViewWrapper className="devnotes-code-group my-6 overflow-hidden rounded-xl border border-border bg-code-surface">
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="flex flex-wrap items-center gap-1 border-b border-white/10 bg-white/[0.03] px-3 py-1.5"
      >
        <Files className="mr-1 h-4 w-4 shrink-0 text-white/60" aria-hidden />
        <div role="tablist" aria-label="Code group tabs" className="flex flex-wrap items-center gap-1">
          {tabs.map((tab, i) => (
            <div key={i} className="inline-flex items-center">
              <button
                type="button"
                role="tab"
                aria-selected={i === clamped}
                onClick={() => setActiveIndex(i)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-mono text-[12px] transition-colors",
                  i === clamped
                    ? "bg-white/15 font-medium text-white"
                    : "text-white/60 hover:bg-white/10 hover:text-white",
                )}
              >
                {tab.label}
              </button>
              {childCount > 2 && i === clamped && (
                <button
                  type="button"
                  aria-label={`Remove tab ${tab.label}`}
                  title="Remove tab"
                  onClick={() => removeTab(i)}
                  className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded text-white/50 hover:bg-error-soft/20 hover:text-error"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
        {childCount < 6 && (
          <button
            type="button"
            onClick={addTab}
            aria-label="Add code tab"
            className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-white/70 hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Tab
          </button>
        )}
      </div>
      <div className="devnotes-code-group-editor p-2 [&_.devnotes-codeblock]:my-0 [&_.devnotes-codeblock]:rounded-lg [&_.devnotes-codeblock]:border [&_.devnotes-codeblock]:border-white/10">
        <p className="px-2 pb-1 text-[11px] text-white/45">
          All {childCount} tabs are editable below; readers see an interactive tab bar.
        </p>
        <NodeViewContent className="space-y-2" />
      </div>
    </NodeViewWrapper>
  );
});

export const CodeGroup = Node.create({
  name: "codeGroup",
  group: "block",
  content: "codeBlock{2,6}",
  defining: true,

  parseHTML() {
    return [{ tag: "div[data-code-group]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-code-group": "" }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeGroupView);
  },
});

/* ------------------------------------------------------------------ */
/* Code output                                                         */
/* ------------------------------------------------------------------ */

function CodeOutputView({ node, updateAttributes }: NodeViewProps) {
  const label = (node.attrs.label as string) || "Output";
  const collapsed = Boolean(node.attrs.collapsed ?? node.attrs.collapsible);
  const { copied, copy } = useCopyFeedback();
  const labels: string[] = (CODE_OUTPUT_LABELS as readonly string[]).includes(label)
    ? [...CODE_OUTPUT_LABELS]
    : [label, ...CODE_OUTPUT_LABELS];

  return (
    <NodeViewWrapper className="devnotes-code-output my-6 overflow-hidden rounded-xl border border-border bg-surface-subtle">
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-1.5"
      >
        <Terminal className="h-4 w-4 shrink-0 text-muted" aria-hidden />
        <select
          aria-label="Output label"
          value={label}
          onChange={(event) => updateAttributes({ label: event.target.value })}
          className="h-7 rounded-md border border-border bg-surface px-1.5 text-[12px] font-medium text-ink focus:outline-2 focus:outline-primary"
        >
          {labels.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={collapsed}
          title="Collapse output by default for readers"
          onClick={() => updateAttributes({ collapsed: !collapsed, collapsible: !collapsed })}
          className={cn(
            headerBtn,
            collapsed
              ? "bg-pill text-primary"
              : "text-muted hover:bg-surface hover:text-ink",
          )}
        >
          <ChevronDown className="h-3.5 w-3.5" />
          Collapsed by default
        </button>
        <button
          type="button"
          aria-label="Copy output"
          onClick={() => copy(node.textContent)}
          className={cn(headerBtn, "ml-auto text-muted hover:bg-surface hover:text-ink")}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-ink/85">
        <NodeViewContent<'code'> as="code" />
      </pre>
    </NodeViewWrapper>
  );
}

export const CodeOutput = Node.create({
  name: "codeOutput",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,

  addAttributes() {
    return {
      label: {
        default: "Output",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-label") ?? "Output",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-label": attributes.label ?? "Output",
        }),
      },
      collapsible: {
        default: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-collapsible") === "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.collapsible ? { "data-collapsible": "true" } : {},
      },
      collapsed: {
        default: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-collapsed") === "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.collapsed ? { "data-collapsed": "true" } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-code-output]", preserveWhitespace: "full", contentElement: "pre" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-code-output": "", class: "devnotes-code-output" }),
      ["pre", {}, ["code", {}, 0]],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeOutputView);
  },
});

/* ------------------------------------------------------------------ */
/* Callout                                                             */
/* ------------------------------------------------------------------ */

function CalloutView({ node, updateAttributes }: NodeViewProps) {
  const variant = calloutMeta(node.attrs.variant).value;
  const Icon = calloutMeta(variant).icon;
  const title = useAttrText((node.attrs.title as string | null) ?? null, (next) =>
    updateAttributes({ title: next }),
  );

  return (
    <NodeViewWrapper className={cn("devnotes-callout", `devnotes-callout-${variant}`)}>
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="mb-1 flex flex-wrap items-center gap-1.5"
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <select
          aria-label="Callout variant"
          value={variant}
          onChange={(event) => updateAttributes({ variant: event.target.value })}
          className="h-7 rounded-md border border-border bg-surface px-1.5 text-[12px] font-medium text-ink focus:outline-2 focus:outline-primary"
        >
          {CALLOUT_VARIANTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <input
          aria-label="Callout title (optional)"
          placeholder="Title (optional)"
          {...title}
          className="h-7 min-w-0 flex-1 rounded-md bg-transparent px-2 text-[13px] font-semibold text-ink placeholder:font-normal placeholder:text-muted focus:bg-surface focus:outline-2 focus:outline-primary"
        />
      </div>
      <NodeViewContent />
    </NodeViewWrapper>
  );
}

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-variant") ?? "info",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-variant": attributes.variant,
        }),
      },
      title: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-title"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.title ? { "data-title": attributes.title } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-callout": "",
        class: `devnotes-callout devnotes-callout-${HTMLAttributes["data-variant"] ?? "info"}`,
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },
});

/* ------------------------------------------------------------------ */
/* Details / accordion                                                 */
/* ------------------------------------------------------------------ */

function DetailsView({ node, updateAttributes }: NodeViewProps) {
  const open = Boolean(node.attrs.open);
  return (
    <NodeViewWrapper className="devnotes-details my-6 rounded-xl border border-border bg-surface px-4 py-3">
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="mb-1 flex items-center justify-end"
      >
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-muted">
          <input
            type="checkbox"
            checked={open}
            onChange={(event) => updateAttributes({ open: event.target.checked })}
            className="h-3.5 w-3.5 accent-[var(--primary)]"
          />
          Open by default for readers
        </label>
      </div>
      <NodeViewContent />
    </NodeViewWrapper>
  );
}

export const DetailsSummary = Node.create({
  name: "detailsSummary",
  content: "text*",
  marks: "",
  defining: true,

  parseHTML() {
    return [{ tag: "summary" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["summary", mergeAttributes(HTMLAttributes, { class: "devnotes-details-summary" }), 0];
  },
});

export const Details = Node.create({
  name: "details",
  group: "block",
  content: "detailsSummary block+",
  defining: true,

  addAttributes() {
    return {
      open: {
        default: false,
        parseHTML: (element: HTMLElement) => element.hasAttribute("open"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.open ? { open: "" } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "details" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["details", mergeAttributes(HTMLAttributes, { class: "devnotes-details" }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DetailsView);
  },
});
