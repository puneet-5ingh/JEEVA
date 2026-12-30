"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { hasShopFilters, parseShopIntent } from "@/lib/chat-intent";
import JeevaMark from "@/components/store/JeevaMark";
import {
  BOT_NAME,
  FALLBACK_ANSWER,
  FALLBACK_LINKS,
  FAQ_ENTRIES,
  SAFETY_NOTE,
  SUPPORT_EMAIL,
  matchFaq,
  type ChatLanguage,
  type FaqLink,
} from "@/lib/support-faq";

type ChatProduct = { slug: string; title: string; price: number; compareAt?: number | null; image: string | null };
type Chip = { label: string; q: string };
type Message = { id: number; from: "bot" | "user"; text: string; links?: FaqLink[]; topic?: string; search?: string; products?: ChatProduct[]; form?: boolean; seeAll?: string; seeAllLabel?: string; chips?: Chip[] };
type ProductContext = { id: string; title: string; inStock: boolean; fewLeft: boolean; sizes: string[]; soldOutSizes: string[]; colors: string[] };

// Smart replies: small talk, PIN codes, and questions about the product on screen.
const THANKS = /^(thanks?|thank you|thx|ty|shukriya|dhanyavaad|dhanyavad|dhanyawad|ok+|okay|theek|thik|great|nice|perfect|cool|badhiya|accha|acha)\b/i;
const PIN_IN_TEXT = /(?:^|\D)([1-9]\d{5})(?!\d)/;
const DELIVERY_ASK = /\b(deliver|delivery|delivered|ship to|pincode|pin code|kab tak|kab aayega|kab ayega|pahunch|pohoch|aayega|ayega|cod)\b|डिलीवरी|पहुँच|पहुंच/i;
const STOCK_ASK = /\b(stock|available|availability|milega|mil jayega|in stock|sold out|khatam|bacha|left)\b|स्टॉक|उपलब्ध/i;
const SIZE_ASK = /\b(size|sizes|saiz|naap|fit|xl|xxl)\b|साइज़|साइज/i;
const COLOR_ASK = /\b(colou?rs?|rang|shade)\b|रंग/i;
const SIMILAR_ASK = /\b(similar|aise aur|aisa aur|isi tarah|more like|like this|alternatives?|related|aur dikhao|or dikhao)\b|इसी तरह|ऐसे और/i;

const SMART_TEXT = {
  en: {
    thanks: "You're welcome! Anything else I can help you with?",
    askPin: "Share your 6-digit PIN code and I'll check delivery and cash on delivery for you.",
    pinYes: (pin: string, place: string, from: string, to: string, cod: boolean) => `Yes, we deliver to ${pin}${place ? ` (${place})` : ""}. Expected between ${from} and ${to}. ${cod ? "Cash on delivery is available." : "Prepaid only for this PIN (no cash on delivery)."}`,
    pinNo: (pin: string) => `Sorry, we don't deliver to ${pin} yet. Try another PIN, or write to us and we'll see what we can do.`,
    pinError: "I couldn't check that PIN right now. Please try again in a moment.",
    found: (n: number) => (n > 4 ? `I found ${n} pieces. Here are the best matches:` : n === 1 ? "I found this:" : "Here is what I found:"),
    noneWithFilters: "Nothing matches all of that yet. Try a wider price range, or a different word.",
    seeAll: (n: number) => (n > 4 ? `See all ${n}` : "See in store"),
    similar: "Pieces like this one:",
    noSimilar: "I couldn't find close matches right now. Browse the full store instead.",
    inStock: (t: string, few: boolean) => `Yes, ${t} is in stock${few ? ", and only a few are left" : ""}.`,
    outOfStock: (t: string) => `${t} is sold out right now. I can show you similar pieces.`,
    sizes: (list: string[], gone: string[]) => (list.length ? `Available sizes: ${list.join(", ")}.${gone.length ? ` Sold out: ${gone.join(", ")}.` : ""}` : "No sizes are in stock right now."),
    noSizes: "This piece comes in one size.",
    colors: (list: string[]) => (list.length ? `Available colours: ${list.join(", ")}.` : "This piece comes in one colour."),
    welcomeProduct: (t: string) => `Hello! I see you're looking at ${t}. Ask me about delivery to your PIN, sizes, colours or similar pieces.`,
    chipDelivery: "Delivery to my PIN?",
    chipSizes: "Which sizes?",
    chipSimilar: "Similar pieces",
    chipCheap: "Under ₹1,000",
    chipNew: "New arrivals",
  },
  hi: {
    thanks: "आपका स्वागत है! और किसी चीज़ में मदद करूँ?",
    askPin: "अपना 6 अंकों का PIN कोड लिखें, मैं डिलीवरी और कैश ऑन डिलीवरी जाँच दूँगा।",
    pinYes: (pin: string, place: string, from: string, to: string, cod: boolean) => `हाँ, ${pin}${place ? ` (${place})` : ""} पर डिलीवरी होती है। ${from} से ${to} के बीच पहुँचने की उम्मीद है। ${cod ? "कैश ऑन डिलीवरी उपलब्ध है।" : "इस PIN पर सिर्फ़ प्रीपेड (कैश ऑन डिलीवरी नहीं)।"}`,
    pinNo: (pin: string) => `माफ़ कीजिए, ${pin} पर अभी डिलीवरी नहीं होती। कोई और PIN आज़माएँ या हमें लिखें।`,
    pinError: "अभी ये PIN जाँच नहीं पाया। थोड़ी देर बाद फिर कोशिश करें।",
    found: (n: number) => (n > 4 ? `${n} पीस मिले। सबसे अच्छे ये हैं:` : "ये पीस मिले:"),
    noneWithFilters: "इन सब से मेल खाता कुछ नहीं मिला। दाम की सीमा बढ़ाएँ या कोई और शब्द आज़माएँ।",
    seeAll: (n: number) => (n > 4 ? `सभी ${n} देखें` : "स्टोर में देखें"),
    similar: "इसी तरह के पीस:",
    noSimilar: "अभी मिलते-जुलते पीस नहीं मिले। पूरा स्टोर देखें।",
    inStock: (t: string, few: boolean) => `हाँ, ${t} स्टॉक में है${few ? ", बस कुछ ही बचे हैं" : ""}।`,
    outOfStock: (t: string) => `${t} अभी बिक चुका है। मैं इसी तरह के पीस दिखा सकता हूँ।`,
    sizes: (list: string[], gone: string[]) => (list.length ? `उपलब्ध साइज़: ${list.join(", ")}।${gone.length ? ` बिक चुके: ${gone.join(", ")}।` : ""}` : "अभी कोई साइज़ स्टॉक में नहीं है।"),
    noSizes: "ये पीस एक ही साइज़ में आता है।",
    colors: (list: string[]) => (list.length ? `उपलब्ध रंग: ${list.join(", ")}।` : "ये पीस एक ही रंग में आता है।"),
    welcomeProduct: (t: string) => `नमस्ते! आप ${t} देख रहे हैं। अपने PIN पर डिलीवरी, साइज़, रंग या इसी तरह के पीस के बारे में पूछें।`,
    chipDelivery: "मेरे PIN पर डिलीवरी?",
    chipSizes: "कौन से साइज़?",
    chipSimilar: "इसी तरह के पीस",
    chipCheap: "₹1,000 से कम",
    chipNew: "नए पीस",
  },
} as const;

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "").replace(/[^0-9]/g, "");

