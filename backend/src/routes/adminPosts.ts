import { Router } from "express";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { emptyDoc, extractMediaIds, extractText, readingTimeMinutes } from "../lib/content";
import { contentJsonSchema } from "../lib/content-schema";
import { badRequest, conflict, notFound } from "../lib/errors";
import { ok, okList, pageArgs, paginationSchema } from "../lib/http";
import { mapPost, postInclude, postListSelect } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { escapeLikeSearch } from "../lib/search";
import { slugify, uniqueSlug } from "../lib/slug";
import { httpUrlField } from "../lib/urls";

export const adminPostsRouter = Router();

const uuid = z.string().uuid();

const postFieldsSchema = z.object({
  title: z.string().trim().max(300).optional(),
  slug: z.string().trim().max(160).optional(),
  excerpt: z.string().max(2000).optional(),
  // Recursive node/mark allowlist; unknown attrs stripped, unknown
  // node/mark types and unsafe URLs rejected (lib/content-schema).
  contentJson: contentJsonSchema.optional(),
  coverMediaId: uuid.nullable().optional(),
  isFeatured: z.boolean().optional(),
  categoryIds: z.array(uuid).max(50).optional(),
  tagIds: z.array(uuid).max(50).optional(),
  seoTitle: z.string().max(300).optional(),
  metaDescription: z.string().max(500).optional(),
  canonicalUrl: httpUrlField().optional(),
  robotsIndex: z.boolean().optional(),
  robotsFollow: z.boolean().optional(),
});

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function syncRelations(
  tx: Tx,
  postId: string,
  input: {
    categoryIds?: string[];
    tagIds?: string[];
    coverMediaId?: string | null;
    contentJson?: unknown;
  },
): Promise<void> {
  if (input.categoryIds !== undefined) {
    await tx.postCategory.deleteMany({ where: { postId } });
    if (input.categoryIds.length) {
      await tx.postCategory.createMany({
        data: [...new Set(input.categoryIds)].map((categoryId) => ({ postId, categoryId })),
        skipDuplicates: true,
      });
    }
  }
  if (input.tagIds !== undefined) {
    await tx.postTag.deleteMany({ where: { postId } });
    if (input.tagIds.length) {
      await tx.postTag.createMany({
        data: [...new Set(input.tagIds)].map((tagId) => ({ postId, tagId })),
        skipDuplicates: true,
      });
    }
  }
  if (input.coverMediaId !== undefined) {
    await tx.postMedia.deleteMany({ where: { postId, usageType: "cover" } });
    if (input.coverMediaId) {
      await tx.postMedia.create({
        data: { postId, mediaId: input.coverMediaId, usageType: "cover" },
      });
    }
  }
  if (input.contentJson !== undefined) {
    const mediaIds = extractMediaIds(input.contentJson);
    // Only link media that actually exists.
    const existing = mediaIds.length
      ? await tx.mediaAsset.findMany({
          where: { id: { in: mediaIds } },
          select: { id: true },
        })
      : [];
    await tx.postMedia.deleteMany({ where: { postId, usageType: "body" } });
    if (existing.length) {
      await tx.postMedia.createMany({
        data: existing.map((m) => ({ postId, mediaId: m.id, usageType: "body" as const })),
        skipDuplicates: true,
      });
    }
  }
}

async function getPostOr404(id: string) {
  const post = await prisma.post.findUnique({ where: { id }, include: postInclude });
  if (!post) throw notFound("Post");
  return post;
}

const adminListSchema = paginationSchema.extend({
  status: z.enum(["draft", "published", "scheduled", "archived", "trashed"]).optional(),
  search: z.string().trim().max(200).optional(),
  categoryId: uuid.optional(),
  tagId: uuid.optional(),
});

