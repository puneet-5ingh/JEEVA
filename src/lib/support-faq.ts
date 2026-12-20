// FAQ bot knowledge. Answers only point customers to the real policy and contact pages.
// No prices, timelines or policy numbers are written here: those live in the policy pages.
// Keywords are matched in both English and Hindi (Devanagari) so either language works.

export type ChatLanguage = "en" | "hi";
export type FaqLink = { label: string; href: string };

export type FaqEntry = {
  id: string;
  keywords: string[];
  answer: Record<ChatLanguage, string>;
  links: Record<ChatLanguage, FaqLink[]>;
};

export const SUPPORT_PHONE = "+91 1324061426";
export const SUPPORT_EMAIL = "the.jeeva.store@gmail.com";
export const BOT_NAME = "JEEVA";
export const SAFETY_NOTE: Record<ChatLanguage, string> = {
  en: "Never share your password, OTP or card details in this chat. The JEEVA team will never ask for them.",
  hi: "पासवर्ड, OTP या कार्ड की जानकारी इस चैट में कभी साझा न करें। JEEVA टीम ये कभी नहीं माँगती।",
};

const sameLinks = (links: FaqLink[]) => ({ en: links, hi: links });

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: "greeting",
    keywords: ["hi", "hello", "hey", "namaste", "helo", "नमस्ते", "नमस्कार", "हैलो"],
    answer: {
      en: "Hello! I'm JEEVA's assistant. Ask me about shipping, returns, refunds, size, stock or tracking your order.",
      hi: "नमस्ते! मैं JEEVA का सहायक हूँ। शिपिंग, रिटर्न, रिफंड, साइज़, स्टॉक या ऑर्डर ट्रैकिंग के बारे में पूछ सकते हैं।",
    },
    links: sameLinks([]),
  },
  {
    id: "shipping",
    keywords: ["shipping", "delivery", "deliver", "courier", "kitne din", "kab tak", "kab aayega", "dispatch", "how long", "when will", "शिपिंग", "डिलीवरी", "कितने दिन", "कब तक", "कूरियर"],
    answer: {
      en: "The full details on shipping and delivery are in our shipping policy.",
      hi: "शिपिंग और डिलीवरी की पूरी जानकारी हमारी शिपिंग पॉलिसी में दी गई है।",
    },
    links: sameLinks([{ label: "Shipping policy", href: "/policies/shipping-policy" }]),
  },
  {
    id: "returns",
    keywords: ["return", "exchange", "wapas", "badal", "badlna", "send back", "रिटर्न", "वापस", "एक्सचेंज", "बदल"],
    answer: {
      en: "Eligibility and steps for returns or exchanges are in our return policy.",
      hi: "रिटर्न या एक्सचेंज की पात्रता और प्रक्रिया हमारी रिटर्न पॉलिसी में लिखी है।",
    },
    links: sameLinks([{ label: "Returns & refunds", href: "/policies/return-refund-policy" }]),
  },
  {
    id: "refund",
    keywords: ["refund", "paisa", "money back", "cancel", "cancellation", "money", "रिफंड", "पैसे", "कैंसिल", "रद्द"],
    answer: {
      en: "The refund and cancellation process is in our return and refund policy. To cancel an order, contact support.",
      hi: "रिफंड और कैंसिलेशन की प्रक्रिया हमारी रिटर्न और रिफंड पॉलिसी में है। ऑर्डर कैंसिल करना हो, तो सपोर्ट टीम से संपर्क करें।",
    },
    links: sameLinks([
      { label: "Returns & refunds", href: "/policies/return-refund-policy" },
      { label: "Contact JEEVA", href: "/contact" },
    ]),
  },
  {
    id: "payment",
    keywords: ["payment", "pay", "upi", "card", "cash on delivery", "razorpay", "transaction", "checkout", "पेमेंट", "भुगतान", "कार्ड", "चेकआउट"],
    answer: {
      en: "Payment options are shown at checkout. For any payment problem, please contact our support team.",
      hi: "भुगतान के विकल्प चेकआउट पर दिखते हैं। किसी भुगतान समस्या के लिए सपोर्ट टीम से बात करें।",
    },
    links: sameLinks([{ label: "Shopping bag", href: "/cart" }]),
  },
  {
    id: "size",
    keywords: ["size", "saiz", "fit", "measurement", "naap", "chart", "guide", "साइज़", "साइज", "नाप", "गाइड"],
    answer: {
      en: "Check the size guide on the product page. Each category can have its own size guide.",
      hi: "साइज़ के लिए प्रोडक्ट पेज पर साइज़ गाइड देखें। हर कैटेगरी की अपनी साइज़ गाइड हो सकती है।",
    },
    links: sameLinks([{ label: "Shop all categories", href: "/categories" }]),
  },
  {
    id: "stock",
    keywords: ["stock", "available", "avilable", "milega", "restock", "back in stock", "out of stock", "in stock", "स्टॉक", "उपलब्ध", "मिलेगा"],
    answer: {
      en: "Stock is shown on the product page. For out-of-stock items, you may get a 'back in stock' option.",
      hi: "स्टॉक की जानकारी प्रोडक्ट पेज पर दिखती है। आउट-ऑफ-स्टॉक प्रोडक्ट के लिए 'बैक इन स्टॉक' का विकल्प मिल सकता है।",
    },
    links: sameLinks([{ label: "Search the store", href: "/search" }]),
  },
  {
    id: "track",
    keywords: ["track", "tracking", "order status", "kaha hai", "order kahan", "mera order", "where is my order", "ट्रैक", "ट्रैकिंग", "ऑर्डर कहाँ", "ऑर्डर की स्थिति"],
    answer: {
      en: "To check your order status, enter your order number and email or phone on the Track page. For your safety, the status is not shown in this chat.",
      hi: "ऑर्डर की स्थिति जानने के लिए ट्रैक पेज पर ऑर्डर नंबर और ईमेल या फ़ोन डालें। आपकी सुरक्षा के लिए स्थिति इस चैट में नहीं दिखाई जाती।",
    },
    links: sameLinks([{ label: "Track an order", href: "/track" }]),
  },
  {
    id: "account",
    keywords: ["login", "verify", "verification", "otp", "account", "password", "sign in", "लॉगिन", "वेरिफ़िकेशन", "वेरिफिकेशन", "अकाउंट", "पासवर्ड"],
    answer: {
      en: "If you have trouble logging in or verifying, check your email first. If it still does not work, contact our support team.",
      hi: "लॉगिन या वेरिफिकेशन में दिक्कत हो, तो पहले अपना ईमेल जाँचें। फिर भी समस्या हो, तो सपोर्ट टीम से संपर्क करें।",
    },
    links: sameLinks([
      { label: "My account", href: "/account" },
      { label: "Contact JEEVA", href: "/contact" },
    ]),
  },
  {
    id: "contact",
    keywords: ["contact", "call", "phone", "number", "email", "support", "help", "madad", "baat", "talk", "संपर्क", "कॉल", "नंबर", "मदद", "बात"],
    answer: {
      en: `To talk to our team, call ${SUPPORT_PHONE} or email ${SUPPORT_EMAIL}.`,
      hi: `हमारी टीम से बात करने के लिए ${SUPPORT_PHONE} पर कॉल करें, या ${SUPPORT_EMAIL} पर ईमेल भेजें।`,
    },
    links: sameLinks([{ label: "Contact JEEVA", href: "/contact" }]),
  },
  {
    id: "coupon",
    keywords: ["coupon", "promo", "discount", "offer", "voucher", "कूपन", "छूट", "ऑफर", "ऑफ़र"],
    answer: {
      en: "To apply a coupon code, use the coupon field at checkout. If a code does not work, ask our support team.",
      hi: "चेकआउट पर कूपन कोड लगाने के लिए कूपन वाला फ़ील्ड इस्तेमाल करें। कोड काम न करे, तो सपोर्ट टीम से पूछें।",
    },
    links: sameLinks([
      { label: "Shopping bag", href: "/cart" },
      { label: "Sale", href: "/sale" },
    ]),
  },
  {
    id: "sell",
    keywords: ["sell", "seller", "becho", "vendor", "brand banana", "बेचना", "सेलर", "विक्रेता"],
    answer: {
      en: "You can apply to sell your products on JEEVA as a seller.",
      hi: "JEEVA पर सेलर के रूप में अपने प्रोडक्ट बेचने के लिए आवेदन कर सकते हैं।",
    },
    links: sameLinks([{ label: "Sell on JEEVA", href: "/sell" }]),
  },
  {
    id: "about",
    keywords: ["jeeva", "about", "story", "kahani", "brand", "who are you", "जीवा", "कहानी", "ब्रांड"],
    answer: {
      en: "JEEVA is a considered lifestyle store, bringing carefully chosen pieces.",
      hi: "JEEVA एक सोच-समझकर चुनी गई लाइफ़स्टाइल स्टोर है, जो चुनी हुई चीज़ें लाती है।",
    },
    links: sameLinks([{ label: "Our story", href: "/about" }]),
  },
];

