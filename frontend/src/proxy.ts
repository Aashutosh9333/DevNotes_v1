import { NextResponse, type NextRequest } from "next/server";

/**
 * Article existence check before rendering.
 *
 * With Cache Components the prerendered shell streams with HTTP 200
 * before the article page can call notFound(), producing a soft-404.
 * Next.js docs recommend Proxy for a request-time 404: check the slug
 * against the API here, rewrite missing slugs to an unknown path so
 * the themed not-found page renders with a real 404 status, and turn
 * slug redirects into real HTTP redirects. Fails open if the API is
 * unreachable so articles still render (page-level notFound applies).
 */
export async function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.split("/")[2];
  if (!slug) return NextResponse.next();

  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1";
  try {
    const response = await fetch(
      `${apiBase}/public/posts/${encodeURIComponent(decodeURIComponent(slug))}`,
      { cache: "no-store" },
    );
    if (response.status === 404) {
      return NextResponse.rewrite(new URL("/__article-not-found", request.url));
    }
    if (response.ok) {
      const envelope = (await response.json().catch(() => null)) as {
        data?: { redirectTo?: string };
      } | null;
      const redirectTo = envelope?.data?.redirectTo;
      if (redirectTo) {
        return NextResponse.redirect(new URL(redirectTo, request.url), 308);
      }
    }
  } catch {
    // API unreachable: let the page render and handle it.
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/articles/:slug",
};
