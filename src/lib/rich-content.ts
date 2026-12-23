import { z } from "zod";
import { isLocalImagePath, isLocalMediaPath, isVideoPath } from "@/lib/media-paths";
import { hasOffPlatformContact } from "@/lib/listing-checks";

/**
 * Premium product page content, chosen per product in the product form. Stored on Product.richContent
 * as an ordered list of blocks. Text is plain (rendered as text, never HTML).
 *
 * Two places on the page:
 * - Buy box (next to the photos): badges above the title, an icon row, a tick checklist, an offer strip,
 *   pack-style size cards and collapsible sections (details, care, shipping…).
 * - Below the product: before/after, features with photo, highlight cards, lifestyle photo, story,
 *   video reel, comparison table, numbered steps, FAQ and a closing banner. Each of these may have a
 *   short menu label; with two or more, a sticky section menu appears.
 */

export const BUYBOX_BLOCK_TYPES = ["badges", "icons", "checklist", "offer", "pack_cards", "accordion"] as const;
export const CONTENT_BLOCK_TYPES = ["before_after", "feature", "highlights", "image", "story", "videos", "comparison", "steps", "faq", "cta"] as const;
export const RICH_BLOCK_TYPES = [...BUYBOX_BLOCK_TYPES, ...CONTENT_BLOCK_TYPES] as const;
export type RichBlockType = (typeof RICH_BLOCK_TYPES)[number];
export const MAX_RICH_BLOCKS = 20;

/** Icons available for the icon row (drawn by components/shop/FeatureIcon). */
export const FEATURE_ICONS = ["leaf", "heart", "sparkle", "drop", "wash", "gift", "shield", "truck", "return", "sun", "snow", "feather", "recycle", "star", "check", "clock", "hand", "award", "ruler", "lock"] as const;
export type FeatureIconKey = (typeof FEATURE_ICONS)[number];

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const imageUrl = z.string().trim().min(1, "Add an image.").max(500);
const nav = optionalText(24);

