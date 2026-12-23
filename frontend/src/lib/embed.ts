/**
 * Safe embed contract (Batch 3; backend validator lands in Batch 5 and
 * must allow exactly this shape):
 *
 *   embed  attrs { provider: "youtube" | "codepen",
 *                  embedId: string,
 *                  title: string | null }
 *          content: none (atom)
 *
 * embedId is NEVER a raw URL:
 *   youtube  -> the 11-char video id, e.g. "dQw4w9WgXcQ"
 *   codepen  -> "<user>/<penId>", e.g. "someuser/AbCdEfG"
 *               (CodePen embed URLs need the owner, so both parts are
 *               stored, joined by a single "/".)
 *
 * The renderer rebuilds the iframe src from provider + embedId only,
 * after re-validating both against the strict regexes below, so a
 * hand-crafted document can never smuggle an arbitrary iframe URL.
 */

export type EmbedProvider = "youtube" | "codepen";

export interface ParsedEmbed {
  provider: EmbedProvider;
  embedId: string;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CODEPEN_USER_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CODEPEN_PEN_RE = /^[A-Za-z0-9]{1,64}$/;

export function isValidEmbedId(provider: unknown, embedId: unknown): embedId is string {
  if (typeof embedId !== "string") return false;
  if (provider === "youtube") return YOUTUBE_ID_RE.test(embedId);
  if (provider === "codepen") {
    const parts = embedId.split("/");
    return (
      parts.length === 2 && CODEPEN_USER_RE.test(parts[0]) && CODEPEN_PEN_RE.test(parts[1])
    );
  }
  return false;
}

/**
 * Parse a pasted URL into the stored shape. Accepts exactly:
 *   youtube.com/watch?v=<id>   (www./m. subdomains allowed)
 *   youtu.be/<id>
 *   youtube.com/shorts/<id>
 *   codepen.io/<user>/pen/<id> (www. allowed)
 * Anything else returns null. Extra query params (t=, si=, …) are
 * dropped — only the id survives.
 */
export function parseEmbedUrl(raw: string): ParsedEmbed | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com") {
    if (segments.length === 1 && segments[0] === "watch") {
      const id = url.searchParams.get("v") ?? "";
      return YOUTUBE_ID_RE.test(id) ? { provider: "youtube", embedId: id } : null;
    }
    if (segments.length === 2 && segments[0] === "shorts") {
      return YOUTUBE_ID_RE.test(segments[1])
        ? { provider: "youtube", embedId: segments[1] }
        : null;
    }
    return null;
  }
  if (host === "youtu.be") {
    return segments.length === 1 && YOUTUBE_ID_RE.test(segments[0])
      ? { provider: "youtube", embedId: segments[0] }
      : null;
  }
  if (host === "codepen.io" || host === "www.codepen.io") {
    if (
      segments.length === 3 &&
      segments[1] === "pen" &&
      CODEPEN_USER_RE.test(segments[0]) &&
      CODEPEN_PEN_RE.test(segments[2])
    ) {
      return { provider: "codepen", embedId: `${segments[0]}/${segments[2]}` };
    }
    return null;
  }
  return null;
}

/** Rebuild the sandboxed iframe src, or null if attrs fail validation. */
export function embedSrc(provider: unknown, embedId: unknown): string | null {
  if (!isValidEmbedId(provider, embedId)) return null;
  if (provider === "youtube") return `https://www.youtube-nocookie.com/embed/${embedId}`;
  const [user, pen] = embedId.split("/");
  return `https://codepen.io/${user}/embed/${pen}?default-tab=result`;
}

export function embedLabel(provider: EmbedProvider): string {
  return provider === "youtube" ? "YouTube video" : "CodePen demo";
}
