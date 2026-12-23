import { Router } from "express";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { badRequest, notFound } from "../lib/errors";
import { ok, okList, pageArgs, paginationSchema } from "../lib/http";
import { mapPost, mapProfile, postListSelect, profileInclude } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { getSiteSettings, updateSiteSettings } from "../lib/settings";
import { httpUrlField } from "../lib/urls";

const uuid = z.string().uuid();

export const adminSettingsRouter = Router();

const profileSchema = z.object({
  displayName: z.string().trim().max(120).optional(),
  authorTitle: z.string().trim().max(160).optional(),
  bio: z.string().max(2000).optional(),
  avatarMediaId: uuid.nullable().optional(),
  socialLinks: z
    .object({
      github: httpUrlField(300).optional(),
      linkedin: httpUrlField(300).optional(),
      twitter: httpUrlField(300).optional(),
      website: httpUrlField(300).optional(),
    })
    .optional(),
});

async function getOrCreateProfile(userId: string) {
  return prisma.profile.upsert({
    where: { userId },
    create: { userId },
    update: {},
    include: profileInclude,
  });
}

adminSettingsRouter.get("/profile", async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.session.userId as string);
    ok(res, mapProfile(profile));
  } catch (err) {
    next(err);
  }
});

adminSettingsRouter.patch("/profile", async (req, res, next) => {
  try {
    const body = profileSchema.parse(req.body);
    const userId = req.session.userId as string;
    const current = await getOrCreateProfile(userId);
    // Merge social links so a partial update cannot wipe the others.
    const mergedSocialLinks =
      body.socialLinks !== undefined
        ? {
            ...(typeof current.socialLinks === "object" && current.socialLinks !== null
              ? (current.socialLinks as Record<string, unknown>)
              : {}),
            ...body.socialLinks,
          }
        : undefined;
    const profile = await prisma.profile.update({
      where: { userId },
      data: {
        ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
        ...(body.authorTitle !== undefined ? { authorTitle: body.authorTitle } : {}),
        ...(body.bio !== undefined ? { bio: body.bio } : {}),
        ...(body.avatarMediaId !== undefined ? { avatarMediaId: body.avatarMediaId } : {}),
        ...(mergedSocialLinks !== undefined ? { socialLinks: mergedSocialLinks } : {}),
      },
      include: profileInclude,
    });
    await logActivity(userId, "settings.profile_update", "profile", profile.id);
    ok(res, mapProfile(profile));
  } catch (err) {
    next(err);
  }
});

const siteSchema = z.object({
  siteName: z.string().trim().min(1).max(120).optional(),
  tagline: z.string().max(300).optional(),
  description: z.string().max(1000).optional(),
  timezone: z.string().max(80).optional(),
  dateFormat: z.string().max(60).optional(),
  defaultSeoTitle: z.string().max(300).optional(),
  defaultMetaDescription: z.string().max(500).optional(),
  newsletterEnabled: z.boolean().optional(),
});

adminSettingsRouter.get("/site", async (_req, res, next) => {
  try {
    ok(res, await getSiteSettings());
  } catch (err) {
    next(err);
  }
});

adminSettingsRouter.patch("/site", async (req, res, next) => {
  try {
    const body = siteSchema.parse(req.body);
    const settings = await updateSiteSettings(body);
    await logActivity(req.session.userId ?? null, "settings.site_update", "site_settings", null, {
      keys: Object.keys(body),
    });
    ok(res, settings);
  } catch (err) {
    next(err);
  }
});

// ---- SEO ----
export const adminSeoRouter = Router();