export const richBlockSchema = z.discriminatedUnion("type", [
  // ---- Buy box
  z.object({ type: z.literal("badges"), items: z.array(text(40).min(1, "A badge cannot be empty.")).min(1, "Add at least one badge.").max(3, "Up to 3 badges.") }),
  z.object({ type: z.literal("icons"), items: z.array(z.object({ icon: z.enum(FEATURE_ICONS), label: text(32).min(2, "Each icon needs a short label.") })).min(2, "Add at least 2 icons.").max(6, "Up to 6 icons.") }),
  z.object({ type: z.literal("checklist"), title: optionalText(60), items: z.array(text(100).min(2, "A checklist line cannot be empty.")).min(1, "Add at least one line.").max(8, "Up to 8 lines.") }),
  z.object({ type: z.literal("offer"), text: text(140).min(4, "Write the offer.") }),
  z.object({ type: z.literal("pack_cards"), title: optionalText(40) }),
  z.object({ type: z.literal("accordion"), items: z.array(z.object({ title: text(60).min(2, "Each section needs a title."), text: text(2000).min(2, "Each section needs some text.") })).min(1, "Add at least one section.").max(6, "Up to 6 sections.") }),
  // ---- Below the product
  z.object({ type: z.literal("before_after"), nav, title: optionalText(80), beforeUrl: imageUrl, afterUrl: imageUrl, beforeLabel: optionalText(30), afterLabel: optionalText(30), caption: optionalText(200) }),
  z.object({ type: z.literal("feature"), nav, eyebrow: optionalText(40), imageUrl, title: text(80).min(2, "Give the feature a title."), text: text(600).min(5, "Describe the feature."), bullets: z.array(text(100)).max(5).default([]).transform((list) => list.filter(Boolean)), imageSide: z.enum(["left", "right"]).default("left") }),
  z.object({ type: z.literal("highlights"), nav, title: optionalText(80), items: z.array(z.object({ title: text(60).min(2, "Each highlight needs a title."), text: text(200) })).min(2, "Add at least 2 highlights.").max(4) }),
  z.object({ type: z.literal("image"), nav, imageUrl, caption: optionalText(200) }),
  z.object({ type: z.literal("story"), nav, title: optionalText(80), text: text(1200).min(20, "Write at least a few lines for the story.") }),
  z.object({ type: z.literal("videos"), nav, title: optionalText(60), urls: z.array(z.string().trim().min(1).max(500)).min(1, "Add at least one video.").max(6, "Up to 6 videos.") }),
  z.object({ type: z.literal("comparison"), nav, title: optionalText(80), ourLabel: text(30).min(1, "Name your column."), otherLabel: text(30).min(1, "Name the other column."), rows: z.array(z.object({ label: text(40).min(1, "Each row needs a label."), ours: text(80).min(1, "Fill in your side."), theirs: text(80).min(1, "Fill in the other side.") })).min(2, "Add at least 2 rows.").max(8, "Up to 8 rows.") }),
  z.object({ type: z.literal("steps"), nav, eyebrow: optionalText(40), title: optionalText(80), intro: optionalText(200), items: z.array(z.object({ title: text(60).min(2, "Each step needs a title."), text: text(200) })).min(2, "Add at least 2 steps.").max(6, "Up to 6 steps.") }),
  z.object({ type: z.literal("faq"), nav, title: optionalText(60), items: z.array(z.object({ q: text(140).min(3, "Write the question."), a: text(800).min(2, "Write the answer.") })).min(1, "Add at least one question.").max(10, "Up to 10 questions.") }),
  z.object({ type: z.literal("cta"), nav, eyebrow: optionalText(40), title: text(90).min(3, "Write a heading."), text: optionalText(200), buttonLabel: text(30).min(2).default("Shop now") }),
]);
export type RichBlock = z.infer<typeof richBlockSchema>;
export type BuyBoxBlock = Extract<RichBlock, { type: (typeof BUYBOX_BLOCK_TYPES)[number] }>;
export type ContentBlock = Extract<RichBlock, { type: (typeof CONTENT_BLOCK_TYPES)[number] }>;
export const richContentSchema = z.array(richBlockSchema).max(MAX_RICH_BLOCKS, `Up to ${MAX_RICH_BLOCKS} content sections.`);

const BUYBOX = new Set<string>(BUYBOX_BLOCK_TYPES);
export function isBuyBoxBlock(block: RichBlock): block is BuyBoxBlock {
  return BUYBOX.has(block.type);
}

export function blockImages(block: RichBlock): string[] {
  if (block.type === "before_after") return [block.beforeUrl, block.afterUrl];
  if (block.type === "feature" || block.type === "image") return [block.imageUrl];
  return [];
}
export function blockVideos(block: RichBlock): string[] {
  return block.type === "videos" ? block.urls : [];
}
export function blockText(block: RichBlock): string {
  const parts: Array<string | null | undefined> = [];
  switch (block.type) {
    case "badges": parts.push(...block.items); break;
    case "icons": parts.push(...block.items.map((item) => item.label)); break;
    case "checklist": parts.push(block.title, ...block.items); break;
    case "offer": parts.push(block.text); break;
    case "pack_cards": parts.push(block.title); break;
    case "accordion": parts.push(...block.items.flatMap((item) => [item.title, item.text])); break;
    case "before_after": parts.push(block.title, block.beforeLabel, block.afterLabel, block.caption); break;
    case "feature": parts.push(block.eyebrow, block.title, block.text, ...block.bullets); break;
    case "highlights": parts.push(block.title, ...block.items.flatMap((item) => [item.title, item.text])); break;
    case "image": parts.push(block.caption); break;
    case "story": parts.push(block.title, block.text); break;
    case "videos": parts.push(block.title); break;
    case "comparison": parts.push(block.title, block.ourLabel, block.otherLabel, ...block.rows.flatMap((row) => [row.label, row.ours, row.theirs])); break;
    case "steps": parts.push(block.eyebrow, block.title, block.intro, ...block.items.flatMap((item) => [item.title, item.text])); break;
    case "faq": parts.push(block.title, ...block.items.flatMap((item) => [item.q, item.a])); break;
    case "cta": parts.push(block.eyebrow, block.title, block.text, block.buttonLabel); break;
  }
  if ("nav" in block) parts.push(block.nav);
  return parts.filter(Boolean).join("\n");
}

