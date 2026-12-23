import { createHighlighter, type BundledLanguage, type Highlighter } from "shiki";
import { parseHighlightLines } from "@/lib/highlight";

/**
 * Server-only Shiki dual-theme highlighter (`github-light` / `github-dark`).
 * Never imported by client components — Writing Studio Preview uses fast
 * `lowlight` fallback while published `/articles/[slug]` gets VS Code-grade
 * server-rendered tokens with zero client highlighting JS.
 */

const SHIKI_LANG_ALLOWLIST: Record<string, BundledLanguage> = {
  typescript: "typescript",
  javascript: "javascript",
  tsx: "tsx",
  jsx: "jsx",
  bash: "bash",
  sh: "shellscript",
  shell: "shellscript",
  sql: "sql",
  json: "json",
  yaml: "yaml",
  python: "python",
  html: "html",
  xml: "xml",
  css: "css",
  dockerfile: "dockerfile",
  nginx: "nginx",
  go: "go",
  rust: "rust",
  cpp: "cpp",
  java: "java",
  php: "php",
  markdown: "markdown",
  prisma: "prisma",
};

const UNIQUE_LANGS = [...new Set(Object.values(SHIKI_LANG_ALLOWLIST))];

let highlighterPromise: Promise<Highlighter> | null = null;

function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: ["github-light", "github-dark"],
      langs: UNIQUE_LANGS,
    });
  }
  return highlighterPromise;
}

export interface ShikiToken {
  content: string;
  lightColor: string;
  darkColor: string;
  fontStyle?: number;
}

export interface ShikiLine {
  lineNumber: number;
  highlighted: boolean;
  diff: "add" | "remove" | null;
  tokens: ShikiToken[];
}

export interface ShikiCodeResult {
  lines: ShikiLine[];
}

/**
 * Tokenize `code` on the server into serializable dual-theme lines —
 * rendered as pure React elements (no `dangerouslySetInnerHTML`!).
 */
export async function highlightCodeWithShiki(
  code: string,
  language: string | null,
  highlightLinesSpec?: string | null,
): Promise<ShikiCodeResult | null> {
  const mappedLang = language ? SHIKI_LANG_ALLOWLIST[language.toLowerCase()] : undefined;
  const rawLines = code.split("\n");
  const highlightedSet = parseHighlightLines(highlightLinesSpec);

  try {
    const highlighter = await getHighlighter();
    if (!mappedLang) {
      return {
        lines: rawLines.map((line, i) => ({
          lineNumber: i + 1,
          highlighted: highlightedSet.has(i + 1),
          diff: detectDiffPrefix(line),
          tokens: [{ content: line, lightColor: "inherit", darkColor: "inherit" }],
        })),
      };
    }

    const light = highlighter.codeToTokens(code, {
      lang: mappedLang,
      theme: "github-light",
    });
    const dark = highlighter.codeToTokens(code, {
      lang: mappedLang,
      theme: "github-dark",
    });

    return {
      lines: light.tokens.map((lightLine, i) => {
        const darkLine = dark.tokens[i] ?? [];
        const rawLine = rawLines[i] ?? "";
        // Align light/dark tokens by char position safely (same grammar -> identical splits).
        const sameLength = lightLine.length === darkLine.length;
        return {
          lineNumber: i + 1,
          highlighted: highlightedSet.has(i + 1),
          diff: detectDiffPrefix(rawLine),
          tokens: lightLine.map((tok, j) => ({
            content: tok.content,
            lightColor: tok.color ?? "inherit",
            darkColor: sameLength ? (darkLine[j]?.color ?? tok.color ?? "inherit") : (tok.color ?? "inherit"),
            fontStyle: tok.fontStyle,
          })),
        };
      }),
    };
  } catch {
    return null;
  }
}

function detectDiffPrefix(line: string): "add" | "remove" | null {
  if (/^\+(?!\+\+)/.test(line)) return "add";
  if (/^-(?!--)/.test(line)) return "remove";
  return null;
}

/** Deterministic key matching static-renderer traversal for precomputed Shiki blocks. */
export function codeBlockKey(index: number, code: string, language: string | null, highlightLines?: string | null): string {
  return `${index}:${language ?? "plaintext"}:${highlightLines ?? ""}:${code.length}`;
}

export async function precomputeArticleShiki(
  doc: unknown,
): Promise<Record<string, ShikiCodeResult | null>> {
  const results: Record<string, ShikiCodeResult | null> = {};
  let index = 0;

  const jobs: Array<{ key: string; code: string; language: string | null; highlightLines: string | null }> = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as { type?: unknown; text?: unknown; attrs?: Record<string, unknown>; content?: unknown[] };
    if (n.type === "codeBlock") {
      const code = extractCodeText(n);
      const language = typeof n.attrs?.language === "string" ? n.attrs.language : null;
      const highlightLines = typeof n.attrs?.highlightLines === "string" ? n.attrs.highlightLines : null;
      const key = codeBlockKey(index, code, language, highlightLines);
      index += 1;
      jobs.push({ key, code, language, highlightLines });
      return;
    }
    if (Array.isArray(n.content)) {
      for (const child of n.content) walk(child);
    }
  };
  walk(doc);

  await Promise.all(
    jobs.map(async (job) => {
      results[job.key] = await highlightCodeWithShiki(job.code, job.language, job.highlightLines);
    }),
  );
  return results;
}

function extractCodeText(node: { type?: unknown; text?: unknown; content?: unknown[] }): string {
  if (node.type === "text" && typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content
    .map((child) => extractCodeText(child as { type?: unknown; text?: unknown; content?: unknown[] }))
    .join("");
}
