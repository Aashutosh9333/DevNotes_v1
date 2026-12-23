import path from "node:path";
import { Router } from "express";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { badRequest, conflict, notFound } from "../lib/errors";
import { ok, okList, pageArgs, paginationSchema } from "../lib/http";
import { mapMedia, type MediaRow } from "../lib/mappers";
import { assertAcyclic } from "../lib/hierarchy";
import { prisma } from "../lib/prisma";
import { escapeLikeSearch } from "../lib/search";
import { deleteStoredFile, sanitizeFilename, storeFile } from "../lib/storage";

export const adminMediaRouter = Router();

const uuid = z.string().uuid();
const MAX_BYTES = 10 * 1024 * 1024;
// SVG uploads are blocked entirely: SVG is an XML document that can carry
// script, and serving it inline from our origin is an XSS risk.
const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);
const RASTER = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/** Sniff the real file type from magic bytes; never trust client MIME. */
function sniffMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (buffer.length >= 6 && ["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString("ascii"))) {
    return "image/gif";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(badRequest(`File type ${file.mimetype} is not allowed`, "UNSUPPORTED_FILE_TYPE"));
  },
});

/**
 * Usage counts for a page of assets in ~4 grouped queries total
 * (previously 5 queries PER asset). Semantics unchanged: body refs +
 * max(cover refs via post.coverMediaId, cover refs via post_media) +
 * avatar refs + project cover refs.
 */
async function usageCounts(mediaIds: string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>(mediaIds.map((id) => [id, 0]));
  if (mediaIds.length === 0) return result;
  const [postMedia, covers, avatars, projectCovers] = await Promise.all([
    prisma.postMedia.groupBy({
      by: ["mediaId", "usageType"],
      where: { mediaId: { in: mediaIds } },
      _count: { _all: true },
    }),
    prisma.post.groupBy({
      by: ["coverMediaId"],
      where: { coverMediaId: { in: mediaIds } },
      _count: { _all: true },
    }),
    prisma.profile.groupBy({
      by: ["avatarMediaId"],
      where: { avatarMediaId: { in: mediaIds } },
      _count: { _all: true },
    }),
    prisma.project.groupBy({
      by: ["coverMediaId"],
      where: { coverMediaId: { in: mediaIds } },
      _count: { _all: true },
    }),
  ]);
  const body = new Map<string, number>();
  const postMediaTotal = new Map<string, number>();
  for (const row of postMedia) {
    postMediaTotal.set(row.mediaId, (postMediaTotal.get(row.mediaId) ?? 0) + row._count._all);
    if (row.usageType === "body") body.set(row.mediaId, row._count._all);
  }
  const cover = new Map(covers.map((r) => [r.coverMediaId as string, r._count._all]));
  const avatar = new Map(avatars.map((r) => [r.avatarMediaId as string, r._count._all]));
  const projectCover = new Map(
    projectCovers.map((r) => [r.coverMediaId as string, r._count._all]),
  );
  for (const id of mediaIds) {
    const bodyRefs = body.get(id) ?? 0;
    result.set(
      id,
      bodyRefs +
        Math.max(cover.get(id) ?? 0, (postMediaTotal.get(id) ?? 0) - bodyRefs) +
        (avatar.get(id) ?? 0) +
        (projectCover.get(id) ?? 0),
    );
  }
  return result;
}

async function usageCount(mediaId: string): Promise<number> {
  return (await usageCounts([mediaId])).get(mediaId) ?? 0;
}

async function withUsage(rows: MediaRow[]) {
  const counts = await usageCounts(rows.map((r) => r.id));
  return rows.map((r) => mapMedia(r, counts.get(r.id) ?? 0));
}

// ---- Folders (registered before /:id) ----
const folderSchema = z.object({
  name: z.string().trim().min(1).max(120),
  parentId: uuid.nullable().optional(),
});

function mapFolder(f: { id: string; name: string; parentId: string | null; createdAt: Date }) {
  return { id: f.id, name: f.name, parentId: f.parentId, createdAt: f.createdAt.toISOString() };
}

adminMediaRouter.get("/folders", async (_req, res, next) => {
  try {
    const folders = await prisma.mediaFolder.findMany({ orderBy: { name: "asc" } });
    ok(res, folders.map(mapFolder));
  } catch (err) {
    next(err);
  }
});

adminMediaRouter.post("/folders", async (req, res, next) => {
  try {
    const body = folderSchema.parse(req.body);
    const folder = await prisma.mediaFolder.create({
      data: { name: body.name, parentId: body.parentId ?? null },
    });
    ok(res, mapFolder(folder), 201);
  } catch (err) {
    next(err);
  }
});

adminMediaRouter.patch("/folders/:id", async (req, res, next) => {
  try {
    const body = folderSchema.partial().parse(req.body);
    const existing = await prisma.mediaFolder.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Folder");
    if (body.parentId === existing.id) throw badRequest("A folder cannot be its own parent");
    if (body.parentId !== undefined) {
      const rows = await prisma.mediaFolder.findMany({
        select: { id: true, parentId: true },
      });
      const parentOf = new Map(rows.map((r) => [r.id, r.parentId]));
      parentOf.set(existing.id, body.parentId);
      assertAcyclic(parentOf, "folder");
    }
    const folder = await prisma.mediaFolder.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
      },
    });
    ok(res, mapFolder(folder));
  } catch (err) {
    next(err);
  }
});

