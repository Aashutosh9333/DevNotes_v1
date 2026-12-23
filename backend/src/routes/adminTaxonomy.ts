import { Router } from "express";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { badRequest, notFound } from "../lib/errors";
import { ok } from "../lib/http";
import { categoryTree, mapCategory, mapTag } from "../lib/mappers";
import { assertAcyclic } from "../lib/hierarchy";
import { prisma } from "../lib/prisma";
import { slugify, uniqueSlug } from "../lib/slug";

const uuid = z.string().uuid();

async function assertNoCategoryCycle(
  changes: Array<{ id: string; parentId: string | null }>,
): Promise<void> {
  if (changes.length === 0) return;
  const rows = await prisma.category.findMany({ select: { id: true, parentId: true } });
  const parentOf = new Map(rows.map((r) => [r.id, r.parentId]));
  for (const change of changes) {
    if (change.parentId === change.id) {
      throw badRequest("A category cannot be its own parent");
    }
    parentOf.set(change.id, change.parentId);
  }
  assertAcyclic(parentOf, "category");
}

async function listCategoryTree() {
  const rows = await prisma.category.findMany({
    include: { _count: { select: { posts: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return categoryTree(rows);
}

export const adminCategoriesRouter = Router();

const categorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(120).optional(),
  parentId: uuid.nullable().optional(),
  description: z.string().max(1000).optional(),
  color: z.string().max(30).optional(),
  icon: z.string().max(60).optional(),
  seoTitle: z.string().max(300).optional(),
  metaDescription: z.string().max(500).optional(),
  sortOrder: z.number().int().optional(),
});

adminCategoriesRouter.get("/", async (_req, res, next) => {
  try {
    ok(res, await listCategoryTree());
  } catch (err) {
    next(err);
  }
});

adminCategoriesRouter.post("/", async (req, res, next) => {
  try {
    const body = categorySchema.parse(req.body);
    const slug = await uniqueSlug(slugify(body.slug || body.name), async (s) =>
      Boolean(await prisma.category.findUnique({ where: { slug: s }, select: { id: true } })),
    );
    const created = await prisma.category.create({
      data: {
        name: body.name,
        slug,
        parentId: body.parentId ?? null,
        description: body.description ?? "",
        color: body.color ?? "",
        icon: body.icon ?? "",
        seoTitle: body.seoTitle ?? "",
        metaDescription: body.metaDescription ?? "",
        sortOrder: body.sortOrder ?? 0,
      },
    });
    await logActivity(req.session.userId ?? null, "category.create", "category", created.id, {
      name: created.name,
    });
    ok(res, mapCategory({ ...created, _count: { posts: 0 } }, []), 201);
  } catch (err) {
    next(err);
  }
});

// Registered before /:id so "reorder" is not treated as an id.
const reorderSchema = z.object({
  items: z
    .array(
      z.object({
        id: uuid,
        sortOrder: z.number().int(),
        parentId: uuid.nullable(),
      }),
    )
    .max(500),
});

adminCategoriesRouter.patch("/reorder", async (req, res, next) => {
  try {
    const { items } = reorderSchema.parse(req.body);
    await assertNoCategoryCycle(items);
    await prisma.$transaction(
      items.map((item) =>
        prisma.category.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder, parentId: item.parentId },
        }),
      ),
    );
    ok(res, await listCategoryTree());
  } catch (err) {
    next(err);
  }
});

adminCategoriesRouter.patch("/:id", async (req, res, next) => {
  try {
    const body = categorySchema.partial().parse(req.body);
    const existing = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Category");
    if (body.slug !== undefined && body.slug.trim() === "") {
      throw badRequest("Slug cannot be empty");
    }
    if (body.parentId === existing.id) throw badRequest("A category cannot be its own parent");
    if (body.parentId !== undefined) {
      await assertNoCategoryCycle([{ id: existing.id, parentId: body.parentId }]);
    }
    let slug: string | undefined;
    if (body.slug !== undefined && slugify(body.slug) !== existing.slug) {
      slug = await uniqueSlug(slugify(body.slug), async (s) => {
        const found = await prisma.category.findUnique({
          where: { slug: s },
          select: { id: true },
        });
        return Boolean(found && found.id !== existing.id);
      });
    }
    const updated = await prisma.category.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(slug ? { slug } : {}),
        ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.seoTitle !== undefined ? { seoTitle: body.seoTitle } : {}),
        ...(body.metaDescription !== undefined ? { metaDescription: body.metaDescription } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
      },
      include: { _count: { select: { posts: true } } },
    });
    await logActivity(req.session.userId ?? null, "category.update", "category", existing.id);
    ok(res, mapCategory(updated));
  } catch (err) {
    next(err);
  }
});

adminCategoriesRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Category");
    await prisma.$transaction(async (tx) => {
      // Children move up to the deleted category's parent; post links are
      // removed by cascade, articles themselves are never deleted.
      await tx.category.updateMany({
        where: { parentId: existing.id },
        data: { parentId: existing.parentId },
      });
      await tx.category.delete({ where: { id: existing.id } });
    });
    await logActivity(req.session.userId ?? null, "category.delete", "category", existing.id, {
      name: existing.name,
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});

export const adminTagsRouter = Router();

async function listTags() {
  const rows = await prisma.tag.findMany({
    include: { _count: { select: { posts: true } } },
    orderBy: { name: "asc" },
  });
  return rows.map(mapTag);
}

const tagSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(120).optional(),
  description: z.string().max(1000).optional(),
});

adminTagsRouter.get("/", async (_req, res, next) => {
  try {
    ok(res, await listTags());
  } catch (err) {
    next(err);
  }
});

adminTagsRouter.post("/", async (req, res, next) => {
  try {
    const body = tagSchema.parse(req.body);
    const slug = await uniqueSlug(slugify(body.slug || body.name), async (s) =>
      Boolean(await prisma.tag.findUnique({ where: { slug: s }, select: { id: true } })),
    );
    const created = await prisma.tag.create({
      data: { name: body.name, slug, description: body.description ?? "" },
    });
    await logActivity(req.session.userId ?? null, "tag.create", "tag", created.id, {
      name: created.name,
    });
    ok(res, mapTag({ ...created, _count: { posts: 0 } }), 201);
  } catch (err) {
    next(err);
  }
});

// Registered before /:id.
const mergeSchema = z.object({ sourceId: uuid, targetId: uuid });

adminTagsRouter.post("/merge", async (req, res, next) => {
  try {
    const { sourceId, targetId } = mergeSchema.parse(req.body);
    if (sourceId === targetId) throw badRequest("Cannot merge a tag into itself");
    const [source, target] = await Promise.all([
      prisma.tag.findUnique({ where: { id: sourceId } }),
      prisma.tag.findUnique({ where: { id: targetId } }),
    ]);
    if (!source || !target) throw notFound("Tag");
    await prisma.$transaction(async (tx) => {
      const links = await tx.postTag.findMany({ where: { tagId: sourceId } });
      if (links.length) {
        await tx.postTag.createMany({
          data: links.map((l) => ({ postId: l.postId, tagId: targetId })),
          skipDuplicates: true,
        });
      }
      await tx.tag.delete({ where: { id: sourceId } }); // cascades source links
    });
    await logActivity(req.session.userId ?? null, "tag.merge", "tag", targetId, {
      source: source.name,
      target: target.name,
    });
    const merged = await prisma.tag.findUniqueOrThrow({
      where: { id: targetId },
      include: { _count: { select: { posts: true } } },
    });
    ok(res, mapTag(merged));
  } catch (err) {
    next(err);
  }
});

adminTagsRouter.patch("/:id", async (req, res, next) => {
  try {
    const body = tagSchema.partial().parse(req.body);
    const existing = await prisma.tag.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Tag");
    if (body.slug !== undefined && body.slug.trim() === "") {
      throw badRequest("Slug cannot be empty");
    }
    let slug: string | undefined;
    if (body.slug !== undefined && slugify(body.slug) !== existing.slug) {
      slug = await uniqueSlug(slugify(body.slug), async (s) => {
        const found = await prisma.tag.findUnique({ where: { slug: s }, select: { id: true } });
        return Boolean(found && found.id !== existing.id);
      });
    }
    const updated = await prisma.tag.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(slug ? { slug } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
      include: { _count: { select: { posts: true } } },
    });
    await logActivity(req.session.userId ?? null, "tag.update", "tag", existing.id);
    ok(res, mapTag(updated));
  } catch (err) {
    next(err);
  }
});

adminTagsRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.tag.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Tag");
    await prisma.tag.delete({ where: { id: existing.id } });
    await logActivity(req.session.userId ?? null, "tag.delete", "tag", existing.id, {
      name: existing.name,
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});
