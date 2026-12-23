"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import {
  Code2,
  Columns2,
  Eye,
  GitBranch,
  TriangleAlert,
} from "lucide-react";
import { memo, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export const MERMAID_MAX_CHARS = 15_000;
export const MERMAID_MAX_CAPTION_CHARS = 240;

export const MERMAID_TEMPLATES: { label: string; code: string }[] = [
  {
    label: "Flowchart",
    code: `flowchart LR
  A[User Request] --> B{Authenticated?}
  B -- Yes --> C[Process API]
  B -- No --> D[401 Unauthorized]
  C --> E[(PostgreSQL)]`,
  },
  {
    label: "Sequence",
    code: `sequenceDiagram
  actor Author
  participant Editor as Writing Studio
  participant API as Express API
  participant DB as PostgreSQL
  Author->>Editor: Click Publish
  Editor->>API: POST /posts/:id/publish
  API->>DB: Update status + revision
  DB-->>API: 200 OK
  API-->>Editor: Published`,
  },
  {
    label: "ERD",
    code: `erDiagram
  POST ||--o{ POST_CATEGORY : belongs_to
  CATEGORY ||--o{ POST_CATEGORY : contains
  POST ||--o{ POST_MEDIA : embeds
  MEDIA_ASSET ||--o{ POST_MEDIA : referenced_by`,
  },
  {
    label: "Architecture",
    code: `flowchart TB
  subgraph Client["Vercel (Next.js 16)"]
    UI["Static RSC Article"]
  end
  subgraph Server["Render (Express 5)"]
    API["REST API + CSRF"]
    SH["Sharp WebP Pipeline"]
  end
  DB[("Neon PostgreSQL 16")]
  CDN["Cloudinary CDN"]
  UI -->|HTTPS| API
  API --> DB
  API --> SH --> CDN`,
  },
];

export const DEFAULT_MERMAID_CODE = MERMAID_TEMPLATES[0].code;

function useIsDark(): boolean {
  const [dark, setDark] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

const MermaidBlockView = memo(function MermaidBlockView({
  node,
  updateAttributes,
  selected,
}: NodeViewProps) {
  const code = typeof node.attrs.code === "string" ? node.attrs.code : DEFAULT_MERMAID_CODE;
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const [mode, setMode] = useState<"split" | "code" | "preview">("split");
  const [draftCode, setDraftCode] = useState(code);
  const [draftCaption, setDraftCaption] = useState(caption);
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const isDark = useIsDark();
  const rawId = useId();
  const safeId = `mmd-ed-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const seqRef = useRef(0);
  const codeFocusedRef = useRef(false);
  const captionFocusedRef = useRef(false);

  useEffect(() => {
    if (!codeFocusedRef.current) setDraftCode(code);
  }, [code]);
  useEffect(() => {
    if (!captionFocusedRef.current) setDraftCaption(caption);
  }, [caption]);

  // Lazy-load Mermaid and debounce rendering by 400ms so typing stays 60fps.
  useEffect(() => {
    if (mode === "code") return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const source = draftCode.trim();
      if (!source) {
        setSvg("");
        setError(null);
        return;
      }
      try {
        const mermaidMod = await import("mermaid");
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
          fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        });
        seqRef.current += 1;
        const renderId = `${safeId}-${seqRef.current}`;
        const result = await mermaid.render(renderId, source);
        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message.split("\n").slice(0, 3).join(" ")
              : "Invalid Mermaid diagram syntax.",
          );
        }
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draftCode, isDark, mode, safeId]);

  const modeBtn = (active: boolean) =>
    cn(
      "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary",
      active ? "bg-pill text-primary" : "text-muted hover:bg-surface-subtle hover:text-ink",
    );

  return (
    <NodeViewWrapper
      className={cn(
        "devnotes-mermaid my-6 overflow-hidden rounded-xl border border-border bg-surface",
        selected && "outline-2 outline-primary outline-offset-2",
      )}
    >
      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="flex flex-wrap items-center gap-1.5 border-b border-border bg-surface-subtle/60 px-3 py-2"
      >
        <GitBranch className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span className="text-[12px] font-semibold tracking-wide text-ink uppercase">
          Mermaid
        </span>
        <select
          aria-label="Insert Mermaid starter template"
          defaultValue=""
          onChange={(event) => {
            const tpl = MERMAID_TEMPLATES.find((t) => t.label === event.target.value);
            if (tpl) {
              setDraftCode(tpl.code);
              updateAttributes({ code: tpl.code });
            }
            event.target.value = "";
          }}
          className="ml-1 h-7 rounded-md border border-border bg-surface px-2 text-[12px] text-muted focus:outline-2 focus:outline-primary"
        >
          <option value="">Templates…</option>
          {MERMAID_TEMPLATES.map((tpl) => (
            <option key={tpl.label} value={tpl.label}>
              {tpl.label}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setMode("split")}
            aria-pressed={mode === "split"}
            className={modeBtn(mode === "split")}
          >
            <Columns2 className="h-3.5 w-3.5" /> Split
          </button>
          <button
            type="button"
            onClick={() => setMode("code")}
            aria-pressed={mode === "code"}
            className={modeBtn(mode === "code")}
          >
            <Code2 className="h-3.5 w-3.5" /> Code
          </button>
          <button
            type="button"
            onClick={() => setMode("preview")}
            aria-pressed={mode === "preview"}
            className={modeBtn(mode === "preview")}
          >
            <Eye className="h-3.5 w-3.5" /> Preview
          </button>
        </div>
      </div>

      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className={cn("grid", mode === "split" ? "md:grid-cols-2" : "grid-cols-1")}
      >
        {(mode === "split" || mode === "code") && (
          <div className={cn("min-w-0", mode === "split" && "border-b border-border md:border-r md:border-b-0")}>
            <textarea
              aria-label="Mermaid diagram source"
              value={draftCode}
              maxLength={MERMAID_MAX_CHARS}
              spellCheck={false}
              onFocus={() => {
                codeFocusedRef.current = true;
              }}
              onBlur={() => {
                codeFocusedRef.current = false;
              }}
              onChange={(event) => {
                const next = event.target.value;
                setDraftCode(next);
                updateAttributes({ code: next });
              }}
              className="h-56 w-full resize-y bg-code-surface p-3.5 font-mono text-[12px] leading-5 text-[#e6e9f5] focus:outline-none"
            />
          </div>
        )}

        {(mode === "split" || mode === "preview") && (
          <div className="flex min-h-56 min-w-0 items-center justify-center overflow-x-auto bg-canvas p-4">
            {error ? (
              <div
                role="alert"
                className="flex w-full items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-[12px] text-warning-strong"
              >
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">
                  <strong>Syntax error:</strong> {error}
                </span>
              </div>
            ) : svg ? (
              <div
                className="flex w-full items-center justify-center [&>svg]:max-h-[420px] [&>svg]:max-w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            ) : (
              <p className="text-[12px] text-muted">Rendering diagram…</p>
            )}
          </div>
        )}
      </div>

      <div
        contentEditable={false}
        onKeyDown={(event) => event.stopPropagation()}
        className="border-t border-border px-3 py-2"
      >
        <input
          aria-label="Diagram caption (optional)"
          placeholder="Caption (optional)"
          value={draftCaption}
          maxLength={MERMAID_MAX_CAPTION_CHARS}
          onFocus={() => {
            captionFocusedRef.current = true;
          }}
          onBlur={() => {
            captionFocusedRef.current = false;
          }}
          onChange={(event) => {
            const next = event.target.value;
            setDraftCaption(next);
            updateAttributes({ caption: next.trim() ? next : null });
          }}
          className="h-8 w-full rounded-md bg-transparent px-2 text-[13px] text-ink placeholder:text-muted focus:bg-surface-subtle focus:outline-2 focus:outline-primary"
        />
      </div>
    </NodeViewWrapper>
  );
});

export const MermaidBlock = Node.create({
  name: "mermaidBlock",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      code: {
        default: DEFAULT_MERMAID_CODE,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-code") ?? DEFAULT_MERMAID_CODE,
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-code": String(attributes.code ?? ""),
        }),
      },
      caption: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-caption"),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.caption ? { "data-caption": String(attributes.caption) } : {},
      },
      height: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute("data-height");
          const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
          return Number.isFinite(parsed) ? parsed : null;
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          typeof attributes.height === "number" ? { "data-height": String(attributes.height) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-mermaid-block]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-mermaid-block": "" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidBlockView);
  },
});
