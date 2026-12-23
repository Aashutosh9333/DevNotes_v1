import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { ApiError, badRequest, notFound } from "../lib/errors";
import { ok, okList, pageArgs, paginationSchema } from "../lib/http";
import {
  categoryTree,
  mapPost,
  mapProfile,
  mapProject,
  mapTag,
  postInclude,
  postListSelect,
  profileInclude,
  projectInclude,
} from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { escapeLikeSearch } from "../lib/search";
import { getSiteSettings } from "../lib/settings";

export const publicRouter = Router();

// Dedicated limits for the two unauthenticated POST endpoints (the global
// 600/15min limiter alone allows subscriber spam / page-view inflation).
// Newsletter is strict; page-view is generous so a real reader browsing
// many articles (or a shared NAT IP) is never blocked.
function publicPostLimiter(limit: number, message: string) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res: Response) =>
      res.status(429).json({
        success: false,
        data: null,
        meta: null,
        error: { code: "RATE_LIMITED", message },
      }),
  });
}

const newsletterLimiter = publicPostLimiter(
  20,
  "Too many subscription attempts, try again later",
);
const pageViewLimiter = publicPostLimiter(300, "Too many page-view events, try again later");

const publishedWhere = () => ({
  status: "published" as const,
  publishedAt: { lte: new Date() },
});

const listQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(200).optional(),
  category: z.string().trim().max(120).optional(),
  tag: z.string().trim().max(120).optional(),
  sort: z.enum(["recent", "popular"]).default("recent"),
  featured: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
});