const STORAGE_KEY = "jeeva-chat-v1";


const UI_TEXT = {
  en: {
    tagline: "Online concierge",
    online: "Online",
    hint: "Enter to send",
    startOver: "Start over",
    placeholder: "Start typing",
    send: "Send",
    quick: "Quick questions",
    related: "You may also ask",
    call: "Call",
    open: "Chat with JEEVA",
    closeChat: "Close JEEVA chat",
    typing: "JEEVA is typing",
    languageLabel: "Language",
    bubble: "May I help you?",
    bubbleSub: "Ask about delivery, returns or sizing",
    searchFor: (query: string) => `Search the store for "${query}"`,
    searchLink: "Search",
  },
  hi: {
    tagline: "ऑनलाइन कंसीयज",
    online: "ऑनलाइन",
    hint: "भेजने के लिए Enter",
    startOver: "नई चैट",
    placeholder: "अपना सवाल लिखें...",
    send: "भेजें",
    quick: "जल्दी पूछें",
    related: "आप ये भी पूछ सकते हैं",
    call: "कॉल करें",
    open: "JEEVA से चैट करें",
    closeChat: "JEEVA चैट बंद करें",
    typing: "JEEVA लिख रहा है",
    languageLabel: "भाषा",
    bubble: "क्या मैं आपकी मदद कर सकता हूँ?",
    bubbleSub: "डिलीवरी, रिटर्न या साइज़ के बारे में पूछें",
    searchFor: (query: string) => `स्टोर में "${query}" खोजें`,
    searchLink: "खोजें",
  },
} as const;

function answerFor(question: string, language: ChatLanguage): { text: string; links: FaqLink[]; topic?: string; search?: string } {
  const entry = matchFaq(question);
  if (!entry) {
    // Nothing matched: offer a store search for the same words, so the customer still gets somewhere useful.
    return { text: FALLBACK_ANSWER[language], links: FALLBACK_LINKS, search: question.slice(0, 80) };
  }
  return { text: entry.answer[language], links: entry.links[language], topic: entry.id };
}


function loadStoredChat(): { language: ChatLanguage; messages: Message[]; nextId: number } | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { language: ChatLanguage; messages: Message[]; nextId: number };
    return parsed && Array.isArray(parsed.messages) ? parsed : null;
  } catch {
    return null;
  }
}

