import { z } from "zod";
import { isLocalImagePath } from "@/lib/media-paths";
import { hasOffPlatformContact } from "@/lib/listing-checks";

/**
 * Premium product content ("A+ content") shown below the product details: before/after comparison,
 * image-and-text features, highlight cards, full-width lifestyle images and a short story.
 * Stored on Product.richContent as an ordered list of blocks. Text is plain (rendered as text, never HTML).
 */

export const RICH_BLOCK_TYPES = ["before_after", "feature", "highlights", "image", "story"] as const;
export type RichBlockType = (typeof RICH_BLOCK_TYPES)[number];
export const MAX_RICH_BLOCKS = 8;

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const imageUrl = z.string().trim().min(1, "Add an image.").max(500);

export const richBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("before_after"), title: optionalText(80), beforeUrl: imageUrl, afterUrl: imageUrl, beforeLabel: optionalText(30), afterLabel: optionalText(30), caption: optionalText(200) }),
  z.object({ type: z.literal("feature"), imageUrl, title: text(80).min(2, "Give the feature a title."), text: text(600).min(5, "Describe the feature."), imageSide: z.enum(["left", "right"]).default("left") }),
  z.object({ type: z.literal("highlights"), title: optionalText(80), items: z.array(z.object({ title: text(60).min(2, "Each highlight needs a title."), text: text(200) })).min(2, "Add at least 2 highlights.").max(4) }),
  z.object({ type: z.literal("image"), imageUrl, caption: optionalText(200) }),
  z.object({ type: z.literal("story"), title: optionalText(80), text: text(1200).min(20, "Write at least a few lines for the story.") }),
]);
export type RichBlock = z.infer<typeof richBlockSchema>;
export const richContentSchema = z.array(richBlockSchema).max(MAX_RICH_BLOCKS, `Up to ${MAX_RICH_BLOCKS} content sections.`);

export function blockImages(block: RichBlock): string[] {
  if (block.type === "before_after") return [block.beforeUrl, block.afterUrl];
  if (block.type === "feature" || block.type === "image") return [block.imageUrl];
  return [];
}
export function blockText(block: RichBlock): string {
  if (block.type === "before_after") return [block.title, block.beforeLabel, block.afterLabel, block.caption].filter(Boolean).join("\n");
  if (block.type === "feature") return `${block.title}\n${block.text}`;
  if (block.type === "highlights") return [block.title, ...block.items.flatMap((item) => [item.title, item.text])].filter(Boolean).join("\n");
  if (block.type === "image") return block.caption ?? "";
  return [block.title, block.text].filter(Boolean).join("\n");
}

/** Safe image source for admin content: https, or a site-relative upload path. */
export function safeImageUrl(raw: string): boolean {
  if (/^\/uploads\/[A-Za-z0-9/_.-]+\.(jpg|jpeg|png|webp)$/.test(raw) && !raw.includes("..")) return true;
  if (isLocalImagePath(raw)) return true;
  try { return new URL(raw).protocol === "https:"; } catch { return false; }
}

/**
 * Validates content from a product form. `imageAllowed` decides which image URLs are accepted
 * (sellers: only their own uploads). Returns the cleaned blocks or a message for the form.
 */
export function parseRichContent(raw: unknown, imageAllowed: (url: string) => boolean): { ok: true; blocks: RichBlock[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, blocks: [] };
  const parsed = richContentSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = typeof issue?.path[0] === "number" ? `Content section ${Number(issue.path[0]) + 1}: ` : "";
    return { ok: false, error: `${where}${issue?.message ?? "Content is not valid."}` };
  }
  for (const [index, block] of parsed.data.entries()) {
    if (blockImages(block).some((url) => !imageAllowed(url))) return { ok: false, error: `Content section ${index + 1}: upload the image again (only uploaded images are allowed).` };
    if (hasOffPlatformContact(blockText(block))) return { ok: false, error: `Content section ${index + 1}: phone numbers, emails, links and "contact me" text are not allowed.` };
  }
  return { ok: true, blocks: parsed.data };
}

/** Reads stored content defensively (older rows, or anything malformed, show nothing). */
export function readRichContent(raw: unknown): RichBlock[] {
  const parsed = richContentSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}