publicRouter.get("/posts", async (req, res, next) => {
  try {
    const q = listQuerySchema.parse(req.query);
    // Search uses ILIKE over title/excerpt/contentText (acceptable per
    // blueprint §7; swap for a tsvector index if the corpus grows).
    const where = {
      ...publishedWhere(),
      ...(q.featured !== undefined ? { isFeatured: q.featured } : {}),
      ...(q.category ? { categories: { some: { category: { slug: q.category } } } } : {}),
      ...(q.tag ? { tags: { some: { tag: { slug: q.tag } } } } : {}),
      ...(q.search
        ? {
            OR: [
              { title: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
              { excerpt: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
              { contentText: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [total, posts] = await Promise.all([
      prisma.post.count({ where }),
      prisma.post.findMany({
        where,
        select: postListSelect,
        orderBy:
          q.sort === "popular"
            ? [{ pageViews: { _count: "desc" } }, { publishedAt: "desc" }]
            : [{ publishedAt: "desc" }],
        ...pageArgs(q.page, q.pageSize),
      }),
    ]);
    okList(
      res,
      posts.map((p) => mapPost(p, { withAuthor: true })),
      q.page,
      q.pageSize,
      total,
    );
  } catch (err) {
    next(err);
  }
});

publicRouter.get("/posts/:slug", async (req, res, next) => {
  try {
    const post = await prisma.post.findFirst({
      where: { slug: req.params.slug, ...publishedWhere() },
      include: postInclude,
    });
    if (!post) {
      const redirect = await prisma.redirect.findUnique({
        where: { fromPath: `/articles/${req.params.slug}` },
      });
      if (redirect) {
        ok(res, { redirectTo: redirect.toPath });
        return;
      }
      throw notFound("Post");
    }
    const categoryIds = post.categories.map((c) => c.category.id);
    const tagIds = post.tags.map((t) => t.tag.id);
    const related =
      categoryIds.length || tagIds.length
        ? await prisma.post.findMany({
            where: {
              ...publishedWhere(),
              id: { not: post.id },
              OR: [
                ...(categoryIds.length
                  ? [{ categories: { some: { categoryId: { in: categoryIds } } } }]
                  : []),
                ...(tagIds.length ? [{ tags: { some: { tagId: { in: tagIds } } } }] : []),
              ],
            },
            select: postListSelect,
            orderBy: { publishedAt: "desc" },
            take: 3,
          })
        : [];
    ok(res, {
      ...mapPost(post, { full: true, withAuthor: true }),
      related: related.map((p) => mapPost(p, { withAuthor: true })),
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get("/categories", async (_req, res, next) => {
  try {
    const rows = await prisma.category.findMany({
      include: {
        _count: {
          select: {
            // Public counts must not leak draft/trashed article numbers.
            posts: { where: { post: publishedWhere() } },
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    ok(res, categoryTree(rows));
  } catch (err) {
    next(err);
  }
});

publicRouter.get("/tags", async (_req, res, next) => {
  try {
    const rows = await prisma.tag.findMany({
      include: {
        _count: {
          select: { posts: { where: { post: publishedWhere() } } },
        },
      },
      orderBy: { name: "asc" },
    });
    ok(res, rows.map(mapTag));
  } catch (err) {
    next(err);
  }
});

const projectQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  tech: z.string().trim().max(80).optional(),
  difficulty: z.string().trim().max(80).optional(),
});

publicRouter.get("/projects", async (req, res, next) => {
  try {
    const q = projectQuerySchema.parse(req.query);
    const projects = await prisma.project.findMany({
      where: {
        isPublished: true,
        ...(q.difficulty ? { difficulty: q.difficulty } : {}),
        ...(q.tech ? { techStack: { has: q.tech } } : {}),
        ...(q.search
          ? {
              OR: [
                { title: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
                { summary: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
                { description: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
              ],
            }
          : {}),
      },
      include: projectInclude,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    ok(res, projects.map(mapProject));
  } catch (err) {
    next(err);
  }
});

publicRouter.get("/projects/:slug", async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { slug: req.params.slug, isPublished: true },
      include: projectInclude,
    });
    if (!project) throw notFound("Project");
    ok(res, mapProject(project));
  } catch (err) {
    next(err);
  }
});

publicRouter.get("/settings", async (_req, res, next) => {
  try {
    const [settings, profile] = await Promise.all([
      getSiteSettings(),
      prisma.profile.findFirst({
        include: profileInclude,
        orderBy: { createdAt: "asc" },
      }),
    ]);
    ok(res, { settings, profile: profile ? mapProfile(profile) : null });
  } catch (err) {
    next(err);
  }
});

const subscribeSchema = z.object({ email: z.string().email().max(254) });

publicRouter.post("/newsletter/subscribe", newsletterLimiter, async (req, res, next) => {
  try {
    const { email } = subscribeSchema.parse(req.body);
    const settings = await getSiteSettings();
    if (!settings.newsletterEnabled) {
      throw new ApiError(403, "NEWSLETTER_DISABLED", "Newsletter subscriptions are disabled");
    }
    const normalized = email.trim().toLowerCase();
    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email: normalized },
    });
    if (existing && existing.status === "subscribed") {
      ok(res, { ok: true, alreadySubscribed: true });
      return;
    }
    if (existing) {
      await prisma.newsletterSubscriber.update({
        where: { id: existing.id },
        data: { status: "subscribed", consentAt: new Date(), unsubscribedAt: null },
      });
      ok(res, { ok: true, alreadySubscribed: false });
      return;
    }
    await prisma.newsletterSubscriber.create({ data: { email: normalized } });
    ok(res, { ok: true, alreadySubscribed: false });
  } catch (err) {
    next(err);
  }
});

const pageViewSchema = z.object({
  path: z.string().trim().min(1).max(500),
  postId: z.string().uuid().optional(),
  referrer: z.string().trim().max(500).optional(),
});

function sourceFromReferrer(referrer: string): string {
  if (!referrer) return "direct";
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    if (/(^|\.)google\./.test(host)) return "google";
    if (/(^|\.)(bing|duckduckgo|yahoo)\./.test(host)) return "search";
    if (/(twitter|x)\.com$/.test(host)) return "twitter";
    if (/linkedin\.com$/.test(host)) return "linkedin";
    if (/(facebook|instagram)\.com$/.test(host)) return "social";
    if (/github\.com$/.test(host)) return "github";
    return "referral";
  } catch {
    return "referral";
  }
}

publicRouter.post("/analytics/page-view", pageViewLimiter, async (req, res, next) => {
  try {
    const body = pageViewSchema.parse(req.body);
    if (!body.path.startsWith("/")) throw badRequest("path must start with /");
    let postId: string | null = null;
    if (body.postId) {
      // Only published, due articles can accrue views; draft/trashed or
      // unknown ids are dropped so analytics cannot be inflated for them.
      const exists = await prisma.post.findFirst({
        where: { id: body.postId, ...publishedWhere() },
        select: { id: true },
      });
      postId = exists?.id ?? null;
    }
    const referrer = body.referrer ?? "";
    // Privacy: store path + referrer category only — never IP or user-agent.
    await prisma.pageView.create({
      data: { postId, path: body.path, referrer, source: sourceFromReferrer(referrer) },
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});
