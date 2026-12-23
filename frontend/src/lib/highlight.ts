import dockerfile from "highlight.js/lib/languages/dockerfile";
import nginx from "highlight.js/lib/languages/nginx";
import { common, createLowlight } from "lowlight";

/**
 * Shared syntax-highlighting registry (Batch 2). One lowlight instance is
 * used by BOTH the editor (CodeBlockLowlight decorations) and the article
 * renderer (server-side tokenisation), so a language highlights identically
 * in both places.
 *
 * Base = lowlight's `common` set (37 grammars, incl. javascript/typescript
 * with their jsx/tsx aliases, bash/shell, sql, python, json, yaml, go,
 * rust, cpp, java, php, css, xml with its html alias, markdown, plaintext).
 * dockerfile + nginx are not in `common`, so they are registered explicitly
 * from highlight.js (lowlight's own grammar source) instead of importing
 * lowlight's `all` bundle (~190 grammars).
 */
export const lowlight = createLowlight(common);
lowlight.register("dockerfile", dockerfile);
lowlight.register("nginx", nginx);

/** Curated languages offered in the code-block language selector. */
export const CODE_LANGUAGES = [
  "plaintext",
  "javascript",
  "typescript",
  "jsx",
  "tsx",
  "bash",
  "shell",
  "sql",
  "python",
  "json",
  "yaml",
  "dockerfile",
  "nginx",
  "go",
  "rust",
  "cpp",
  "java",
  "php",
  "css",
  "html",
  "xml",
  "markdown",
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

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
 * Tokenise `code` for `language`. Returns hast children to render as React
 * elements (never HTML strings), or null when the language is unknown /
 * plaintext so callers render the raw text.
 */
export function highlightCode(code: string, language: string | null): HastNode[] | null {
  if (!language || language === "plaintext" || !lowlight.registered(language)) return null;
  try {
    return lowlight.highlight(language, code).children as HastNode[];
  } catch {
    return null;
  }
}