// Admin-supplied image URLs: uploaded files or any https:// image.
export function safeImageUrl(raw: string): boolean {
  if (/^\/uploads\/[A-Za-z0-9/_.-]+\.(jpg|jpeg|png|webp)$/.test(raw) && !raw.includes("..")) return true;
  if (isLocalImagePath(raw)) return true;
  try { return new URL(raw).protocol === "https:"; } catch { return false; }
}

// Admin-supplied video URLs: videos uploaded to our server or any https:// video file.
export function safeVideoUrl(raw: string): boolean {
  if (isLocalMediaPath(raw) && isVideoPath(raw)) return true;
  try { return new URL(raw).protocol === "https:"; } catch { return false; }
}

/**
 * Validates content from a product form. `imageAllowed` decides which image URLs are accepted
 * (sellers: only their own uploads). Videos are accepted only where `videoAllowed` is given (admin).
 */
export function parseRichContent(raw: unknown, imageAllowed: (url: string) => boolean, videoAllowed?: (url: string) => boolean): { ok: true; blocks: RichBlock[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, blocks: [] };
  const parsed = richContentSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = typeof issue?.path[0] === "number" ? `Content section ${Number(issue.path[0]) + 1}: ` : "";
    return { ok: false, error: `${where}${issue?.message ?? "Content is not valid."}` };
  }
  for (const [index, block] of parsed.data.entries()) {
    if (blockImages(block).some((url) => !imageAllowed(url))) return { ok: false, error: `Content section ${index + 1}: upload the image again (only uploaded images are allowed).` };
    const videos = blockVideos(block);
    if (videos.length && !videoAllowed) return { ok: false, error: `Content section ${index + 1}: video sections can be added by JEEVA only.` };
    if (videoAllowed && videos.some((url) => !videoAllowed(url))) return { ok: false, error: `Content section ${index + 1}: upload the video again.` };
    if (hasOffPlatformContact(blockText(block))) return { ok: false, error: `Content section ${index + 1}: phone numbers, emails, links and "contact me" text are not allowed.` };
  }
  const singles = ["badges", "icons", "checklist", "offer", "pack_cards"] as const;
  for (const type of singles) {
    if (parsed.data.filter((block) => block.type === type).length > 1) return { ok: false, error: `Only one "${type.replace("_", " ")}" section is allowed.` };
  }
  return { ok: true, blocks: parsed.data };
}

/** Reads stored content defensively: a block that no longer validates is skipped, the rest still show. */
export function readRichContent(raw: unknown): RichBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_RICH_BLOCKS).flatMap((block) => {
    const parsed = richBlockSchema.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Splits stored content into the buy-box parts and the sections below the product. */
export function splitRichContent(blocks: RichBlock[]) {
  const buybox = blocks.filter(isBuyBoxBlock);
  const find = <T extends BuyBoxBlock["type"]>(type: T) => buybox.find((block) => block.type === type) as Extract<BuyBoxBlock, { type: T }> | undefined;
  return {
    badges: find("badges"),
    icons: find("icons"),
    checklist: find("checklist"),
    offer: find("offer"),
    packCards: find("pack_cards"),
    accordions: buybox.filter((block): block is Extract<BuyBoxBlock, { type: "accordion" }> => block.type === "accordion").flatMap((block) => block.items),
    content: blocks.filter((block): block is ContentBlock => !isBuyBoxBlock(block)),
  };
}
