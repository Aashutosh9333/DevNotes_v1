import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env";
import { logger } from "./logger";

// Storage provider abstraction: Cloudinary when fully configured via env,
// otherwise local disk under backend/uploads/ (served at /uploads).

export interface StoredFile {
  provider: "cloudinary" | "local";
  assetKey: string;
  url: string;
}

export const uploadsDir = path.resolve(__dirname, "../../uploads");

const cloudinaryConfigured = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
);

if (cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export function sanitizeFilename(name: string): string {
  const base = path
    .basename(name)
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (base || "file").slice(0, 120);
}

export async function storeFile(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<StoredFile> {
  if (cloudinaryConfigured) {
    const result = await new Promise<{ public_id: string; secure_url: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "devnotes",
            resource_type: mimeType.startsWith("image/") ? "image" : "raw",
            public_id: `${randomUUID()}-${path.parse(filename).name}`,
          },
          (error, res) => {
            if (error || !res) reject(error ?? new Error("Cloudinary upload failed"));
            else resolve(res as { public_id: string; secure_url: string });
          },
        );
        stream.end(buffer);
      },
    );
    return { provider: "cloudinary", assetKey: result.public_id, url: result.secure_url };
  }

  await fs.mkdir(uploadsDir, { recursive: true });
  const assetKey = `${randomUUID()}-${sanitizeFilename(filename)}`;
  await fs.writeFile(path.join(uploadsDir, assetKey), buffer);
  return {
    provider: "local",
    assetKey,
    url: `${env.API_PUBLIC_URL.replace(/\/$/, "")}/uploads/${assetKey}`,
  };
}

/** Best-effort delete; a missing file/asset must not block row deletion. */
export async function deleteStoredFile(provider: string, assetKey: string): Promise<void> {
  try {
    if (provider === "cloudinary") {
      await cloudinary.uploader
        .destroy(assetKey, { resource_type: "image" })
        .catch(() => cloudinary.uploader.destroy(assetKey, { resource_type: "raw" }));
    } else {
      await fs.unlink(path.join(uploadsDir, path.basename(assetKey)));
    }
  } catch (err) {
    logger.warn({ err, provider, assetKey }, "Best-effort media file delete failed");
  }
}
