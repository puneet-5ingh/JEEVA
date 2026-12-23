import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { cloudinaryConfigured } from "@/lib/dev-local-upload";
import { isLocalMediaPath, type LocalMediaArea } from "@/lib/media-paths";

/**
 * Photo and video storage on JEEVA's own server, used whenever Cloudinary is not configured
 * (adding the Cloudinary keys later switches new uploads to Cloudinary; old photos keep working).
 * Production keeps files in MEDIA_STORAGE_DIR, a persistent Docker volume that survives deploys.
 */
export function localMediaEnabled(): boolean {
  return !cloudinaryConfigured();
}

export function mediaRoot(): string {
  const configured = process.env.MEDIA_STORAGE_DIR?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? "/var/lib/jeeva/media" : path.join(process.cwd(), "private-uploads", "media");
}

const LARGE_SIDE = 2000;
const CARD_WIDTH = 600;

export class InvalidImageError extends Error {}

function folderFor(area: LocalMediaArea, owner: string): { dir: string; urlBase: string } {
  const safeOwner = owner.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64) || "shared";
  return { dir: path.join(mediaRoot(), area, safeOwner), urlBase: `/media/${area}/${safeOwner}` };
}

const newName = () => `${Date.now()}-${randomBytes(6).toString("hex")}`;

/**
 * Saves an uploaded photo: turned upright (phone EXIF), location and camera data removed, shrunk to
 * at most 2000 px, and saved as WebP together with a 600 px card copy. A 3–5 MB phone photo usually
 * ends up around 150–400 KB. Throws InvalidImageError for files that are not readable images.
 */
export async function saveLocalImage(input: Buffer, area: LocalMediaArea, owner: string): Promise<{ url: string; width: number; height: number; bytes: number }> {
  const sharp = (await import("sharp")).default;
  let image;
  try {
    image = sharp(input, { failOn: "error", limitInputPixels: 60_000_000 }).rotate();
    await image.metadata();
  } catch {
    throw new InvalidImageError("This file is not a readable image.");
  }
  const large = await image
    .clone()
    .resize({ width: LARGE_SIDE, height: LARGE_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, effort: 4 })
    .toBuffer({ resolveWithObject: true })
    .catch(() => { throw new InvalidImageError("This file is not a readable image."); });
  const card = await image.clone().resize({ width: CARD_WIDTH, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toBuffer();

  const { dir, urlBase } = folderFor(area, owner);
  await mkdir(dir, { recursive: true });
  const name = newName();
  await writeFile(path.join(dir, `${name}.webp`), large.data);
  await writeFile(path.join(dir, `${name}-w600.webp`), card);
  return { url: `${urlBase}/${name}.webp`, width: large.info.width, height: large.info.height, bytes: large.data.length };
}

/** Saves a file as it is (owner videos). */
export async function saveLocalFile(input: Buffer, area: LocalMediaArea, owner: string, extension: "mp4" | "webm" | "mov"): Promise<{ url: string }> {
  const { dir, urlBase } = folderFor(area, owner);
  await mkdir(dir, { recursive: true });
  const name = `${newName()}.${extension}`;
  await writeFile(path.join(dir, name), input);
  return { url: `${urlBase}/${name}` };
}

/** The file on disk for a /media/... path, or null if the path is not one of ours. */
export function localMediaFile(urlPath: string): string | null {
  if (!isLocalMediaPath(urlPath)) return null;
  const root = path.resolve(mediaRoot());
  const file = path.resolve(root, urlPath.slice("/media/".length));
  return file.startsWith(root + path.sep) ? file : null;
}