const ORDER_NUMBER_IN_TEXT = /\bJV-[A-Za-z0-9]{3,}\b/i;
const ORDER_NUMBER_SHAPE = /^[A-Za-z0-9-]{4,40}$/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TRACK_INTENT = /\b(track|tracking|order status|mera order|order kahan|kahan hai|kab aayega|kab milega)\b|ट्रैक|ऑर्डर कहाँ|ऑर्डर कहां/i;

// Hinglish words mapped to the English keywords the FAQ already understands.
const HINGLISH_TERMS: [RegExp, string][] = [
  [/\b(wapas|vapas|vapis|wapsi|vapsi|lautana)\b/gi, "return"],
  [/\b(paisa|paise|rupaye|rupay)\b/gi, "refund"],
  [/\b(kitne din|kitne dino|kab tak|kab aayega|kab milega|kab pahunchega)\b/gi, "shipping delivery time"],
  [/\b(bhugtan|bhugtaan)\b/gi, "payment"],
  [/\b(kupon|kupan|coupan)\b/gi, "coupon"],
  [/\b(saiz)\b/gi, "size"],
];

function normalizeQuestion(question: string): string {
  return HINGLISH_TERMS.reduce((text, [pattern, english]) => text.replace(pattern, english), question);
}

type LookedUpOrder = {
  orderNumber: string;
  status: string;
  placedAt: string;
  estimatedDeliveryAt: string | null;
  items: { title: string; quantity: number }[];
  shipments: { courier: string | null; status: string; trackingUrl: string | null; estimatedDeliveryAt: string | null; deliveredAt: string | null }[];
};

const ORDER_TEXT = {
  en: {
    askOrder: "Sure. Please share your order number (it usually starts with JV-).",
    askEmail: (orderNumber: string) => `Thanks. Now enter the email you used for order ${orderNumber}.`,
    badOrder: "That doesn't look like an order number. It usually starts with JV-, for example JV-123456.",
    badEmail: "Please enter a valid email address.",
    notFound: "No order matches that number and email. Please check both, or write to us and we will help.",
    tooMany: "Too many attempts. Please try again after 15 minutes.",
    error: "Something went wrong. Please try again in a moment.",
    status: "Status",
    placed: "Placed on",
    eta: "Expected delivery",
    items: "Items",
    shipment: "Shipment",
    delivered: "delivered on",
    noShipment: "Not shipped yet.",
    openTracking: "Track shipment",
  },
  hi: {
    askOrder: "ज़रूर। कृपया अपना ऑर्डर नंबर बताएं (आमतौर पर JV- से शुरू होता है)।",
    askEmail: (orderNumber: string) => `धन्यवाद। अब ऑर्डर ${orderNumber} के लिए इस्तेमाल किया गया ईमेल लिखें।`,
    badOrder: "ये ऑर्डर नंबर सही नहीं लगता। आमतौर पर वो JV- से शुरू होता है, जैसे JV-123456।",
    badEmail: "कृपया सही ईमेल पता लिखें।",
    notFound: "इस ऑर्डर नंबर और ईमेल से कोई ऑर्डर नहीं मिला। दोनों जाँचें, या हमें लिखें।",
    tooMany: "बहुत ज़्यादा कोशिशें हो गईं। कृपया 15 मिनट बाद फिर कोशिश करें।",
    error: "कुछ गड़बड़ हो गई। कृपया थोड़ी देर बाद फिर कोशिश करें।",
    status: "स्थिति",
    placed: "ऑर्डर की तारीख",
    eta: "अनुमानित डिलीवरी",
    items: "सामान",
    shipment: "शिपमेंट",
    delivered: "डिलीवर हुआ",
    noShipment: "अभी शिप नहीं हुआ।",
    openTracking: "शिपमेंट ट्रैक करें",
  },
} as const;