adminSeoRouter.get("/issues", async (_req, res, next) => {
  try {
    const posts = await prisma.post.findMany({
      where: { status: { in: ["published", "scheduled", "draft"] } },
      select: {
        id: true,
        title: true,
        slug: true,
        seoTitle: true,
        metaDescription: true,
        excerpt: true,
        coverMediaId: true,
        categories: { select: { categoryId: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    const issues = posts
      .map((p) => {
        const problems: string[] = [];
        if (!p.seoTitle.trim()) problems.push("Missing SEO title");
        else if (p.seoTitle.length > 60) problems.push("SEO title longer than 60 characters");
        if (!p.metaDescription.trim()) problems.push("Missing meta description");
        else if (p.metaDescription.length < 50)
          problems.push("Meta description shorter than 50 characters");
        else if (p.metaDescription.length > 160)
          problems.push("Meta description longer than 160 characters");
        if (!p.excerpt.trim()) problems.push("Missing excerpt");
        if (!p.coverMediaId) problems.push("Missing cover image");
        if (p.categories.length === 0) problems.push("No categories assigned");
        return { postId: p.id, title: p.title, slug: p.slug, problems };
      })
      .filter((i) => i.problems.length > 0);
    ok(res, {
      issues,
      summary: { totalPosts: posts.length, postsWithIssues: issues.length },
    });
  } catch (err) {
    next(err);
  }
});

const redirectSchema = z.object({
  fromPath: z.string().trim().min(1).max(500),
  toPath: z.string().trim().min(1).max(500),
  statusCode: z
    .number()
    .int()
    .refine((v) => [301, 302, 307, 308].includes(v))
    .optional(),
});

function mapRedirect(r: {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  createdAt: Date;
}) {
  return {
    id: r.id,
    fromPath: r.fromPath,
    toPath: r.toPath,
    statusCode: r.statusCode,
    createdAt: r.createdAt.toISOString(),
  };
}

adminSeoRouter.get("/redirects", async (_req, res, next) => {
  try {
    const rows = await prisma.redirect.findMany({ orderBy: { createdAt: "desc" } });
    ok(res, rows.map(mapRedirect));
  } catch (err) {
    next(err);
  }
});

adminSeoRouter.post("/redirects", async (req, res, next) => {
  try {
    const body = redirectSchema.parse(req.body);
    if (!body.fromPath.startsWith("/") || !body.toPath.startsWith("/")) {
      throw badRequest("fromPath and toPath must start with /");
    }
    if (body.fromPath === body.toPath) throw badRequest("fromPath and toPath must differ");
    const redirect = await prisma.redirect.create({
      data: {
        fromPath: body.fromPath,
        toPath: body.toPath,
        statusCode: body.statusCode ?? 301,
      },
    });
    ok(res, mapRedirect(redirect), 201);
  } catch (err) {
    next(err);
  }
});

adminSeoRouter.delete("/redirects/:id", async (req, res, next) => {
  try {
    const existing = await prisma.redirect.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Redirect");
    await prisma.redirect.delete({ where: { id: existing.id } });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});

// ---- Analytics + newsletter ----
export const adminAnalyticsRouter = Router();

adminAnalyticsRouter.get("/overview", async (_req, res, next) => {
  try {
    const settings = await getSiteSettings();
    let timezone = settings.timezone || "Asia/Kolkata";
    try {
      new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    } catch {
      timezone = "Asia/Kolkata";
    }
    // 14-day window ending today in the site timezone. Aggregation runs
    // in SQL (DATE_TRUNC in the site timezone) instead of loading every
    // page-view row into memory.
    const dayRows = await prisma.$queryRaw<{ day: Date; views: bigint }[]>`
      SELECT DATE_TRUNC('day', "viewed_at" AT TIME ZONE ${timezone}) AS day,
             COUNT(*)::bigint AS views
      FROM "page_views"
      WHERE "viewed_at" >= (DATE_TRUNC('day', NOW() AT TIME ZONE ${timezone}) - INTERVAL '13 days') AT TIME ZONE ${timezone}
      GROUP BY day
      ORDER BY day`;
    const perDay = new Map<string, number>();
    for (const row of dayRows) {
      perDay.set(row.day.toISOString().slice(0, 10), Number(row.views));
    }
    const viewsByDay: { date: string; views: number }[] = [];
    const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
    const today = new Date(`${todayKey}T00:00:00.000Z`);
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      viewsByDay.push({ date: key, views: perDay.get(key) ?? 0 });
    }

    const [byStatus, media, subscribers, views, top, recentPosts, recentActivity] =
      await Promise.all([
        prisma.post.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.mediaAsset.count(),
        prisma.newsletterSubscriber.count({ where: { status: "subscribed" } }),
        prisma.pageView.count(),
        prisma.pageView.groupBy({
          by: ["postId"],
          where: { postId: { not: null } },
          _count: { _all: true },
          orderBy: { _count: { postId: "desc" } },
          // Over-fetch: unpublished posts are filtered out below.
          take: 20,
        }),
        prisma.post.findMany({
          select: postListSelect,
          orderBy: { updatedAt: "desc" },
          take: 5,
        }),
        prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
      ]);

    const count = (status: string) => byStatus.find((s) => s.status === status)?._count._all ?? 0;

    const topPostRows = top.length
      ? await prisma.post.findMany({
          where: {
            id: { in: top.map((t) => t.postId as string) },
            status: "published",
            publishedAt: { lte: new Date() },
          },
          select: { id: true, title: true, slug: true },
        })
      : [];
    const topPosts = top
      .map((t) => {
        const post = topPostRows.find((p) => p.id === t.postId);
        return post
          ? { id: post.id, title: post.title, slug: post.slug, views: t._count._all }
          : null;
      })
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .slice(0, 5);

    ok(res, {
      totals: {
        published: count("published"),
        drafts: count("draft"),
        scheduled: count("scheduled"),
        archived: count("archived"),
        trashed: count("trashed"),
        media,
        subscribers,
        views,
      },
      viewsByDay,
      topPosts,
      recentPosts: recentPosts.map((p) => mapPost(p)),
      recentActivity: recentActivity.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export const adminNewsletterRouter = Router();

adminNewsletterRouter.get("/subscribers", async (req, res, next) => {
  try {
    const q = paginationSchema.parse(req.query);
    const [total, rows] = await Promise.all([
      prisma.newsletterSubscriber.count(),
      prisma.newsletterSubscriber.findMany({
        orderBy: { createdAt: "desc" },
        ...pageArgs(q.page, q.pageSize),
      }),
    ]);
    okList(
      res,
      rows.map((s) => ({
        id: s.id,
        email: s.email,
        status: s.status,
        consentAt: s.consentAt.toISOString(),
        unsubscribedAt: s.unsubscribedAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
      })),
      q.page,
      q.pageSize,
      total,
    );
  } catch (err) {
    next(err);
  }
});
