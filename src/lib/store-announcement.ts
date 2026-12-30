export const DEFAULT_ANNOUNCEMENT_MESSAGES = [
  "Free shipping across India on orders above ₹2,999",
  "Discover the latest arrivals at JEEVA",
  "Thoughtfully curated. Made to be yours.",
];

export type AnnouncementSettings = {
  enabled: boolean;
  messages: string[];
  speed: number;
  mode: "ticker" | "static" | "rotate";
  symbol: string;
  messageGap: number;
  symbolGap: number;
  fontSize: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing: number;
  backgroundColor: string;
  textColor: string;
  symbolColor: string;
  showDesktop: boolean;
  showMobile: boolean;
};

export const DEFAULT_ANNOUNCEMENT_SETTINGS: AnnouncementSettings = {
  enabled: true,
  messages: DEFAULT_ANNOUNCEMENT_MESSAGES,
  speed: 28,
  mode: "ticker",
  symbol: "✦",
  messageGap: 14,
  symbolGap: 12,
  fontSize: 9,
  fontWeight: "600",
  letterSpacing: 1.8,
  backgroundColor: "#B99A68",
  textColor: "#15120D",
  symbolColor: "#75603F",
  showDesktop: true,
  showMobile: true,
};

const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);

export function parseAnnouncementSettings(value: unknown): AnnouncementSettings {
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const messages = Array.isArray(raw.messages)
    ? raw.messages.filter((item): item is string => typeof item === "string").map(item => item.trim()).filter(Boolean).slice(0, 5)
    : DEFAULT_ANNOUNCEMENT_MESSAGES;
  const fontWeights = ["400", "500", "600", "700"];
  return {
    enabled: raw.enabled !== false,
    messages: messages.length ? messages : DEFAULT_ANNOUNCEMENT_MESSAGES,
    speed: typeof raw.speed === "number" && Number.isFinite(raw.speed) ? Math.min(100, Math.max(15, raw.speed)) : 28,
    mode: raw.mode === "static" ? "static" : raw.mode === "rotate" ? "rotate" : "ticker",
    symbol: typeof raw.symbol === "string" && raw.symbol.length <= 8 ? raw.symbol : "✦",
    messageGap: typeof raw.messageGap === "number" ? Math.min(120, Math.max(8, raw.messageGap)) : 14,
    symbolGap: typeof raw.symbolGap === "number" ? Math.min(80, Math.max(4, raw.symbolGap)) : 12,
    fontSize: typeof raw.fontSize === "number" ? Math.min(14, Math.max(7, raw.fontSize)) : 9,
    fontWeight: fontWeights.includes(String(raw.fontWeight)) ? raw.fontWeight as AnnouncementSettings["fontWeight"] : "600",
    letterSpacing: typeof raw.letterSpacing === "number" ? Math.min(4, Math.max(0, raw.letterSpacing)) : 1.8,
    backgroundColor: isHexColor(raw.backgroundColor) ? raw.backgroundColor : "#B99A68",
    textColor: isHexColor(raw.textColor) ? raw.textColor : "#15120D",
    symbolColor: isHexColor(raw.symbolColor) ? raw.symbolColor : "#75603F",
    showDesktop: raw.showDesktop !== false,
    showMobile: raw.showMobile !== false,
  };
}

export function validateAnnouncementInput(value: unknown): AnnouncementSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.enabled !== "boolean" || !Array.isArray(raw.messages)) return null;
  if (raw.messages.length > 5 || raw.messages.some(item => typeof item !== "string" || item.trim().length > 140)) return null;
  const messages = raw.messages.map(item => (item as string).trim()).filter(Boolean);
  if (raw.enabled && messages.length === 0) return null;
  const parsed = parseAnnouncementSettings({ ...raw, messages });
  return { ...parsed, messages };
}