function titleCase(value: string): string {
  const spaced = value.toLowerCase().replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function orderSummary(order: LookedUpOrder, language: ChatLanguage): string {
  const c = ORDER_TEXT[language];
  const locale = language === "hi" ? "hi-IN" : "en-IN";
  const date = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "";
  const parts = [`${order.orderNumber}: ${c.status} ${titleCase(order.status)}`, `${c.placed} ${date(order.placedAt)}`];
  const delivered = order.shipments.some((shipment) => shipment.deliveredAt);
  if (order.estimatedDeliveryAt && !delivered) parts.push(`${c.eta} ${date(order.estimatedDeliveryAt)}`);
  if (order.shipments.length === 0) parts.push(c.noShipment);
  order.shipments.forEach((shipment) => {
    const courier = shipment.courier ? ` (${shipment.courier})` : "";
    const deliveredNote = shipment.deliveredAt ? `, ${c.delivered} ${date(shipment.deliveredAt)}` : "";
    parts.push(`${c.shipment}${courier}: ${titleCase(shipment.status)}${deliveredNote}`);
  });
  if (order.items.length > 0) parts.push(`${c.items}: ${order.items.map((item) => `${item.title} × ${item.quantity}`).join(", ")}`);
  return parts.join(" · ");
}

function shipmentLinks(order: LookedUpOrder, language: ChatLanguage): FaqLink[] {
  return order.shipments
    .filter((shipment) => shipment.trackingUrl?.startsWith("https://"))
    .map((shipment) => ({ label: ORDER_TEXT[language].openTracking, href: shipment.trackingUrl as string }));
}

export function SupportChatbot() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<ChatLanguage>("en");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [hint, setHint] = useState(false);
  const [orderFlow, setOrderFlow] = useState<{ step: "order" | "email"; orderNumber?: string } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  // Phones: keep the chat above the on-screen keyboard, sized to the space that is left.
  const [keyboard, setKeyboard] = useState<{ bottom: number; height: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv || window.matchMedia("(min-width: 640px)").matches) { setKeyboard(null); return; }
    const fit = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboard(covered > 80 ? { bottom: covered + 8, height: Math.max(260, vv.height - 16) } : null);
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); };
  }, [open]);
  const pathname = usePathname();
  const productSlug = pathname.match(/^\/products\/([^/?#]+)/)?.[1] ?? null;
  const [productCtx, setProductCtx] = useState<ProductContext | null>(null);
  // On a product page the chat knows which piece is on screen (sizes, colours, stock) to answer about it.
  useEffect(() => {
    setProductCtx(null);
    if (!productSlug) return;
    let alive = true;
    fetch(`/api/support/product-context?slug=${encodeURIComponent(productSlug)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { product: null }))
      .then((d: { product?: ProductContext | null }) => { if (alive) setProductCtx(d.product ?? null); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [productSlug]);
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLElement>(null);
  // Other parts of the store (e.g. the Contact page) can open the chat with: window.dispatchEvent(new Event("jeeva:open-chat"))
  useEffect(() => {
    const openChat = () => setOpen(true);
    window.addEventListener("jeeva:open-chat", openChat);
    return () => window.removeEventListener("jeeva:open-chat", openChat);
  }, []);
  // Tap or click anywhere outside the open chat box closes it.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => { if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  const replyTimer = useRef<number | null>(null);
  const restored = useRef(false);
  const t = UI_TEXT[language];

  // Restore this browser session's chat (no personal data is stored: only the messages on screen).
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const stored = loadStoredChat();
    if (stored) {
      setLanguage(stored.language);
      setMessages(stored.messages);
      nextId.current = stored.nextId;
    }
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ language, messages, nextId: nextId.current }));
    } catch {
      // Storage can be blocked; the chat still works for this visit.
    }
  }, [language, messages]);

  useEffect(() => () => { if (replyTimer.current) window.clearTimeout(replyTimer.current); }, []);

  // Greet once when the chat opens with no history.
  useEffect(() => {
    if (open && messages.length === 0) {
      const greeting = FAQ_ENTRIES.find((entry) => entry.id === "greeting");
      const sm = SMART_TEXT[language];
      if (productCtx) {
        setMessages([{ id: nextId.current++, from: "bot", text: sm.welcomeProduct(productCtx.title) }]);
      } else {
        setMessages([{ id: nextId.current++, from: "bot", text: greeting?.answer[language] ?? "Hello!", topic: "greeting" }]);
      }
    }
  }, [open, messages.length, language, productCtx]);
  // The product details can arrive just after the chat opens: swap the plain greeting for the product one.
  useEffect(() => {
    if (!productCtx) return;
    setMessages((current) => {
      if (current.length !== 1 || current[0]?.topic !== "greeting") return current;
      const sm = SMART_TEXT[language];
      return [{ id: nextId.current++, from: "bot", text: sm.welcomeProduct(productCtx.title) }];
    });
  }, [productCtx, language]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 640px)").matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function pushBot(text: string, extra?: Partial<Message>) {
    setTyping(false);
    setMessages((current) => [...current, { id: nextId.current++, from: "bot", text, ...extra }]);
  }

  function botSay(text: string, extra?: Partial<Message>, delay = 650) {
    setTyping(true);
    replyTimer.current = window.setTimeout(() => pushBot(text, extra), delay);
  }

  async function lookUpOrder(orderNumber: string, email: string) {
    const c = ORDER_TEXT[language];
    setTyping(true);
    try {
      const response = await fetch("/api/support/order-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, email }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (response.status === 429) return pushBot(c.tooMany);
      if (response.status === 404) return pushBot(c.notFound);
      if (!response.ok || !data?.ok) return pushBot(c.error);
      const order = data.order as LookedUpOrder;
      pushBot(orderSummary(order, language), { links: shipmentLinks(order, language) });
    } catch {
      pushBot(c.error);
    }
  }

  function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed) return;
    const c = ORDER_TEXT[language];
    setMessages((current) => [...current, { id: nextId.current++, from: "user", text: trimmed }]);
    setDraft("");
    if (inputRef.current) inputRef.current.style.height = "auto";

    // Step 2 of the order lookup: the order number was given, now expect the email.
    if (orderFlow) {
      if (orderFlow.step === "order") {
        if (!ORDER_NUMBER_SHAPE.test(trimmed)) return botSay(c.badOrder);
        setOrderFlow({ step: "email", orderNumber: trimmed });
        return botSay(c.askEmail(trimmed));
      }
      if (!EMAIL_SHAPE.test(trimmed)) return botSay(c.badEmail);
      const orderNumber = orderFlow.orderNumber ?? "";
      setOrderFlow(null);
      setTyping(true);
      void lookUpOrder(orderNumber, trimmed);
      return;
    }

    // Starting the order lookup: either the order number is already in the message, or we ask for it.
    const orderMatch = trimmed.match(ORDER_NUMBER_IN_TEXT);
    if (orderMatch) {
      setOrderFlow({ step: "email", orderNumber: orderMatch[0] });
      return botSay(c.askEmail(orderMatch[0]));
    }
    if (TRACK_INTENT.test(trimmed)) {
      setOrderFlow({ step: "order" });
      return botSay(c.askOrder);
    }

    const sm = SMART_TEXT[language];

    // Small talk.
    if (THANKS.test(trimmed) && trimmed.split(/\s+/).length <= 4) return botSay(sm.thanks);

    // A PIN code anywhere in the message: check delivery live (for the product on screen, if any).
    const pin = trimmed.match(PIN_IN_TEXT)?.[1];
    if (pin) { setTyping(true); void checkPin(pin); return; }

    // The owner's saved answers (admin → Chat answers) win over the built-in ones.
    setTyping(true);
    void fetch("/api/support/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: trimmed, lang: language }) })
      .then((r) => (r.ok ? r.json() : { answer: null }))
      .then((d: { answer?: { text: string; link: { label: string; href: string } | null } | null }) => {
        if (d.answer) { setTyping(false); pushBot(d.answer.text, d.answer.link ? { links: [d.answer.link] } : undefined); return; }
        setTyping(false);
        builtIn(trimmed);
      })
      .catch(() => { setTyping(false); builtIn(trimmed); });
  }

  function builtIn(trimmed: string) {
    const sm = SMART_TEXT[language];
    const normalized = normalizeQuestion(trimmed);
    // Questions about the product on screen.
    if (productCtx) {
      if (DELIVERY_ASK.test(normalized)) return botSay(sm.askPin);
      if (SIMILAR_ASK.test(normalized)) { setTyping(true); void findProducts("", productCtx.id); return; }
      if (SIZE_ASK.test(normalized)) return botSay(productCtx.sizes.length || productCtx.soldOutSizes.length ? sm.sizes(productCtx.sizes, productCtx.soldOutSizes) : sm.noSizes);
      if (COLOR_ASK.test(normalized)) return botSay(sm.colors(productCtx.colors));
      if (STOCK_ASK.test(normalized)) {
        return botSay(productCtx.inStock ? sm.inStock(productCtx.title, productCtx.fewLeft) : sm.outOfStock(productCtx.title), productCtx.inStock ? undefined : { chips: [{ label: sm.chipSimilar, q: sm.chipSimilar }] });
      }
    } else if (DELIVERY_ASK.test(normalized) && !/return|refund|wapas/i.test(normalized)) {
      return botSay(sm.askPin);
    }

    // Shopping words with a price, men/women, cheapest or newest: go straight to products.
    const intent = parseShopIntent(trimmed);
    const shopping = intent.minPrice !== null || intent.maxPrice !== null || intent.gender !== null || intent.sort !== "relevance";
    const answer = answerFor(normalized, language);
    if (answer.topic && !shopping) return botSay(answer.text, { links: answer.links, topic: answer.topic });
    setTyping(true);
    void findProducts(trimmed, null, hasShopFilters(intent) ? null : answer);
  }

  async function checkPin(pin: string) {
    const sm = SMART_TEXT[language];
    try {
      const response = await fetch(`/api/delivery/check?pincode=${pin}${productCtx ? `&productId=${encodeURIComponent(productCtx.id)}` : ""}`, { cache: "no-store" });
      const d = (await response.json().catch(() => ({}))) as { serviceable?: boolean; place?: string | null; codAvailable?: boolean; earliest?: string; latest?: string };
      if (!response.ok) return pushBot(sm.pinError);
      if (d.serviceable && d.earliest && d.latest) pushBot(sm.pinYes(pin, d.place ?? "", shortDate(d.earliest), shortDate(d.latest), Boolean(d.codAvailable)));
      else pushBot(sm.pinNo(pin), { form: true });
    } catch {
      pushBot(sm.pinError);
    }
  }

  async function findProducts(query: string, similarTo: string | null, fallback: { text: string; links: FaqLink[] } | null = null) {
    const sm = SMART_TEXT[language];
    try {
      const url = similarTo ? `/api/support/products?similar=${encodeURIComponent(similarTo)}` : `/api/support/products?q=${encodeURIComponent(query)}`;
      const response = await fetch(url, { cache: "no-store" });
      const d = (response.ok ? await response.json() : { products: [] }) as { products?: ChatProduct[]; total?: number; seeAll?: string | null };
      const found = d.products ?? [];
      const total = d.total ?? found.length;
      if (found.length) {
        pushBot(similarTo ? sm.similar : sm.found(total), { products: found, seeAll: d.seeAll ?? undefined, seeAllLabel: sm.seeAll(total) });
      } else if (similarTo) {
        pushBot(sm.noSimilar, { links: [{ label: language === "hi" ? "पूरा स्टोर" : "Shop all", href: "/categories" }] });
      } else if (fallback) {
        // Neither the owner's answers, the built-in ones nor products fit: let the owner know.
        void fetch("/api/support/unanswered", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: query }) }).catch(() => undefined);
        pushBot(fallback.text, { links: fallback.links, form: true });
      } else {
        pushBot(sm.noneWithFilters, { links: [{ label: language === "hi" ? "पूरा स्टोर" : "Shop all", href: "/categories" }] });
      }
    } catch {
      pushBot(fallback?.text ?? sm.pinError, fallback ? { links: fallback.links, form: true } : undefined);
    }
  }

  function resetChat(nextLanguage: ChatLanguage) {
    if (replyTimer.current) window.clearTimeout(replyTimer.current);
    setTyping(false);
    setOrderFlow(null);
    setLanguage(nextLanguage);
    setMessages([]);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(draft);
  }

  const sm = SMART_TEXT[language];
  const actions: { icon: ActionIconName; label: string; q: string }[] = productCtx
    ? [
        { icon: "pin", label: sm.chipDelivery, q: sm.chipDelivery },
        { icon: "size", label: sm.chipSizes, q: sm.chipSizes },
        { icon: "spark", label: sm.chipSimilar, q: sm.chipSimilar },
        { icon: "box", label: language === "hi" ? "ऑर्डर ट्रैक करें" : "Track my order", q: language === "hi" ? "मेरा ऑर्डर ट्रैक करना है" : "track my order" },
      ]
    : [
        { icon: "box", label: language === "hi" ? "ऑर्डर ट्रैक करें" : "Track my order", q: language === "hi" ? "मेरा ऑर्डर ट्रैक करना है" : "track my order" },
        { icon: "pin", label: sm.chipDelivery, q: sm.chipDelivery },
        { icon: "return", label: language === "hi" ? "रिटर्न या एक्सचेंज" : "Return or exchange", q: language === "hi" ? "प्रोडक्ट कैसे वापस करें" : "how do I return a product" },
        { icon: "tag", label: language === "hi" ? "ऑफ़र वाले पीस" : "Pieces on sale", q: language === "hi" ? "सेल वाले" : "on sale" },
        { icon: "size", label: language === "hi" ? "साइज़ गाइड" : "Find my size", q: language === "hi" ? "साइज़ गाइड" : "size guide" },
      ];
  const lastMessage = messages[messages.length - 1];
  const showSuggestions = messages.length > 0 && !typing && lastMessage?.from === "bot";

  return (
    <>
      {open && (
        <section
          ref={boxRef}
          role="dialog"
          aria-modal="false"
          aria-label="JEEVA chat"
          style={keyboard ? { bottom: keyboard.bottom, height: keyboard.height, maxHeight: keyboard.height } : undefined}
          className="jeeva-chat-lift jeeva-chat-card jeeva-liquid-panel fixed inset-x-2 bottom-[calc(8px+env(safe-area-inset-bottom))] z-[90] flex h-[min(78svh,600px)] flex-col overflow-hidden rounded-[24px] text-[#090909] sm:inset-x-auto sm:bottom-[18px] sm:right-4 sm:h-[min(600px,calc(100vh-110px))] sm:w-[400px]"
        >
          <header className="flex items-center justify-between gap-3 border-b border-white/50 px-4 py-3">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-[#090909]"><JeevaMark tone="light" className="h-[11px] w-[22px]" /></span>
              <div>
                <p className="jeeva-wordmark text-[14px] leading-none">{BOT_NAME}</p>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ok"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ok" />{t.online}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => resetChat(language === "en" ? "hi" : "en")} aria-label={t.languageLabel} className="grid h-8 min-w-8 place-items-center rounded-full px-2 text-[11px] font-semibold text-[#333] transition hover:bg-white/60">{language === "en" ? "हिं" : "EN"}</button>
              {WHATSAPP && <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp JEEVA" className="grid h-8 w-8 place-items-center rounded-full text-[#090909] transition hover:bg-white/60"><svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2c.2-.6.2-1.1.1-1.2l-.5-.4Z"/></svg></a>}
              <button type="button" onClick={() => resetChat(language)} aria-label={t.startOver} title={t.startOver} className="grid h-8 w-8 place-items-center rounded-full text-[#090909] transition hover:bg-white/60">
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></svg>
              </button>
              <button type="button" onClick={() => setOpen(false)} aria-label={t.closeChat} className="grid h-8 w-8 place-items-center rounded-full text-[#090909] transition hover:bg-white/60">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              </button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={message.from === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={message.from === "user" ? "max-w-[82%] rounded-[16px] rounded-br-[6px] bg-[#090909] px-4 py-2.5 text-[14px] leading-6 text-white" : "max-w-[90%] rounded-[16px] rounded-bl-[6px] bg-white/70 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] text-[14px] leading-6 text-[#090909] shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_1px_2px_rgba(0,0,0,.05)]"}>
                  <p>{message.text}</p>
                  {message.products && message.products.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {message.products.map((product) => (
                        <li key={product.slug}>
                          <Link href={`/products/${product.slug}`} className="flex items-center gap-3 rounded-[12px] bg-white p-2 ring-1 ring-black/[0.05] transition duration-200 hover:ring-black/20">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {product.image ? <img src={product.image} alt="" className="h-14 w-11 shrink-0 rounded-[8px] object-cover" /> : <span aria-hidden="true" className="grid h-14 w-11 shrink-0 place-items-center rounded-[8px] bg-[#F3EFE7] font-serif text-[#8F887E]">J</span>}
                            <span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{product.title}</span><span className="text-[13px]">₹{product.price.toLocaleString("en-IN")}{product.compareAt && product.compareAt > product.price ? <s className="ml-1.5 text-[11px] text-[#8F887E]">₹{product.compareAt.toLocaleString("en-IN")}</s> : null}</span></span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {message.seeAll && (
                    <Link href={message.seeAll} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#090909] px-4 text-[12px] font-semibold uppercase tracking-[0.12em] text-white">{message.seeAllLabel ?? "See all"} <span aria-hidden="true">→</span></Link>
                  )}
                  {message.chips && message.chips.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {message.chips.map((chip) => (
                        <button key={chip.label} type="button" onClick={() => ask(chip.q)} className="inline-flex h-9 items-center rounded-full border border-white/70 bg-white/65 px-4 text-[13px] text-[#090909] transition hover:border-[#090909]">{chip.label}</button>
                      ))}
                    </div>
                  )}
                  {(message.links?.length || message.search) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {message.links?.map((link) => (
                        <Link key={link.href} href={link.href} className="inline-flex h-9 items-center rounded-full border border-white/70 bg-white/65 px-4 text-[13px] text-[#090909] transition hover:border-[#090909]">{link.label}</Link>
                      ))}
                      {message.search && <Link href={`/search?q=${encodeURIComponent(message.search)}`} className="inline-flex h-9 items-center rounded-full border border-white/70 bg-white/65 px-4 text-[13px] text-[#090909] transition hover:border-[#090909]">{t.searchLink} “{message.search}”</Link>}
                    </div>
                  )}
                  {message.form && <ChatMessageForm language={language} />}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start" aria-label={t.typing}>
                <div className="flex gap-1.5 rounded-[16px] bg-white/70 px-4 py-3.5">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#090909] [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#090909] [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#090909]" />
                </div>
              </div>
            )}
          </div>

          {showSuggestions && !orderFlow && !focused && !draft.trim() && !keyboard && (
            // Full set at the start; after the first question, one slim row that scrolls sideways.
            <div className={messages.some((m) => m.from === "user") ? "jeeva-chip-row flex gap-2 overflow-x-auto px-4 pb-2 pt-1" : "flex flex-wrap justify-end gap-2 px-4 pb-2 pt-1"}>
              {actions.map((action) => (
                <button key={action.label} type="button" onClick={() => ask(action.q)} className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/70 bg-white/65 px-3.5 text-[13px] text-[#090909] shadow-[0_1px_2px_rgba(0,0,0,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] transition hover:border-[#090909]">
                  <ActionIcon name={action.icon} />{action.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={onSubmit} className="px-3 pb-2 pt-1">
            <div className="rounded-[18px] border border-white/70 bg-white/75 px-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] pb-2 pt-2.5 transition focus-within:border-white focus-within:bg-white/90 focus-within:shadow-[0_0_0_3px_rgba(255,255,255,0.45),inset_0_1px_0_rgba(255,255,255,0.95)]">
              <label htmlFor="jeeva-chat-input" className="sr-only">{t.placeholder}</label>
              <textarea
                id="jeeva-chat-input"
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(event) => { setDraft(event.target.value); const el = event.target; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 96)}px`; }}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); ask(draft); } }}
                maxLength={200}
                placeholder={t.placeholder}
                enterKeyHint="send"
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                className="block max-h-24 w-full resize-none border-0 bg-transparent p-0 shadow-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none text-[15px] leading-6 text-[#090909] outline-none placeholder:text-[#8F887E]"
              />
              <div className="mt-1 flex items-center justify-between">
                <span className="hidden text-[10px] text-[#8F887E] sm:inline">{t.hint}</span><span className="sm:hidden" />
                <button type="submit" disabled={!draft.trim()} aria-label={t.send} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#090909] text-white transition disabled:bg-[#E8E5DC] disabled:text-[#8F887E]">
                  <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
                </button>
              </div>
            </div>
          </form>
          <p className="px-5 pb-[calc(0.6rem+env(safe-area-inset-bottom))] text-center text-[10px] leading-4 text-[#8F887E] sm:pb-3">{SAFETY_NOTE[language]}</p>
        </section>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => { setOpen(true); setHint(false); }}
          aria-expanded={false}
          aria-label={t.open}
          className="jeeva-chat-lift jeeva-chat-button jeeva-chat-orb fixed bottom-[calc(18px+env(safe-area-inset-bottom))] right-4 z-[90] grid h-12 w-12 place-items-center rounded-full sm:h-14 sm:w-14"
        >
          <JeevaChatIcon />
        </button>
      )}
    </>
  );
}

