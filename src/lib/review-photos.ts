import { isLocalImageIn } from "@/lib/media-paths";

/** Review photos live in a per-customer folder; a review may only use photos its author uploaded. */
export const MAX_REVIEW_PHOTOS = 4;

export function isOwnReviewPhoto(raw: string, userId: string): boolean {
  if (typeof raw !== "string" || raw.length > 500 || raw.includes("..")) return false;
  const safeId = userId.replace(/[^a-z0-9]/gi, "");
  if (new RegExp(`^/uploads/reviews/${safeId}/[A-Za-z0-9_.-]+\\.(jpg|png|webp)$`).test(raw)) return process.env.NODE_ENV === "development";
  if (isLocalImageIn(raw, "reviews", safeId)) return true;
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloud) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && url.pathname.startsWith(`/${cloud}/image/upload/`) && url.pathname.includes(`/jeeva/reviews/${safeId}/`);
  } catch {
    return false;
  }
}
