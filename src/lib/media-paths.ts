/**
 * Paths of photos and videos kept on JEEVA's own server (used when Cloudinary is not configured).
 * Shape: /media/<area>/<owner>/<file>, e.g. /media/seller-products/<sellerId>/1735-ab12.webp.
 * Every uploaded photo is saved as a large copy (<name>.webp, up to 2000 px) and a card copy
 * (<name>-w600.webp). Safe to import in client components (no Node APIs).
 */
export const LOCAL_MEDIA_AREAS = ["seller-products", "reviews", "admin"] as const;
export type LocalMediaArea = (typeof LOCAL_MEDIA_AREAS)[number];

const LOCAL_MEDIA_RE = /^\/media\/(seller-products|reviews|admin)\/[A-Za-z0-9-]{1,64}\/[A-Za-z0-9_-]{1,80}\.(webp|jpg|png|mp4|webm|mov)$/;
const LOCAL_IMAGE_RE = /\.(webp|jpg|png)$/;

/** A photo or video stored on our own server. */
export function isLocalMediaPath(raw: unknown): boolean {
  return typeof raw === "string" && raw.length <= 300 && !raw.includes("..") && LOCAL_MEDIA_RE.test(raw);
}

/** A photo (not a video) stored on our own server. */
export function isLocalImagePath(raw: unknown): boolean {
  return typeof raw === "string" && isLocalMediaPath(raw) && LOCAL_IMAGE_RE.test(raw);
}

/** A local photo inside one owner's folder, e.g. one seller's product photos. */
export function isLocalImageIn(raw: unknown, area: LocalMediaArea, owner: string): boolean {
  return typeof raw === "string" && isLocalImagePath(raw) && raw.startsWith(`/media/${area}/${owner.replace(/[^A-Za-z0-9-]/g, "")}/`);
}

/** Video by its extension (for media lists that hold both). */
export function isVideoPath(raw: string): boolean {
  return /\.(mp4|webm|mov)(\?|$)/i.test(raw);
}

/**
 * A smaller copy of a product photo for cards, thumbnails and lists, so pages do not download
 * full-size photos. Our own uploads have a 600 px copy saved next to them; Cloudinary photos are
 * resized and sent in the best format on the fly. Anything else is returned unchanged.
 */
export function sizedImage(url: string | null | undefined, width = 600): string | null {
  if (!url) return null;
  if (isLocalImagePath(url)) {
    if (width > 600 || url.endsWith("-w600.webp") || !url.endsWith(".webp")) return url;
    return url.replace(/\.webp$/, "-w600.webp");
  }
  const cloudinary = url.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/);
  if (cloudinary) {
    const rest = cloudinary[2]!;
    // Already transformed (first segment like "w_400,c_fill"): leave it as it is.
    if (/^[a-z]{1,3}_[^/]*\//.test(rest)) return url;
    return `${cloudinary[1]}f_auto,q_auto,c_limit,w_${Math.round(width)}/${rest}`;
  }
  return url;
}
