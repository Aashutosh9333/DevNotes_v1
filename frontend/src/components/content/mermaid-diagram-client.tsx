"use client";

import { Check, Copy, Maximize2, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";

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

/**
 * Lazy-loaded public Mermaid client island.
 * Loaded strictly on articles that contain a `mermaidBlock` (0 KB on normal
 * articles). Initialized with `startOnLoad: false` and `securityLevel: 'strict'`.
 */
export function MermaidDiagramClient({
  code,
  caption = null,
  height = null,
}: {
  code: string;
  caption?: string | null;
  height?: number | null;
}) {
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const isDark = useIsDark();
  const rawId = useId();
  const safeId = `mmd-pub-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const seqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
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
        const result = await mermaid.render(`${safeId}-${seqRef.current}`, code);
        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message.split("\n").slice(0, 2).join(" ")
              : "Could not render diagram.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, isDark, safeId]);

  async function copySource() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const minHeight = height && height >= 120 ? Math.min(height, 900) : 220;

  return (
    <figure className="my-6">
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-end gap-1 border-b border-border bg-surface-subtle/60 px-3 py-1.5">
          <button
            type="button"
            onClick={copySource}
            aria-label="Copy Mermaid source"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy source"}
          </button>
          {svg && !error && (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom diagram"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Zoom
            </button>
          )}
        </div>
        <div
          className="flex items-center justify-center overflow-x-auto p-4"
          style={{ minHeight }}
        >
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-warning-strong"
            >
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>Diagram unavailable: {error}</span>
            </div>
          ) : svg ? (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Open diagram in zoom lightbox"
              className="w-full cursor-zoom-in [&>svg]:mx-auto [&>svg]:max-h-[520px] [&>svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : (
            <span className="text-sm text-muted">Loading diagram…</span>
          )}
        </div>
      </div>
      {caption && (
        <figcaption className="mt-2 text-center text-[13px] text-muted">{caption}</figcaption>
      )}

      <Dialog
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={caption || "Architecture diagram"}
        className="max-w-5xl"
      >
        <div className="max-h-[75vh] overflow-auto rounded-lg bg-canvas p-4 [&>svg]:mx-auto [&>svg]:h-auto [&>svg]:max-w-none">
          <div dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      </Dialog>
    </figure>
  );
}
