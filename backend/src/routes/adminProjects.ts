import { Router } from "express";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { badRequest, notFound } from "../lib/errors";
import { ok } from "../lib/http";
import { mapProject, projectInclude } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { slugify, uniqueSlug } from "../lib/slug";
import { httpUrlField } from "../lib/urls";

export const adminProjectsRouter = Router();

const uuid = z.string().uuid();
const projectSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().max(160).optional(),
  summary: z.string().max(1000).optional(),
  description: z.string().max(10000).optional(),
  difficulty: z.string().max(80).optional(),
  techStack: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  coverMediaId: uuid.nullable().optional(),
  relatedPostId: uuid.nullable().optional(),
  repoUrl: httpUrlField().optional(),
  liveUrl: httpUrlField().optional(),
  sortOrder: z.number().int().optional(),
  isPublished: z.boolean().optional(),
});

adminProjectsRouter.get("/", async (_req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      include: projectInclude,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    ok(res, projects.map(mapProject));
  } catch (err) {
    next(err);
  }
});

adminProjectsRouter.post("/", async (req, res, next) => {
  try {
    const body = projectSchema.parse(req.body);
    const slug = await uniqueSlug(slugify(body.slug || body.title), async (s) =>
      Boolean(await prisma.project.findUnique({ where: { slug: s }, select: { id: true } })),
    );
    const project = await prisma.project.create({
      data: {
        title: body.title,
        slug,
        summary: body.summary ?? "",
        description: body.description ?? "",
        difficulty: body.difficulty ?? "",
        techStack: body.techStack ?? [],
        coverMediaId: body.coverMediaId ?? null,
        relatedPostId: body.relatedPostId ?? null,
        repoUrl: body.repoUrl ?? "",
        liveUrl: body.liveUrl ?? "",
        sortOrder: body.sortOrder ?? 0,
        isPublished: body.isPublished ?? false,
      },
      include: projectInclude,
    });
    await logActivity(req.session.userId ?? null, "project.create", "project", project.id, {
      title: project.title,
    });
    ok(res, mapProject(project), 201);
  } catch (err) {
    next(err);
  }
});

adminProjectsRouter.patch("/:id", async (req, res, next) => {
  try {
    const body = projectSchema.partial().parse(req.body);
    const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Project");
    if (body.slug !== undefined && body.slug.trim() === "") {
      throw badRequest("Slug cannot be empty");
    }
    let slug: string | undefined;
    if (body.slug !== undefined && slugify(body.slug) !== existing.slug) {
      slug = await uniqueSlug(slugify(body.slug), async (s) => {
        const found = await prisma.project.findUnique({
          where: { slug: s },
          select: { id: true },
        });
        return Boolean(found && found.id !== existing.id);
      });
    }
    const project = await prisma.project.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(slug ? { slug } : {}),
        ...(body.summary !== undefined ? { summary: body.summary } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.difficulty !== undefined ? { difficulty: body.difficulty } : {}),
        ...(body.techStack !== undefined ? { techStack: body.techStack } : {}),
        ...(body.coverMediaId !== undefined ? { coverMediaId: body.coverMediaId } : {}),
        ...(body.relatedPostId !== undefined ? { relatedPostId: body.relatedPostId } : {}),
        ...(body.repoUrl !== undefined ? { repoUrl: body.repoUrl } : {}),
        ...(body.liveUrl !== undefined ? { liveUrl: body.liveUrl } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
        ...(body.isPublished !== undefined ? { isPublished: body.isPublished } : {}),
      },
      include: projectInclude,
    });
    await logActivity(req.session.userId ?? null, "project.update", "project", project.id);
    ok(res, mapProject(project));
  } catch (err) {
    next(err);
  }
});

adminProjectsRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Project");
    await prisma.project.delete({ where: { id: existing.id } });
    await logActivity(req.session.userId ?? null, "project.delete", "project", existing.id, {
      title: existing.title,
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});