/** "Write to us" form shown when the chat has no ready answer. Creates a ticket in Admin › Support. */
function ChatMessageForm({ language }: { language: ChatLanguage }) {
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const hi = language === "hi";
  if (state === "done") return <p className="mt-3 rounded-[12px] bg-white/80 px-3 py-2 text-[13px]">{hi ? "संदेश मिल गया। हम ईमेल पर जवाब देंगे।" : "Message received. We will reply by email."}</p>;
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("busy");
    setError("");
    const response = await fetch("/api/support/message", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, message: body }) }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string } | undefined;
    if (!response?.ok) { setState("error"); setError(data?.error ?? (hi ? "भेजा नहीं जा सका।" : "Could not send.")); return; }
    setState("done");
  }
  return (
    <form onSubmit={(e) => void send(e)} className="mt-3 space-y-2">
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={hi ? "आपका ईमेल" : "Your email"} autoComplete="email" className="w-full rounded-[12px] border-0 bg-white/85 px-3 py-2.5 text-[13px] placeholder:text-[#8F887E] focus:outline-none focus:ring-1 focus:ring-[#090909]" />
      <textarea required minLength={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={hi ? "अपना सवाल लिखें" : "Your message"} rows={3} className="w-full resize-none rounded-[12px] border-0 bg-white/85 px-3 py-2.5 text-[13px] placeholder:text-[#8F887E] focus:outline-none focus:ring-1 focus:ring-[#090909]" />
      {error && <p role="alert" className="text-[12px] text-[#B42318]">{error}</p>}
      <button type="submit" disabled={state === "busy"} className="h-9 rounded-full bg-[#090909] px-4 text-[13px] text-white disabled:opacity-50">{state === "busy" ? "…" : hi ? "भेजें" : "Send message"}</button>
    </form>
  );
}