adminPostsRouter.get("/", async (req, res, next) => {
  try {
    const q = adminListSchema.parse(req.query);
    const where = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.categoryId ? { categories: { some: { categoryId: q.categoryId } } } : {}),
      ...(q.tagId ? { tags: { some: { tagId: q.tagId } } } : {}),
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
        orderBy: { updatedAt: "desc" },
        ...pageArgs(q.page, q.pageSize),
      }),
    ]);
    okList(
      res,
      posts.map((p) => mapPost(p)),
      q.page,
      q.pageSize,
      total,
    );
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.post("/", async (req, res, next) => {
  try {
    const body = postFieldsSchema.parse(req.body ?? {});
    const title = body.title?.trim() || "Untitled article";
    const baseSlug = slugify(body.slug?.trim() || title);
    const slug = await uniqueSlug(baseSlug, async (s) =>
      Boolean(await prisma.post.findUnique({ where: { slug: s }, select: { id: true } })),
    );
    const contentJson = body.contentJson ?? emptyDoc;
    const contentText = extractText(contentJson);
    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          title,
          slug,
          excerpt: body.excerpt ?? "",
          contentJson: contentJson as never,
          contentText,
          readingTimeMinutes: readingTimeMinutes(contentText),
          authorId: req.session.userId as string,
          coverMediaId: body.coverMediaId ?? null,
          isFeatured: body.isFeatured ?? false,
          seoTitle: body.seoTitle ?? "",
          metaDescription: body.metaDescription ?? "",
          canonicalUrl: body.canonicalUrl ?? "",
          robotsIndex: body.robotsIndex ?? true,
          robotsFollow: body.robotsFollow ?? true,
        },
      });
      await syncRelations(tx, created.id, {
        categoryIds: body.categoryIds,
        tagIds: body.tagIds,
        coverMediaId: body.coverMediaId,
        contentJson,
      });
      return tx.post.findUniqueOrThrow({ where: { id: created.id }, include: postInclude });
    });
    await logActivity(req.session.userId ?? null, "post.create", "post", post.id, {
      title: post.title,
    });
    ok(res, mapPost(post, { full: true }), 201);
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.get("/:id", async (req, res, next) => {
  try {
    const post = await getPostOr404(req.params.id);
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

const patchSchema = postFieldsSchema.extend({ version: z.number().int().min(1) });

adminPostsRouter.patch("/:id", async (req, res, next) => {
  try {
    const body = patchSchema.parse(req.body);
    if (body.slug !== undefined && body.slug.trim() === "") {
      throw badRequest("Slug cannot be empty");
    }
    const existing = await getPostOr404(req.params.id);

    let newSlug: string | undefined;
    if (body.slug !== undefined && slugify(body.slug) !== existing.slug) {
      const base = slugify(body.slug || existing.title);
      newSlug = await uniqueSlug(base, async (s) => {
        const found = await prisma.post.findUnique({
          where: { slug: s },
          select: { id: true },
        });
        return Boolean(found && found.id !== existing.id);
      });
    }

    const contentText = body.contentJson !== undefined ? extractText(body.contentJson) : undefined;

    const post = await prisma.$transaction(async (tx) => {
      // Optimistic lock: only update if the client's version is current.
      const { count } = await tx.post.updateMany({
        where: { id: existing.id, version: body.version },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(newSlug ? { slug: newSlug } : {}),
          ...(body.excerpt !== undefined ? { excerpt: body.excerpt } : {}),
          ...(body.contentJson !== undefined
            ? {
                contentJson: body.contentJson as never,
                contentText,
                readingTimeMinutes: readingTimeMinutes(contentText ?? ""),
              }
            : {}),
          ...(body.coverMediaId !== undefined ? { coverMediaId: body.coverMediaId } : {}),
          ...(body.isFeatured !== undefined ? { isFeatured: body.isFeatured } : {}),
          ...(body.seoTitle !== undefined ? { seoTitle: body.seoTitle } : {}),
          ...(body.metaDescription !== undefined ? { metaDescription: body.metaDescription } : {}),
          ...(body.canonicalUrl !== undefined ? { canonicalUrl: body.canonicalUrl } : {}),
          ...(body.robotsIndex !== undefined ? { robotsIndex: body.robotsIndex } : {}),
          ...(body.robotsFollow !== undefined ? { robotsFollow: body.robotsFollow } : {}),
          version: { increment: 1 },
        },
      });
      if (count === 0) {
        throw conflict(
          "VERSION_CONFLICT",
          "This article was changed elsewhere. Reload to get the latest version.",
        );
      }
      await syncRelations(tx, existing.id, {
        categoryIds: body.categoryIds,
        tagIds: body.tagIds,
        coverMediaId: body.coverMediaId,
        contentJson: body.contentJson,
      });
      // Slug change on a published post: keep the old URL working.
      if (newSlug && existing.status === "published") {
        await tx.redirect.upsert({
          where: { fromPath: `/articles/${existing.slug}` },
          create: {
            fromPath: `/articles/${existing.slug}`,
            toPath: `/articles/${newSlug}`,
            statusCode: 301,
          },
          update: { toPath: `/articles/${newSlug}` },
        });
      }
      return tx.post.findUniqueOrThrow({ where: { id: existing.id }, include: postInclude });
    });
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

function assertPublishable(post: {
  title: string;
  slug: string;
  contentText: string;
  status: string;
}) {
  if (post.status === "trashed") {
    throw badRequest("Restore this article from trash before publishing", "NOT_PUBLISHABLE");
  }
  if (!post.title.trim() || post.title.trim() === "Untitled article") {
    throw badRequest("Give the article a real title before publishing", "NOT_PUBLISHABLE");
  }
  if (!post.slug.trim()) throw badRequest("Article needs a slug", "NOT_PUBLISHABLE");
  if (!post.contentText.trim()) {
    throw badRequest("Article content is empty", "NOT_PUBLISHABLE");
  }
}

async function snapshotRevision(post: {
  id: string;
  version: number;
  title: string;
  contentJson: unknown;
}) {
  await prisma.postRevision.create({
    data: {
      postId: post.id,
      version: post.version,
      title: post.title,
      contentJson: post.contentJson as never,
    },
  });
}

adminPostsRouter.post("/:id/publish", async (req, res, next) => {
  try {
    const existing = await getPostOr404(req.params.id);
    assertPublishable(existing);
    await snapshotRevision(existing);
    const post = await prisma.post.update({
      where: { id: existing.id },
      data: {
        status: "published",
        publishedAt: existing.publishedAt ?? new Date(),
        scheduledAt: null,
        deletedAt: null,
        version: { increment: 1 },
      },
      include: postInclude,
    });
    await logActivity(req.session.userId ?? null, "post.publish", "post", post.id, {
      title: post.title,
    });
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

const scheduleSchema = z.object({ scheduledAt: z.string().datetime() });

adminPostsRouter.post("/:id/schedule", async (req, res, next) => {
  try {
    const { scheduledAt } = scheduleSchema.parse(req.body);
    const when = new Date(scheduledAt);
    if (when.getTime() <= Date.now()) {
      throw badRequest("scheduledAt must be in the future");
    }
    const existing = await getPostOr404(req.params.id);
    assertPublishable(existing);
    await snapshotRevision(existing);
    const post = await prisma.post.update({
      where: { id: existing.id },
      data: { status: "scheduled", scheduledAt: when, version: { increment: 1 } },
      include: postInclude,
    });
    await logActivity(req.session.userId ?? null, "post.schedule", "post", post.id, {
      scheduledAt: when.toISOString(),
    });
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

async function transition(id: string, data: Record<string, unknown>) {
  await getPostOr404(id);
  return prisma.post.update({
    where: { id },
    data: { ...data, version: { increment: 1 } },
    include: postInclude,
  });
}

adminPostsRouter.post("/:id/unpublish", async (req, res, next) => {
  try {
    const post = await transition(req.params.id, { status: "draft", scheduledAt: null });
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.post("/:id/archive", async (req, res, next) => {
  try {
    const post = await transition(req.params.id, { status: "archived", scheduledAt: null });
    await logActivity(req.session.userId ?? null, "post.archive", "post", post.id);
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.post("/:id/restore", async (req, res, next) => {
  try {
    const existing = await getPostOr404(req.params.id);
    if (existing.status !== "archived" && existing.status !== "trashed") {
      throw badRequest("Only archived or trashed articles can be restored");
    }
    const post = await transition(req.params.id, {
      status: "draft",
      deletedAt: null,
      scheduledAt: null,
    });
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.post("/:id/duplicate", async (req, res, next) => {
  try {
    const existing = await getPostOr404(req.params.id);
    const slug = await uniqueSlug(`${existing.slug}-copy`, async (s) =>
      Boolean(await prisma.post.findUnique({ where: { slug: s }, select: { id: true } })),
    );
    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          title: `${existing.title} (copy)`,
          slug,
          excerpt: existing.excerpt,
          contentJson: existing.contentJson as never,
          contentText: existing.contentText,
          readingTimeMinutes: existing.readingTimeMinutes,
          status: "draft",
          authorId: existing.authorId,
          coverMediaId: existing.coverMediaId,
          isFeatured: false,
          seoTitle: existing.seoTitle,
          metaDescription: existing.metaDescription,
          canonicalUrl: "",
          robotsIndex: existing.robotsIndex,
          robotsFollow: existing.robotsFollow,
        },
      });
      await syncRelations(tx, created.id, {
        categoryIds: existing.categories.map((c) => c.category.id),
        tagIds: existing.tags.map((t) => t.tag.id),
        coverMediaId: existing.coverMediaId,
        contentJson: existing.contentJson,
      });
      return tx.post.findUniqueOrThrow({ where: { id: created.id }, include: postInclude });
    });
    await logActivity(req.session.userId ?? null, "post.create", "post", post.id, {
      duplicatedFrom: existing.id,
    });
    ok(res, mapPost(post, { full: true }), 201);
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await getPostOr404(req.params.id);
    await prisma.post.update({
      where: { id: existing.id },
      data: { status: "trashed", deletedAt: new Date(), version: { increment: 1 } },
    });
    await logActivity(req.session.userId ?? null, "post.delete", "post", existing.id, {
      title: existing.title,
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.get("/:id/revisions", async (req, res, next) => {
  try {
    await getPostOr404(req.params.id);
    const revisions = await prisma.postRevision.findMany({
      where: { postId: req.params.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    ok(
      res,
      revisions.map((r) => ({
        id: r.id,
        postId: r.postId,
        version: r.version,
        title: r.title,
        createdAt: r.createdAt.toISOString(),
      })),
    );
  } catch (err) {
    next(err);
  }
});

adminPostsRouter.post("/:id/revisions/:revisionId/restore", async (req, res, next) => {
  try {
    const existing = await getPostOr404(req.params.id);
    const revision = await prisma.postRevision.findFirst({
      where: { id: req.params.revisionId, postId: existing.id },
    });
    if (!revision) throw notFound("Revision");
    const contentText = extractText(revision.contentJson);
    const post = await prisma.$transaction(async (tx) => {
      const updated = await tx.post.update({
        where: { id: existing.id },
        data: {
          title: revision.title,
          contentJson: revision.contentJson as never,
          contentText,
          readingTimeMinutes: readingTimeMinutes(contentText),
          version: { increment: 1 },
        },
        include: postInclude,
      });
      await syncRelations(tx, existing.id, { contentJson: revision.contentJson });
      return updated;
    });
    ok(res, mapPost(post, { full: true }));
  } catch (err) {
    next(err);
  }
});
