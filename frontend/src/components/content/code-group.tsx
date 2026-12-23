"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Tiny client tab switcher for published `codeGroup` blocks.
 * Panels arrive pre-rendered from the server (zero highlighting JS on client).
 */
export function CodeGroupTabs({
  tabs,
  panels,
  useLightSurface = false,
}: {
  tabs: string[];
  panels: ReactNode[];
  useLightSurface?: boolean;
}) {
  const [active, setActive] = useState(0);
  const clamped = Math.min(active, Math.max(0, panels.length - 1));

  return (
    <div
      className={cn(
        "my-6 overflow-hidden rounded-xl border",
        useLightSurface ? "border-border bg-surface" : "border-border/20 bg-code-surface",
      )}
    >
      <div
        role="tablist"
        aria-label="Code tabs"
        className={cn(
          "flex flex-nowrap gap-1 overflow-x-auto border-b px-3 py-1.5 devnotes-toolbar-scroll",
          useLightSurface ? "border-border bg-surface-subtle/80" : "border-white/10 bg-white/[0.04]",
        )}
      >
        {tabs.map((label, i) => (
          <button
            key={`${label}-${i}`}
            type="button"
            role="tab"
            aria-selected={i === clamped}
            onClick={() => setActive(i)}
            className={cn(
              "shrink-0 rounded-md px-3 py-1 font-mono text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-primary",
              useLightSurface
                ? i === clamped
                  ? "bg-surface font-medium text-primary shadow-xs border border-border"
                  : "text-muted hover:text-ink"
                : i === clamped
                  ? "bg-white/15 font-medium text-white"
                  : "text-white/60 hover:bg-white/10 hover:text-white",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{panels[clamped]}</div>
    </div>
  );
}
