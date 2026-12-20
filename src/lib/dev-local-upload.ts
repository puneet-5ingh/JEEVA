// Development-only fallback for seller product photos when Cloudinary is not configured.
// Never active in production: NODE_ENV must be "development" (set by `npm run dev`).
export const DEV_UPLOAD_PREFIX = "/uploads/seller-products/";

export function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

export function devLocalUploadEnabled() {
  return process.env.NODE_ENV === "development" && !cloudinaryConfigured();
}

// Local dev path shape: /uploads/seller-products/<sellerId>/<file>. No traversal, images only.
export function isDevLocalImagePath(raw: string) {
  return /^\/uploads\/seller-products\/[a-z0-9]+\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/.test(raw) && !raw.includes("..");
}