adminMediaRouter.delete("/folders/:id", async (req, res, next) => {
  try {
    const existing = await prisma.mediaFolder.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Folder");
    await prisma.$transaction(async (tx) => {
      // Assets and child folders move to root; nothing is deleted.
      await tx.mediaAsset.updateMany({
        where: { folderId: existing.id },
        data: { folderId: null },
      });
      await tx.mediaFolder.updateMany({
        where: { parentId: existing.id },
        data: { parentId: existing.parentId },
      });
      await tx.mediaFolder.delete({ where: { id: existing.id } });
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});

// ---- Assets ----
const listSchema = paginationSchema.extend({
  search: z.string().trim().max(200).optional(),
  folderId: z.union([uuid, z.literal("root")]).optional(),
  type: z.enum(["image", "document"]).optional(),
});

adminMediaRouter.get("/", async (req, res, next) => {
  try {
    const q = listSchema.parse(req.query);
    const where = {
      ...(q.folderId === "root" ? { folderId: null } : q.folderId ? { folderId: q.folderId } : {}),
      ...(q.type === "image"
        ? { mimeType: { startsWith: "image/" } }
        : q.type === "document"
          ? { mimeType: { not: { startsWith: "image/" } } }
          : {}),
      ...(q.search
        ? {
            OR: [
              { filename: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
              { originalName: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
              { altText: { contains: escapeLikeSearch(q.search), mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.mediaAsset.count({ where }),
      prisma.mediaAsset.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...pageArgs(q.page, q.pageSize),
      }),
    ]);
    okList(res, await withUsage(rows), q.page, q.pageSize, total);
  } catch (err) {
    next(err);
  }
});

adminMediaRouter.post("/upload", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw badRequest("No file uploaded (multipart field 'file')");
    const folderIdRaw = typeof req.body?.folderId === "string" ? req.body.folderId : "";
    const altText = typeof req.body?.altText === "string" ? req.body.altText.slice(0, 500) : "";
    const folderId = folderIdRaw ? uuid.parse(folderIdRaw) : null;
    if (folderId) {
      const folder = await prisma.mediaFolder.findUnique({ where: { id: folderId } });
      if (!folder) throw badRequest("folderId does not exist");
    }

    let buffer = req.file.buffer;
    // Verify content, not the client-supplied MIME type.
    const sniffed = sniffMimeType(buffer);
    if (!sniffed || sniffed !== req.file.mimetype) {
      throw badRequest(
        "File content does not match an allowed file type",
        "UNSUPPORTED_FILE_TYPE",
      );
    }
    let mimeType = sniffed;
    let filename = sanitizeFilename(req.file.originalname);
    let width: number | null = null;
    let height: number | null = null;

    if (RASTER.has(mimeType)) {
      // Normalise raster images: cap width at 1920, store a WebP variant.
      // A file with an image MIME type but corrupt/truncated bytes makes
      // Sharp throw on decode — that is a client error (400), not a 500.
      try {
        const image = sharp(buffer, {
          animated: mimeType === "image/gif",
          // Decompression-bomb guard: reject absurd pixel dimensions.
          limitInputPixels: 50_000_000,
        });
        const meta = await image.metadata();
        const pipeline = image.rotate();
        if (meta.width && meta.width > 1920) pipeline.resize({ width: 1920 });
        const out = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
        buffer = out.data;
        width = out.info.width ?? null;
        height = out.info.height ?? null;
      } catch {
        throw badRequest(
          "Uploaded file is not a valid image (corrupt or unsupported data)",
          "UNSUPPORTED_FILE_TYPE",
        );
      }
      mimeType = "image/webp";
      filename = `${path.parse(filename).name}.webp`;
    }
    // PDF is stored as-is (SVG uploads are blocked).

    const stored = await storeFile(buffer, filename, mimeType);
    let asset;
    try {
      asset = await prisma.mediaAsset.create({
      data: {
        folderId,
        filename,
        originalName: sanitizeFilename(req.file.originalname),
        provider: stored.provider,
        assetKey: stored.assetKey,
        url: stored.url,
        mimeType,
        sizeBytes: buffer.length,
        width,
        height,
        altText,
        },
      });
    } catch (err) {
      // Do not leave an orphaned stored file when the DB write fails.
      await deleteStoredFile(stored.provider, stored.assetKey).catch(() => undefined);
      throw err;
    }
    await logActivity(req.session.userId ?? null, "media.upload", "media", asset.id, {
      filename: asset.filename,
    });
    ok(res, mapMedia(asset, 0), 201);
  } catch (err) {
    next(err);
  }
});

const patchSchema = z.object({
  altText: z.string().max(500).optional(),
  folderId: uuid.nullable().optional(),
  filename: z.string().trim().min(1).max(200).optional(),
});

adminMediaRouter.patch("/:id", async (req, res, next) => {
  try {
    const body = patchSchema.parse(req.body);
    const existing = await prisma.mediaAsset.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Media asset");
    const updated = await prisma.mediaAsset.update({
      where: { id: existing.id },
      data: {
        ...(body.altText !== undefined ? { altText: body.altText } : {}),
        ...(body.folderId !== undefined ? { folderId: body.folderId } : {}),
        ...(body.filename !== undefined ? { filename: sanitizeFilename(body.filename) } : {}),
      },
    });
    ok(res, mapMedia(updated, await usageCount(updated.id)));
  } catch (err) {
    next(err);
  }
});

adminMediaRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.mediaAsset.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound("Media asset");
    const usage = await usageCount(existing.id);
    const force = req.query.force === "true";
    if (usage > 0 && !force) {
      throw conflict("MEDIA_IN_USE", "Media asset is referenced and cannot be deleted", {
        usageCount: usage,
      });
    }
    await prisma.mediaAsset.delete({ where: { id: existing.id } });
    await deleteStoredFile(existing.provider, existing.assetKey);
    await logActivity(req.session.userId ?? null, "media.delete", "media", existing.id, {
      filename: existing.filename,
      forced: force,
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});