/** JEEVA chat mark: a white speech bubble (tail bottom-left) with the JEEVA infinity inside. 27px on a 48px button. */
function JeevaChatIcon() {
  // Gold-foil speech bubble with the JEEVA infinity inside.
  return (
    <svg viewBox="0 0 28 28" className="relative h-[25px] w-[25px] sm:h-[28px] sm:w-[28px]" aria-hidden="true">
      <defs>
        <linearGradient id="jeeva-chat-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3E3C3" />
          <stop offset="0.45" stopColor="#D4AF72" />
          <stop offset="1" stopColor="#9A7B46" />
        </linearGradient>
      </defs>
      <path d="M14 3.2c6.2 0 11.2 4.3 11.2 9.6S20.2 22.4 14 22.4c-1.2 0-2.4-.16-3.5-.47l-5.1 2.6a.55.55 0 0 1-.78-.63l1.05-4.1C4 18.3 2.8 16.1 2.8 13.6v-.8C2.8 7.5 7.8 3.2 14 3.2Z" fill="none" stroke="url(#jeeva-chat-foil)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M14 12.8C12.7 11 11.4 10.2 10.1 10.2C8.7 10.2 7.6 11.3 7.6 12.8C7.6 14.3 8.7 15.4 10.1 15.4C11.4 15.4 12.7 14.6 14 12.8C15.3 11 16.6 10.2 17.9 10.2C19.3 10.2 20.4 11.3 20.4 12.8C20.4 14.3 19.3 15.4 17.9 15.4C16.6 15.4 15.3 14.6 14 12.8Z" fill="none" stroke="url(#jeeva-chat-foil)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type ActionIconName = "box" | "pin" | "return" | "tag" | "size" | "spark";
function ActionIcon({ name }: { name: ActionIconName }) {
  const paths: Record<ActionIconName, string> = {
    box: "M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Zm0 0L12 12m0 0 8.5-4.5M12 12v9",
    pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
    return: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
    tag: "M20 12.6 12.6 20a1.4 1.4 0 0 1-2 0L3.6 13a1.4 1.4 0 0 1-.4-1V4.6c0-.8.6-1.4 1.4-1.4H12c.4 0 .7.1 1 .4l7 7a1.4 1.4 0 0 1 0 2ZM8 8h.01",
    size: "M3 8.5 8.5 3 21 15.5 15.5 21 3 8.5Zm4 0 1.5 1.5M10 5.5 12 7.5M13 11.5l1.5 1.5M16 14.5l2 2",
    spark: "M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z",
  };
  return <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
