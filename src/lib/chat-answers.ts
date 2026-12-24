import { db } from "@/lib/db";

// Owner-written chat answers ("when a customer asks this, reply with that"), plus the questions the chat
// could not answer, so the owner can teach it. Stored in SiteSetting: no schema change needed.
export const CHAT_ANSWERS_KEY = "chat.answers";
export const CHAT_UNANSWERED_KEY = "chat.unanswered";

export type ChatAnswer = {
  id: string;
  /** Ways a customer might ask, one per line in the editor (English, Hinglish or Hindi). */
  questions: string[];
  answer: string;
  answerHi: string | null;
  link: { label: string; href: string } | null;
  enabled: boolean;
  hits: number;
  updatedAt: string;
};
export type UnansweredQuestion = { text: string; count: number; lastAt: string };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseAnswers(value: unknown): ChatAnswer[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): ChatAnswer[] => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    const questions = Array.isArray(r.questions) ? r.questions.map((q) => clean(q, 200)).filter(Boolean).slice(0, 30) : [];
    const answer = clean(r.answer, 1500);
    if (!questions.length || !answer || typeof r.id !== "string") return [];
    const link = r.link && typeof r.link === "object" ? (r.link as Record<string, unknown>) : null;
    const href = clean(link?.href, 300);
    return [{
      id: r.id,
      questions,
      answer,
      answerHi: clean(r.answerHi, 1500) || null,
      link: href && (href.startsWith("/") || href.startsWith("https://")) ? { label: clean(link?.label, 60) || "Open", href } : null,
      enabled: r.enabled !== false,
      hits: typeof r.hits === "number" ? r.hits : 0,
      updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date(0).toISOString(),
    }];
  });
}

export function parseUnanswered(value: unknown): UnansweredQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): UnansweredQuestion[] => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    const text = clean(r.text, 200);
    return text ? [{ text, count: typeof r.count === "number" ? r.count : 1, lastAt: typeof r.lastAt === "string" ? r.lastAt : new Date().toISOString() }] : [];
  });
}

export async function readAnswers() {
  const row = await db.siteSetting.findUnique({ where: { key: CHAT_ANSWERS_KEY } });
  return parseAnswers(row?.value);
}
export async function writeAnswers(list: ChatAnswer[]) {
  await db.siteSetting.upsert({ where: { key: CHAT_ANSWERS_KEY }, create: { key: CHAT_ANSWERS_KEY, value: list }, update: { value: list } });
  cache = null;
}
export async function readUnanswered() {
  const row = await db.siteSetting.findUnique({ where: { key: CHAT_UNANSWERED_KEY } });
  return parseUnanswered(row?.value);
}
export async function writeUnanswered(list: UnansweredQuestion[]) {
  await db.siteSetting.upsert({ where: { key: CHAT_UNANSWERED_KEY }, create: { key: CHAT_UNANSWERED_KEY, value: list }, update: { value: list } });
}

// ---------- matching ----------
const FILLER = new Set(["a", "an", "the", "is", "are", "do", "does", "can", "i", "you", "me", "my", "your", "to", "of", "for", "in", "on", "it", "this", "that", "please", "pls", "kya", "hai", "hain", "ka", "ki", "ke", "ko", "se", "mein", "me", "mai", "aap", "mujhe", "kaise", "kab", "koi", "ho", "h"]);
export function normalize(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
const words = (text: string) => normalize(text).split(" ").filter((w) => w.length > 1 && !FILLER.has(w));
function near(a: string, b: string) {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let diff = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length; i++, j++) {
    if (a[i] !== b[j]) { if (++diff > 1) return false; if (a.length > b.length) j--; else if (b.length > a.length) i--; }
  }
  return true;
}

/** How well a customer's message fits one saved phrasing: 1 = every important word is there. */
export function phraseScore(message: string, phrase: string) {
  const msg = normalize(message);
  const p = normalize(phrase);
  if (!p) return 0;
  if (msg === p || msg.includes(p)) return 1;
  const want = words(phrase);
  if (!want.length) return 0;
  const have = words(message);
  const found = want.filter((w) => have.some((h) => near(h, w))).length;
  return found / want.length;
}

/** Best saved answer for a message, if it is a clear match. */
export function bestAnswer(message: string, list: ChatAnswer[]) {
  let best: { answer: ChatAnswer; score: number } | null = null;
  for (const answer of list) {
    if (!answer.enabled) continue;
    const score = Math.max(...answer.questions.map((q) => phraseScore(message, q)));
    if (!best || score > best.score) best = { answer, score };
  }
  return best && best.score >= 0.75 ? best : null;
}

let cache: { at: number; list: ChatAnswer[] } | null = null;
export async function cachedAnswers() {
  if (cache && Date.now() - cache.at < 30_000) return cache.list;
  const list = await readAnswers();
  cache = { at: Date.now(), list };
  return list;
}
