"use client";

import { Check, Copy, WrapText } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { parseHighlightLines, type HastNode } from "@/lib/highlight";

export interface ShikiTokenClient {
  content: string;
  lightColor: string;
  darkColor: string;
  fontStyle?: number;
}

export interface ShikiLineClient {
  lineNumber: number;
  highlighted: boolean;
  diff: "add" | "remove" | null;
  tokens: ShikiTokenClient[];
}

export interface ShikiCodeResultClient {
  lines: ShikiLineClient[];
}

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

function detectDiff(line: string): "add" | "remove" | null {
  if (/^\+(?!\+\+)/.test(line)) return "add";
  if (/^-(?!--)/.test(line)) return "remove";
  return null;
}

export function CodeBlock({
  code,
  language,
  filename = null,
  highlightLines = null,
  wrap: wrapAttr = false,
  lineNumbers = false,
  highlighted = null,
  shiki = null,
  embedded = false,
}: {
  code: string;
  language: string | null;
  filename?: string | null;
  highlightLines?: string | null;
  wrap?: boolean;
  lineNumbers?: boolean;
  highlighted?: HastNode[] | null;
  shiki?: ShikiCodeResultClient | null;
  embedded?: boolean;
}) {
  const [copied, setCopied] = useState(false);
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

  const headerBtn = cn(
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-primary",
    shiki
      ? "text-muted hover:bg-surface-subtle hover:text-ink"
      : "text-white/70 hover:bg-white/10 hover:text-white",
  );

  const hlSet = parseHighlightLines(highlightLines);
  const useShiki = Boolean(shiki && shiki.lines.length > 0);
  const hasLineEnhancements = lineNumbers || hlSet.size > 0 || useShiki;

  return (
    <div
      className={cn(
        "overflow-hidden",
        !embedded && "my-6 rounded-xl border",
        useShiki
          ? embedded
            ? "bg-surface"
            : "border-border bg-surface"
          : embedded
            ? "bg-code-surface"
            : "border-border/20 bg-code-surface",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 border-b px-4 py-2",
          useShiki ? "border-border bg-surface-subtle/60" : "border-white/10",
        )}
      >
        <span
          className={cn(
            "min-w-0 truncate font-mono text-[11px] tracking-wider uppercase",
            useShiki ? "text-ink/80" : "text-white/65",
          )}
        >
          {filename || language || "code"}
        </span>
        {filename && language && (
          <span
            className={cn(
              "shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] tracking-wider uppercase",
              useShiki ? "bg-surface text-muted border border-border" : "bg-white/10 text-white/60",
            )}
          >
            {language}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setWrap((value) => !value)}
            aria-label="Toggle line wrap"
            aria-pressed={wrap}
            className={cn(
              headerBtn,
              wrap && (useShiki ? "bg-pill text-primary" : "bg-white/15 text-white"),
            )}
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

      {useShiki && shiki ? (
        <div
          className={cn(
            "py-3 font-mono text-[13px] leading-6",
            !wrap && "overflow-x-auto",
          )}
        >
          <div className={cn(!wrap && "w-max min-w-full")}>
            {shiki.lines.map((line) => (
              <div
                key={line.lineNumber}
                className={cn(
                  "flex px-4",
                  line.highlighted && "border-l-2 border-primary bg-pill/50 dark:bg-primary/15",
                  !line.highlighted &&
                    line.diff === "add" &&
                    "border-l-2 border-success bg-success-soft/70",
                  !line.highlighted &&
                    line.diff === "remove" &&
                    "border-l-2 border-error bg-error-soft/70",
                  !line.highlighted && !line.diff && "border-l-2 border-transparent",
                )}
              >
                {lineNumbers && (
                  <span
                    aria-hidden
                    className="w-8 shrink-0 pr-4 text-right text-muted/60 select-none"
                  >
                    {line.lineNumber}
                  </span>
                )}
                <code
                  className={cn(
                    "min-w-0 flex-1",
                    wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre",
                  )}
                >
                  {line.tokens.length === 0 || (line.tokens.length === 1 && !line.tokens[0].content)
                    ? "\u00a0"
                    : line.tokens.map((tok, ti) => (
                        <span
                          key={ti}
                          className={cn(
                            "shiki-tok",
                            tok.fontStyle === 1 && "italic",
                            tok.fontStyle === 2 && "font-bold",
                          )}
                          style={
                            {
                              "--shiki-light": tok.lightColor,
                              "--shiki-dark": tok.darkColor,
                            } as CSSProperties
                          }
                        >
                          {tok.content}
                        </span>
                      ))}
                </code>
              </div>
            ))}
          </div>
        </div>
      ) : hasLineEnhancements ? (
        <div
          className={cn(
            "py-3 font-mono text-[13px] leading-6 text-[#e6e9f5]",
            !wrap && "overflow-x-auto",
          )}
        >
          <div className={cn(!wrap && "w-max min-w-full")}>
            {tokenLines(code, highlighted).map((line, index) => {
              const lineNo = index + 1;
              const isHl = hlSet.has(lineNo);
              const rawLine = code.split("\n")[index] ?? "";
              const diff = detectDiff(rawLine);
              return (
                <div
                  key={index}
                  className={cn(
                    "flex px-4",
                    isHl && "border-l-2 border-primary bg-primary/20",
                    !isHl && diff === "add" && "border-l-2 border-success bg-success/15",
                    !isHl && diff === "remove" && "border-l-2 border-error bg-error/15",
                    !isHl && !diff && "border-l-2 border-transparent",
                  )}
                >
                  {lineNumbers && (
                    <span
                      aria-hidden
                      className="w-8 shrink-0 pr-4 text-right text-white/30 select-none"
                    >
                      {lineNo}
                    </span>
                  )}
                  <code
                    className={cn(
                      "min-w-0 flex-1",
                      wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre",
                    )}
                  >
                    {line.length === 0
                      ? "\u00a0"
                      : line.map((token, tokenIndex) => (
                          <span key={tokenIndex} className={token.className}>
                            {token.text}
                          </span>
                        ))}
                  </code>
                </div>
              );
            })}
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
