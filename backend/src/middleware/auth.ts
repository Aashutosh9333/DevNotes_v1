import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../lib/errors";
import { prisma } from "../lib/prisma";

/** Session exists (used for logout, which must work even if deactivated). */
export function requireSession(req: Request, _res: Response, next: NextFunction): void {
  if (!req.session?.userId) {
    next(new ApiError(401, "UNAUTHORIZED", "Authentication required"));
    return;
  }
  next();
}

/**
 * Authenticated AND still active. Checking isActive on every admin
 * request means deactivating an account immediately revokes access for
 * existing sessions instead of letting them live out the cookie lifetime.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.session?.userId) {
    next(new ApiError(401, "UNAUTHORIZED", "Authentication required"));
    return;
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
      select: { isActive: true },
    });
    if (!user || !user.isActive) {
      next(new ApiError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// Double-submit CSRF, bound to the session: when the session holds a
// token, the header must match THAT token (a header/cookie pair planted
// by another origin is not enough). The cookie check is only a fallback
// for pre-login requests whose session has no token yet.
// Exempt: the two public POSTs in the contract.
const CSRF_EXEMPT = new Set([
  "/api/v1/public/newsletter/subscribe",
  "/api/v1/public/analytics/page-view",
]);

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (CSRF_EXEMPT.has(req.path)) return next();

  const header = req.get("x-csrf-token") ?? "";
  const cookie = (req.cookies as Record<string, string> | undefined)?.["devnotes.csrf"] ?? "";
  const sessionToken = req.session?.csrfToken ?? "";
  const ok =
    header.length > 0 &&
    (sessionToken.length > 0
      ? safeEqual(header, sessionToken)
      : cookie.length > 0 && safeEqual(header, cookie));
  if (!ok) {
    next(new ApiError(403, "CSRF_FAILED", "Missing or invalid CSRF token"));
    return;
  }
  next();
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_PARENTS = new Set([
  "posts",
  "categories",
  "tags",
  "media",
  "projects",
  "folders",
  "redirects",
  "revisions",
]);
const NON_ID_SEGMENTS = new Set(["reorder", "merge", "upload", "folders"]);

/**
 * Reject malformed UUID path params on admin routes with 400 before they
 * reach Prisma (which surfaces them as a 500-class error). The error
 * handler's P2007 mapping remains as a backstop for body ids.
 */
export function validateUuidParams(req: Request, _res: Response, next: NextFunction): void {
  const segments = req.path.split("/").filter(Boolean);
  // req.path here is the remainder after the mount point, e.g.
  // "/<id>/publish" or "/folders/<id>"; the mount segment itself is in
  // req.baseUrl, e.g. "/api/v1/admin/posts".
  const baseSegments = req.baseUrl.split("/").filter(Boolean);
  const all = [...baseSegments, ...segments];
  for (let i = 0; i < all.length - 1; i += 1) {
    if (!ID_PARENTS.has(all[i])) continue;
    const candidate = decodeURIComponent(all[i + 1]);
    if (NON_ID_SEGMENTS.has(candidate)) continue;
    if (!UUID_RE.test(candidate)) {
      next(new ApiError(400, "VALIDATION_ERROR", "Invalid identifier format"));
      return;
    }
  }
  next();
}
