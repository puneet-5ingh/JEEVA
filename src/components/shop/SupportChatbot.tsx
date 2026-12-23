"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BOT_NAME,
  FALLBACK_ANSWER,
  FALLBACK_LINKS,
  FAQ_ENTRIES,
  RELATED_TOPICS,
  SAFETY_NOTE,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  matchFaq,
  type ChatLanguage,
  type FaqLink,
} from "@/lib/support-faq";

type Message = { id: number; from: "bot" | "user"; text: string; links?: FaqLink[]; topic?: string; search?: string };

const STORAGE_KEY = "jeeva-chat-v1";

// Quick topics: each one points to an FAQ entry, so chips and typed questions share one knowledge base.
const TOPICS: { id: string; label: Record<ChatLanguage, string>; question: Record<ChatLanguage, string> }[] = [
  { id: "shipping", label: { en: "Shipping", hi: "शिपिंग" }, question: { en: "how long does shipping take", hi: "शिपिंग में कितने दिन लगते हैं" } },
  { id: "returns", label: { en: "Returns", hi: "रिटर्न" }, question: { en: "how do I return a product", hi: "प्रोडक्ट कैसे वापस करें" } },
  { id: "refund", label: { en: "Refund", hi: "रिफंड" }, question: { en: "when will I get my refund", hi: "रिफंड कब मिलेगा" } },
  { id: "size", label: { en: "Size", hi: "साइज़" }, question: { en: "size guide", hi: "साइज़ गाइड" } },
  { id: "stock", label: { en: "Stock", hi: "स्टॉक" }, question: { en: "is this in stock", hi: "क्या ये स्टॉक में है" } },
  { id: "track", label: { en: "Track order", hi: "ऑर्डर ट्रैक" }, question: { en: "track my order", hi: "मेरा ऑर्डर ट्रैक करना है" } },
  { id: "contact", label: { en: "Contact", hi: "संपर्क" }, question: { en: "contact number", hi: "संपर्क नंबर" } },
  { id: "coupon", label: { en: "Coupon", hi: "कूपन" }, question: { en: "how do I apply a coupon", hi: "कूपन कैसे लगाएं" } },
  { id: "payment", label: { en: "Payment", hi: "भुगतान" }, question: { en: "what payment options are there", hi: "भुगतान के कौन से विकल्प हैं" } },
];

