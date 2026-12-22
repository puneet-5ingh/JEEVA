/**
 * Automatic checks for seller product listings.
 *
 * - "block" problems stop the submission (prohibited items, contact details that move buyers off JEEVA).
 * - "warn" problems let the listing through but are shown to the owner on the approval screen.
 *
 * The same function runs at submit time and on the approval screen, so no stored result can go stale.
 */

export type ListingIssue = { level: "block" | "warn"; code: string; message: string };

export type ListingInput = {
  title: string;
  description: string;
  imageCount: number;
  specCount: number;
  price: number;
  variants: { size?: string | null; colorName?: string | null; stock: number }[];
  weightGrams: number;
};

// Whole-word matches only, so colours such as "wine" or words such as "drum" never trip a rule.
const PROHIBITED: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(replica|first[\s-]?copy|1st[\s-]?copy|master[\s-]?copy|mirror[\s-]?copy|7a[\s-]?quality|counterfeit|fake\s+brand|duplicate\s+brand)\b/i, label: "counterfeit or copy goods" },
  { pattern: /\b(pistol|revolver|firearm|ammunition|cartridges?|bullets?|air[\s-]?gun|stun[\s-]?gun|taser|pepper[\s-]?spray)\b/i, label: "weapons" },
  { pattern: /\b(ganja|charas|marijuana|cannabis|cocaine|heroin|mdma|lsd|opium|narcotics?)\b/i, label: "drugs" },
  { pattern: /\b(cigarettes?|e[\s-]?cigarettes?|vapes?|vaping|hookah|gutkha|tobacco)\b/i, label: "tobacco or vaping products" },
  { pattern: /\b(whisky|whiskey|vodka|liquor|alcohol|daru)\b/i, label: "alcohol" },
  { pattern: /\b(prescription\s+medicine|steroids?|abortion\s+pills?)\b/i, label: "medicines" },
];

const PHONE = /(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/;
// Lower-case domains only, so "cotton.Store in shade" style typos are not mistaken for links.
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|in|net|org)\b/;
const WHATSAPP = /\b(whats\s?app|wa\.me|call\s+me|dm\s+me|contact\s+me)\b/i;

export function checkListing(input: ListingInput): ListingIssue[] {
  const issues: ListingIssue[] = [];
  const text = `${input.title}\n${input.description}`;

  for (const rule of PROHIBITED) {
    const match = text.match(rule.pattern);
    if (match) issues.push({ level: "block", code: "PROHIBITED", message: `This looks like ${rule.label} ("${match[0]}"), which cannot be sold on JEEVA.` });
  }
  if (PHONE.test(text) || EMAIL.test(text) || LINK.test(text) || WHATSAPP.test(text)) {
    issues.push({ level: "block", code: "CONTACT_DETAILS", message: "Remove phone numbers, emails, links and WhatsApp details from the title and description. Buyers must order through JEEVA." });
  }

  if (input.imageCount < 3) issues.push({ level: "warn", code: "FEW_IMAGES", message: `Only ${input.imageCount} photo${input.imageCount === 1 ? "" : "s"}. Listings with 3 or more photos sell better.` });
  if (input.description.trim().length < 80) issues.push({ level: "warn", code: "SHORT_DESCRIPTION", message: "Description is very short. Add fabric, fit, care and size details." });
  if (input.specCount === 0) issues.push({ level: "warn", code: "NO_SPECS", message: "No specifications added (fabric, fit, pattern, care)." });
  const letters = input.title.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 8 && letters === letters.toUpperCase()) issues.push({ level: "warn", code: "TITLE_CAPS", message: "Title is in all capital letters." });
  if (input.price < 50) issues.push({ level: "warn", code: "LOW_PRICE", message: "Price is below ₹50. Check that it is correct." });
  if (input.variants.length > 0 && input.variants.every((variant) => variant.stock === 0)) issues.push({ level: "warn", code: "NO_STOCK", message: "Every variant has zero stock." });
  if (input.variants.length > 1 && input.variants.some((variant) => !variant.size && !variant.colorName)) issues.push({ level: "warn", code: "VARIANT_UNNAMED", message: "Some variants have neither a size nor a colour." });
  if (input.weightGrams < 50 || input.weightGrams > 20000) issues.push({ level: "warn", code: "WEIGHT", message: `Shipping weight ${input.weightGrams} g looks unusual. Courier charges use this weight.` });

  return issues;
}

export const blockingIssues = (issues: ListingIssue[]) => issues.filter((issue) => issue.level === "block");

/** True when free text tries to move buyers off JEEVA (phone, email, links, "WhatsApp me"). */
export function hasOffPlatformContact(text: string): boolean {
  return PHONE.test(text) || EMAIL.test(text) || LINK.test(text) || WHATSAPP.test(text);
}

/**
 * Reads width and height from a JPEG, PNG or WebP header without decoding the image.
 * Returns null when the format is not recognised.
 */
export function imageDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length >= 24 && buffer.readUInt32BE(0) === 0x89504e47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      const marker = buffer[offset + 1] ?? 0;
      if (marker === 0xd8 || marker === 0x01 || marker === 0xff || (marker >= 0xd0 && marker <= 0xd7)) { offset += marker === 0xff ? 1 : 2; continue; }
      const length = buffer.readUInt16BE(offset + 2);
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the frame size.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
    return null;
  }
  if (buffer.length >= 30 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buffer.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = buffer.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

export const MIN_IMAGE_SIDE = 500;
