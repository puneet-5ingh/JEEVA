// Understands shopping requests typed in English, Hinglish or Hindi: price limits, men/women,
// cheapest first, on sale, newest. What is left are the words to search for.

export type ShopIntent = {
  words: string[];
  minPrice: number | null;
  maxPrice: number | null;
  gender: "MEN" | "WOMEN" | null;
  sort: "relevance" | "priceAsc" | "newest";
  onSale: boolean;
};

const STOP = new Set([
  "a", "an", "the", "for", "me", "i", "want", "need", "show", "find", "get", "buy", "some", "any", "in", "of", "with", "and", "or", "my", "please", "pls", "rs", "inr",
  "chahiye", "chaiye", "dikhao", "dikha", "do", "hai", "hain", "koi", "kuch", "ek", "mujhe", "kya", "ka", "ki", "ke", "wala", "wali", "wale", "liye", "leye", "mein", "mai", "me", "aur",
  "arrival", "arrivals", "items", "item", "products", "product", "pieces", "piece", "stuff", "things", "cheez", "cheezein", "saman", "collection", "store",
  "under", "below", "less", "than", "within", "upto", "up", "to", "tak", "se", "kam", "andar", "above", "over", "more", "zyada", "jyada", "upar", "between", "price", "budget", "range",
]);
const MEN = /\b(men|mens|men's|man|male|gents|boys?|ladke|ladka|purush|mard)\b/i;
const WOMEN = /\b(women|womens|women's|woman|female|ladies|lady|girls?|ladki|ladkiyon|mahila|aurat)\b/i;
const CHEAP = /\b(cheap|cheapest|sasta|saste|sasti|lowest|budget|affordable|kam daam)\b/i;
const NEW = /\b(new|newest|latest|naya|naye|nayi|fresh|just in|new arrivals?)\b/i;
const SALE = /\b(sale|offer|offers|discount|deal|deals|off|chhoot|chut)\b/i;

function amount(raw: string): number | null {
  const m = raw.replace(/[,₹\s]/g, "").match(/^(\d+(?:\.\d+)?)(k)?$/i);
  if (!m?.[1]) return null;
  const value = Number(m[1]) * (m[2] ? 1000 : 1);
  return Number.isFinite(value) && value > 0 && value < 10_000_000 ? Math.round(value) : null;
}

export function parseShopIntent(input: string): ShopIntent {
  // Hindi (Devanagari) phrases become their Hinglish forms, so one set of rules handles all three.
  const hindi = input
    .replace(/से कम|के अंदर|से नीचे/g, " se kam ").replace(/तक/g, " tak ").replace(/से ज़्यादा|से ज्यादा|से ऊपर/g, " se upar ")
    .replace(/सस्ते|सस्ता|सस्ती/g, " sasta ").replace(/नए|नया|नई/g, " new ").replace(/पुरुष|मर्द/g, " men ").replace(/महिला|औरत/g, " women ")
    .replace(/ऑफ़र|ऑफर|सेल|छूट/g, " sale ").replace(/पीस|दिखाओ|चाहिए/g, " ");
  let text = ` ${hindi.toLowerCase().replace(/rs\.?/g, " ").replace(/rupees?|rupaye|rupay/g, " ")} `;
  let minPrice: number | null = null;
  let maxPrice: number | null = null;
  const num = "(₹?\\s?\\d[\\d,]*(?:\\.\\d+)?k?)";

  const range = text.match(new RegExp(`${num}\\s*(?:-|to|se)\\s*${num}(?!\\s*(?:se|tak))`, "i"));
  if (range?.[1] && range[2]) {
    const a = amount(range[1]); const b = amount(range[2]);
    if (a && b) { minPrice = Math.min(a, b); maxPrice = Math.max(a, b); text = text.replace(range[0], " "); }
  }
  if (maxPrice === null) {
    const under = text.match(new RegExp(`(?:under|below|less than|within|upto|up to|max|<)\\s*${num}|${num}\\s*(?:se kam|ke andar|tak|se neeche|or less|max)`, "i"));
    const v = under ? amount(under[1] ?? under[2] ?? "") : null;
    if (under && v) { maxPrice = v; text = text.replace(under[0], " "); }
  }
  if (minPrice === null) {
    const over = text.match(new RegExp(`(?:above|over|more than|min|>)\\s*${num}|${num}\\s*(?:se upar|se zyada|se jyada|or more|plus|\\+)`, "i"));
    const v = over ? amount(over[1] ?? over[2] ?? "") : null;
    if (over && v) { minPrice = v; text = text.replace(over[0], " "); }
  }

  const gender = MEN.test(text) && !WOMEN.test(text) ? "MEN" : WOMEN.test(text) && !MEN.test(text) ? "WOMEN" : null;
  const sort = CHEAP.test(text) ? "priceAsc" : NEW.test(text) ? "newest" : "relevance";
  const onSale = SALE.test(text);
  const cleaned = text.replace(MEN, " ").replace(WOMEN, " ").replace(CHEAP, " ").replace(NEW, " ").replace(SALE, " ");
  const words = [...new Set(cleaned.replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w)))].slice(0, 5);
  return { words, minPrice, maxPrice, gender, sort, onSale };
}

export function hasShopFilters(intent: ShopIntent) {
  return intent.minPrice !== null || intent.maxPrice !== null || intent.gender !== null || intent.onSale || intent.sort !== "relevance";
}