export const FALLBACK_ANSWER: Record<ChatLanguage, string> = {
  en: "Sorry, I did not quite understand that. You can talk to our team directly.",
  hi: "माफ़ कीजिए, ये सवाल मुझे ठीक से समझ नहीं आया। आप सीधे हमारी टीम से बात कर सकते हैं।",
};

export const FALLBACK_LINKS: FaqLink[] = [
  { label: "Contact JEEVA", href: "/contact" },
  { label: "Shipping policy", href: "/policies/shipping-policy" },
  { label: "Returns & refunds", href: "/policies/return-refund-policy" },
];

/** Small edit distance, used to forgive one-letter typos in longer words. */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min((row[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, previous + cost);
      previous = current;
    }
  }
  return row[b.length] ?? 0;
}

/** True when a keyword appears in the question, allowing one typo in words of five letters or more. */
function keywordHits(question: string, keyword: string): boolean {
  const key = keyword.toLowerCase();
  if (key.includes(" ")) return question.includes(key);
  if (question.includes(key)) return true;
  if (key.length < 5) return false;
  return question.split(/[\s?.,!]+/).some((word) => word.length >= 5 && editDistance(word, key) <= 1);
}

/** Picks the FAQ entry that matches the most keywords, tolerating small typos. Null when nothing matches. */
export function matchFaq(question: string): FaqEntry | null {
  const text = question.toLowerCase();
  let best: FaqEntry | null = null;
  let bestScore = 0;
  for (const entry of FAQ_ENTRIES) {
    if (entry.id === "greeting") continue;
    const score = entry.keywords.reduce((total, keyword) => total + (keywordHits(text, keyword) ? 1 : 0), 0);
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  if (best) return best;
  // Greetings are only used when nothing else matched.
  const greeting = FAQ_ENTRIES.find((entry) => entry.id === "greeting");
  return greeting && greeting.keywords.some((keyword) => keywordHits(text, keyword)) ? greeting : null;
}

/** Topics the bot suggests after an answer, so a customer can keep the conversation going. */
export const RELATED_TOPICS: Record<string, string[]> = {
  shipping: ["track", "returns", "contact"],
  returns: ["refund", "shipping", "contact"],
  refund: ["returns", "payment", "contact"],
  payment: ["coupon", "refund", "contact"],
  size: ["stock", "shipping"],
  stock: ["size", "shipping"],
  track: ["shipping", "account", "contact"],
  account: ["track", "contact"],
  contact: ["track", "returns"],
  coupon: ["payment", "sell"],
  sell: ["about", "contact"],
  about: ["sell", "contact"],
  greeting: ["shipping", "returns", "track", "size"],
};
