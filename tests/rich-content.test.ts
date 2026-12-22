import { describe, expect, it } from "vitest";
import { parseRichContent, readRichContent, safeImageUrl } from "@/lib/rich-content";
import { isOwnReviewPhoto } from "@/lib/review-photos";

const allowAll = () => true;

describe("premium product content", () => {
  it("accepts every block type and drops nothing valid", () => {
    const blocks = [
      { type: "before_after", beforeUrl: "https://x/a.jpg", afterUrl: "https://x/b.jpg", beforeLabel: "Before", afterLabel: "After" },
      { type: "feature", imageUrl: "https://x/c.jpg", title: "Hand-finished collar", text: "Stitched by hand in Jaipur.", imageSide: "right" },
      { type: "highlights", items: [{ title: "Breathable", text: "Pure linen" }, { title: "Pre-washed", text: "No shrinking" }] },
      { type: "image", imageUrl: "https://x/d.jpg" },
      { type: "story", text: "Woven on handlooms by a family of weavers for three generations." },
    ];
    const result = parseRichContent(blocks, allowAll);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.blocks).toHaveLength(5);
  });
  it("blocks contact details and off-platform links", () => {
    const result = parseRichContent([{ type: "story", text: "Call me on 9876543210 for a better price on this shirt." }], allowAll);
    expect(result.ok).toBe(false);
  });
  it("rejects images the seller did not upload", () => {
    const result = parseRichContent([{ type: "image", imageUrl: "https://evil.example/x.jpg" }], () => false);
    expect(result.ok).toBe(false);
  });
  it("limits sections and needs 2 highlights", () => {
    expect(parseRichContent(Array.from({ length: 9 }, () => ({ type: "image", imageUrl: "https://x/a.jpg" })), allowAll).ok).toBe(false);
    expect(parseRichContent([{ type: "highlights", items: [{ title: "One", text: "" }] }], allowAll).ok).toBe(false);
  });
  it("reads stored content defensively", () => {
    expect(readRichContent(null)).toEqual([]);
    expect(readRichContent([{ type: "unknown" }])).toEqual([]);
  });
  it("only allows https or local upload images for admin content", () => {
    expect(safeImageUrl("https://res.cloudinary.com/x/image/upload/a.jpg")).toBe(true);
    expect(safeImageUrl("/uploads/products/a.jpg")).toBe(true);
    expect(safeImageUrl("javascript:alert(1)")).toBe(false);
    expect(safeImageUrl("/uploads/../secret.jpg")).toBe(false);
  });
});

describe("review photos", () => {
  it("accepts only the author's own uploads", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo";
    expect(isOwnReviewPhoto("https://res.cloudinary.com/demo/image/upload/v1/jeeva/reviews/abc123/p.jpg", "abc123")).toBe(true);
    expect(isOwnReviewPhoto("https://res.cloudinary.com/demo/image/upload/v1/jeeva/reviews/other/p.jpg", "abc123")).toBe(false);
    expect(isOwnReviewPhoto("https://evil.example/p.jpg", "abc123")).toBe(false);
  });
});