const UI_TEXT = {
  en: {
    tagline: "Online concierge",
    startOver: "Start over",
    placeholder: "Type your question...",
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

function relatedFor(topic: string | undefined): string[] {
  return RELATED_TOPICS[topic ?? "greeting"] ?? RELATED_TOPICS.greeting ?? [];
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
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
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
      setMessages([{ id: nextId.current++, from: "bot", text: greeting?.answer[language] ?? "Hello!", topic: "greeting" }]);
    }
  }, [open, messages.length, language]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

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

    const answer = answerFor(normalizeQuestion(trimmed), language);
    botSay(answer.text, { links: answer.links, topic: answer.topic, search: answer.search });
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

  const lastMessage = messages[messages.length - 1];
  const showSuggestions = messages.length > 0 && !typing && lastMessage?.from === "bot";
  const suggestionIds = lastMessage?.topic ? relatedFor(lastMessage.topic) : TOPICS.map((topic) => topic.id).slice(0, 4);
  const suggestions = TOPICS.filter((topic) => suggestionIds.includes(topic.id));

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="JEEVA chat"
          className="jeeva-chat-lift fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-[60] flex max-h-[min(72vh,560px)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden border border-gold/50 bg-[#0b0a09] text-ivory shadow-[0_40px_90px_-24px_rgba(0,0,0,.9)] sm:bottom-24 sm:right-6"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />
          <header className="flex items-center justify-between gap-3 border-b border-gold/15 bg-gradient-to-b from-[#1a1712] to-[#0e0d0b] px-5 py-4">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="relative flex h-11 w-11 items-center justify-center border border-gold/70 bg-[#0b0a09] font-serif text-xl text-gold shadow-[inset_0_0_18px_rgba(212,175,114,.18)]">
                J
                <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#0b0a09] bg-gold" />
              </span>
              <div>
                <p className="font-serif text-xl font-light leading-none tracking-wide">{BOT_NAME}</p>
                <p className="mt-1.5 text-[9px] uppercase tracking-[0.24em] text-gold/80">{t.tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div role="group" aria-label={t.languageLabel} className="flex border border-gold/30 text-[9px] uppercase tracking-[0.16em]">
                <button type="button" onClick={() => resetChat("en")} aria-pressed={language === "en"} className={`px-2.5 py-1.5 transition ${language === "en" ? "bg-gold text-[#0b0a09]" : "text-ivory/60 hover:text-gold"}`}>EN</button>
                <button type="button" onClick={() => resetChat("hi")} aria-pressed={language === "hi"} className={`px-2.5 py-1.5 transition ${language === "hi" ? "bg-gold text-[#0b0a09]" : "text-ivory/60 hover:text-gold"}`}>HI</button>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={t.closeChat} className="flex h-8 w-8 items-center justify-center border border-white/15 text-ivory/70 transition hover:border-gold hover:text-gold">×</button>
            </div>
          </header>

          <div className="flex items-center justify-end px-5 pt-3">
            <button type="button" onClick={() => resetChat(language)} className="text-[9px] uppercase tracking-[0.2em] text-ivory/45 transition hover:text-gold">{t.startOver}</button>
          </div>

          <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-4" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={message.from === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={message.from === "user" ? "max-w-[85%] bg-gradient-to-br from-[#e3c48a] to-gold px-4 py-2.5 text-sm text-[#0b0a09]" : "max-w-[92%] border border-gold/15 bg-gradient-to-b from-white/[0.06] to-white/[0.02] px-4 py-3 text-sm leading-6 text-ivory/90"}>
                  {message.from === "bot" && <p className="mb-1.5 text-[8px] uppercase tracking-[0.26em] text-gold">{BOT_NAME}</p>}
                  <p>{message.text}</p>
                  {(message.links?.length || message.search) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {message.links?.map((link) => (
                        <Link key={link.href} href={link.href} onClick={() => setOpen(true)} className="border border-gold/60 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-gold transition hover:bg-gold hover:text-[#0b0a09]">
                          {link.label}
                        </Link>
                      ))}
                      {message.search && (
                        <Link href={`/search?q=${encodeURIComponent(message.search)}`} onClick={() => setOpen(true)} className="border border-white/25 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-ivory/80 transition hover:border-gold hover:text-gold">
                          {t.searchLink}
                        </Link>
                      )}
                    </div>
                  )}
                  {message.search && <p className="mt-2 text-[11px] text-ivory/45">{t.searchFor(message.search)}</p>}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start" aria-label={t.typing}>
                <div className="flex gap-1.5 border border-gold/15 bg-white/[0.04] px-4 py-3">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold" />
                </div>
              </div>
            )}
            {showSuggestions && suggestions.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-[9px] uppercase tracking-[0.22em] text-ivory/45">{lastMessage?.topic === "greeting" || !lastMessage?.topic ? t.quick : t.related}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((topic) => (
                    <button key={topic.id} type="button" onClick={() => ask(topic.question[language])} className="border border-gold/25 px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-ivory/75 transition hover:border-gold hover:text-gold">
                      {topic.label[language]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-gold/15 bg-[#0e0d0b] px-5 py-3 text-[11px] leading-5 text-ivory/55">
            <p>{t.call} {SUPPORT_PHONE} · {SUPPORT_EMAIL}</p>
            <p className="mt-1.5 text-[10px] text-gold/80">{SAFETY_NOTE[language]}</p>
          </div>

          <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-gold/15 px-4 py-3">
            <label htmlFor="jeeva-chat-input" className="sr-only">{t.placeholder}</label>
            <input
              id="jeeva-chat-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={200}
              placeholder={t.placeholder}
              className="min-w-0 flex-1 border border-white/15 bg-transparent px-3 py-2.5 text-sm text-ivory placeholder:text-ivory/35 focus:border-gold focus:outline-none"
            />
            <button type="submit" disabled={!draft.trim()} className="border border-gold bg-gradient-to-b from-[#e3c48a] to-gold px-4 py-2.5 text-[10px] uppercase tracking-[0.2em] text-[#0b0a09] transition disabled:opacity-40">
              {t.send}
            </button>
          </form>
        </section>
      )}

      {!open && hint && (
        <div role="tooltip" className="jeeva-chat-lift pointer-events-none fixed bottom-[calc(1.75rem+env(safe-area-inset-bottom))] right-[calc(5.5rem)] z-[60] w-[clamp(190px,19vw,300px)] max-w-[calc(100vw-7.5rem)] sm:right-28 animate-[jeeva-hint-in_.6s_cubic-bezier(0.22,1,0.36,1)_both] sm:bottom-9 sm:right-28">
          <div className="relative overflow-hidden border border-gold/50 bg-gradient-to-br from-[#16130e] via-[#0b0a09] to-[#16130e] px-[clamp(0.75rem,1.2vw,1.25rem)] py-[clamp(0.5rem,0.9vw,0.9rem)] shadow-[0_24px_60px_-18px_rgba(0,0,0,.9),0_0_0_1px_rgba(212,175,114,.08)]">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-gold/10 to-transparent animate-[jeeva-hint-shine_3.2s_ease-in-out_infinite]" />
            <p className="relative font-serif font-light italic leading-snug tracking-wide text-ivory text-[clamp(0.8rem,1.05vw,1.125rem)]">{t.bubble}</p>
            <p className="relative mt-1 uppercase leading-relaxed tracking-[0.2em] text-gold/80 text-[clamp(0.5rem,0.65vw,0.6875rem)]">{t.bubbleSub}</p>
            <span aria-hidden="true" className="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-r border-t border-gold/50 bg-[#0b0a09]" />
          </div>
        </div>
      )}

      <div className="jeeva-chat-lift fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-[60] sm:bottom-6 sm:right-6">
        {!open && <span aria-hidden="true" className="pointer-events-none absolute inset-0 animate-[jeeva-launch-ring_2.8s_ease-out_infinite] border border-gold/60" />}
        <button
          type="button"
          onClick={() => { setOpen((value) => !value); setHint(false); }}
          onPointerEnter={(event) => { if (event.pointerType === "mouse") setHint(true); }}
          onPointerLeave={() => setHint(false)}
          onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setHint(true); }}
          onBlur={() => setHint(false)}
          aria-expanded={open}
          aria-label={open ? t.closeChat : t.open}
          className="relative flex h-14 w-14 items-center justify-center border border-gold/70 bg-gradient-to-b from-[#1a1712] to-[#0b0a09] text-gold shadow-[0_18px_40px_-12px_rgba(212,175,114,.5),inset_0_0_18px_rgba(212,175,114,.12)] transition duration-500 hover:scale-105 hover:border-gold hover:bg-gradient-to-b hover:from-[#e3c48a] hover:to-gold hover:text-[#0b0a09]"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
            <path d="M4 5h16v11H9l-4 3v-3H4Z" strokeLinejoin="round" />
            <path d="M8 9.5h8M8 12.5h5" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </>
  );
}
