"use client";

import { Check, ChevronDown, Copy, Terminal } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Published codeOutput block: plain mono text (React-escaped), muted
 * surface (#F1F3F8 light / muted dark slate), copy button, and collapse toggle.
 */
export function OutputBlock({
  text,
  label,
  collapsible,
  defaultCollapsed = false,
}: {
  text: string;
  label: string;
  collapsible: boolean;
  defaultCollapsed?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!defaultCollapsed);
  const canToggle = collapsible || defaultCollapsed;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const header = (
    <>
      <Terminal className="h-4 w-4 shrink-0 text-muted" aria-hidden />
      <span className="text-[12px] font-semibold tracking-wide text-muted uppercase">
        {label}
      </span>
      {canToggle && (
        <ChevronDown
          className={cn("h-4 w-4 text-muted transition-transform", !open && "-rotate-90")}
          aria-hidden
        />
      )}
    </>
  );

  return (
    <div className="my-6 overflow-hidden rounded-xl border border-border bg-surface-subtle">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        {canToggle ? (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-primary"
          >
            {header}
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-2">{header}</span>
        )}
        <button
          type="button"
          onClick={copy}
          aria-label="Copy output"
          className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {open && (
        <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-ink/85">
          <code>{text}</code>
        </pre>
      )}
    </div>
  );
}
