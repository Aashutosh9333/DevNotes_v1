"use client";

import { Check, Copy, WrapText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { HastNode } from "@/lib/highlight";

/**
 * Published code block. Highlighting happens server-side in the renderer
 * (lowlight → hast); tokens arrive as data and render as React elements —
 * no dangerouslySetInnerHTML anywhere. This client component only owns
 * the copy button and the reader's wrap toggle.
 */

function renderHast(nodes: HastNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "text") return <span key={key}>{node.value}</span>;
    return (
      <span key={key} className={node.properties?.className?.join(" ")}>
        {renderHast(node.children, key)}
      </span>
    );
  });
}

interface Token {
  text: string;
  className?: string;
}

/** Flatten hast to class-carrying text tokens (nested hljs spans merge). */
function flattenHast(nodes: HastNode[], inherited: string[] = []): Token[] {
  const tokens: Token[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      tokens.push({ text: node.value, className: inherited.join(" ") || undefined });
    } else {
      tokens.push(
        ...flattenHast(node.children, [...inherited, ...(node.properties?.className ?? [])]),
      );
    }
  }
  return tokens;
}

/** Split tokens into logical lines so line numbers align even when wrapped. */
function tokenLines(code: string, highlighted: HastNode[] | null): Token[][] {
  const tokens = highlighted ? flattenHast(highlighted) : [{ text: code }];
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    token.text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, className: token.className });
    });
  }
  return lines;
}

export function CodeBlock({
  code,
  language,
  filename = null,
  wrap: wrapAttr = false,
  lineNumbers = false,
  highlighted = null,
}: {
  code: string;
  language: string | null;
  filename?: string | null;
  wrap?: boolean;
  lineNumbers?: boolean;
  highlighted?: HastNode[] | null;
}) {
  const [copied, setCopied] = useState(false);
  // Reader toggle starts from the author attr; the renderer keys this
  // component by the attr so preview changes remount with the new value.
  const [wrap, setWrap] = useState(wrapAttr);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const headerBtn =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <div className="my-6 overflow-hidden rounded-xl bg-code-surface">
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2">
        <span className="min-w-0 truncate font-mono text-[11px] tracking-wider text-white/60 uppercase">
          {filename || language || "code"}
        </span>
        {filename && language && (
          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-white/60 uppercase">
            {language}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setWrap((value) => !value)}
            aria-label="Toggle line wrap"
            aria-pressed={wrap}
            className={cn(headerBtn, wrap && "bg-white/15 text-white")}
          >
            <WrapText className="h-3.5 w-3.5" />
            Wrap
          </button>
          <button type="button" onClick={copy} aria-label="Copy code" className={headerBtn}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </span>
      </div>
      {lineNumbers ? (
        <div className={cn("py-4 font-mono text-[13px] leading-6 text-[#e6e9f5]", !wrap && "overflow-x-auto")}>
          <div className={cn(!wrap && "w-max min-w-full")}>
            {tokenLines(code, highlighted).map((line, index) => (
              <div key={index} className="flex px-4">
                <span
                  aria-hidden
                  className="w-8 shrink-0 pr-4 text-right text-white/30 select-none"
                >
                  {index + 1}
                </span>
                <code
                  className={cn(
                    "min-w-0 flex-1",
                    wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre",
                  )}
                >
                  {line.length === 0
                    ? " "
                    : line.map((token, tokenIndex) => (
                        <span key={tokenIndex} className={token.className}>
                          {token.text}
                        </span>
                      ))}
                </code>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <pre
          className={cn(
            "p-4 font-mono text-[13px] leading-6 text-[#e6e9f5]",
            wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "overflow-x-auto",
          )}
        >
          <code>{highlighted ? renderHast(highlighted, "tok") : code}</code>
        </pre>
      )}
    </div>
  );
}
