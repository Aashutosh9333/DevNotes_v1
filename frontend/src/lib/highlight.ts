import dockerfile from "highlight.js/lib/languages/dockerfile";
import nginx from "highlight.js/lib/languages/nginx";
import { common, createLowlight } from "lowlight";

/**
 * Shared syntax-highlighting registry.
 *  - Editor uses lightweight `lowlight` (curated languages only) for 60fps typing.
 *  - Public server render uses VS Code-grade Shiki dual-theme (`@/lib/shiki-server`).
 */
export const lowlight = createLowlight(common);
lowlight.register("dockerfile", dockerfile);
lowlight.register("nginx", nginx);

/** Allowlisted engineering languages (matches backend Zod ALLOWED_CODE_LANGUAGES). */
export const CODE_LANGUAGES = [
  "plaintext",
  "typescript",
  "javascript",
  "tsx",
  "jsx",
  "bash",
  "sh",
  "shell",
  "sql",
  "json",
  "yaml",
  "python",
  "html",
  "xml",
  "css",
  "dockerfile",
  "nginx",
  "go",
  "rust",
  "cpp",
  "java",
  "php",
  "markdown",
  "prisma",
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

/** Matches backend HIGHLIGHT_LINES_RE: digits, commas, hyphens, spaces (max 60). */
export const HIGHLIGHT_LINES_RE = /^[0-9,\-\s]{0,60}$/;

/** Parse `"3, 5-7"` into a Set of 1-based line numbers (clamped safely). */
export function parseHighlightLines(spec: string | null | undefined): Set<number> {
  const result = new Set<number>();
  if (!spec || typeof spec !== "string" || !HIGHLIGHT_LINES_RE.test(spec)) return result;
  for (const part of spec.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes("-")) {
      const [rawStart, rawEnd] = trimmed.split("-").map((s) => Number.parseInt(s.trim(), 10));
      if (Number.isFinite(rawStart) && Number.isFinite(rawEnd)) {
        const start = Math.max(1, Math.min(rawStart, rawEnd));
        const end = Math.min(5000, Math.max(rawStart, rawEnd));
        if (end - start <= 500) {
          for (let line = start; line <= end; line += 1) result.add(line);
        }
      }
    } else {
      const line = Number.parseInt(trimmed, 10);
      if (Number.isFinite(line) && line >= 1 && line <= 5000) result.add(line);
    }
  }
  return result;
}

/** Minimal hast node shape returned by lowlight (serialisable as a prop). */
export type HastNode =
  | { type: "text"; value: string }
  | {
      type: "element";
      tagName: string;
      properties?: { className?: string[] };
      children: HastNode[];
    };

/**
 * Tokenise `code` for `language` via lowlight (used for Preview / fallback).
 */
export function highlightCode(code: string, language: string | null): HastNode[] | null {
  if (!language || language === "plaintext") return null;
  const resolved = language === "prisma" ? "plaintext" : language === "sh" ? "bash" : language;
  if (resolved === "plaintext" || !lowlight.registered(resolved)) return null;
  try {
    return lowlight.highlight(resolved, code).children as HastNode[];
  } catch {
    return null;
  }
}
