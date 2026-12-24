import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import OpenChatButton from "@/components/store/OpenChatButton";
import { FAQ_ENTRIES, SAFETY_NOTE, SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/support-faq";

export const metadata: Metadata = {
  title: "Contact JEEVA",
  description: "Email, call, WhatsApp or chat with JEEVA about an order, delivery, returns, refunds, sizes or selling on JEEVA.",
};

// Questions shown on this page; each answer and its links come from the same FAQ the chat uses.
const FAQ_QUESTIONS: [id: string, question: string][] = [
  ["track", "Where is my order?"],
  ["shipping", "How long does delivery take?"],
  ["returns", "How do I return or exchange a piece?"],
  ["refund", "When will I get my refund?"],
  ["payment", "Which payment methods can I use?"],
  ["size", "How do I find my size?"],
  ["stock", "Will a sold-out piece come back?"],
  ["coupon", "How do I use a coupon or offer?"],
  ["account", "I can't sign in or verify my account."],
  ["sell", "How can I sell on JEEVA?"],
];

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const ICONS = {
  mail: icon("M3 6.5h18v11H3zM3.5 7l8.5 6.5L20.5 7"),
  phone: icon("M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z"),
  whatsapp: icon("M4 20l1.3-3.9A8 8 0 1 1 8 18.9L4 20Z"),
  chat: icon("M4.5 5.5h15v10h-8l-4.5 3.5v-3.5H4.5z"),
  truck: icon("M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7M6 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"),
  back: icon("M9 7 4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H12"),
  box: icon("M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9"),
  ticket: icon("M4 7.5h16v3a1.5 1.5 0 0 0 0 3v3H4v-3a1.5 1.5 0 0 0 0-3z"),
};

function ChannelCard({ label, value, note, icon: i, children }: { label: string; value: string; note: string; icon: ReactNode; children: ReactNode }) {
  return (
    <article className="group relative flex flex-col rounded-[20px] bg-white p-6 shadow-[0_1px_0_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-28px_rgba(0,0,0,0.45)]">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-[#0A0A0A] text-white">{i}</span>
      <p className="mt-5 text-[10px] uppercase tracking-[0.22em] text-[#8A8A8A]">{label}</p>
      <p className="mt-1.5 break-words font-display text-[22px] leading-tight text-[#0A0A0A]">{value}</p>
      <p className="mt-2 flex-1 text-[13px] leading-6 text-[#5C5C5C]">{note}</p>
      <div className="mt-5">{children}</div>
    </article>
  );
}

const action = "inline-flex h-10 items-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-[13px] font-medium text-white transition-colors duration-200 hover:bg-[#333333]";

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || SUPPORT_EMAIL;
  const whatsapp = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/[^0-9]/g, "");
  const phoneHref = `tel:${SUPPORT_PHONE.replace(/[^+0-9]/g, "")}`;
  const faqs = FAQ_QUESTIONS.flatMap(([id, question]) => {
    const entry = FAQ_ENTRIES.find((e) => e.id === id);
    return entry ? [{ id, question, answer: entry.answer.en, links: entry.links.en }] : [];
  });

  return (
    <main id="main-content" className="min-h-[65vh] bg-[#EFEFEF] pb-16">
      {/* Hero */}
      <section className="px-2 pt-6 sm:px-4">
        <div className="relative overflow-hidden rounded-[24px] bg-[#0A0A0A] px-6 py-14 text-center text-white sm:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_0%,rgba(255,255,255,0.14),transparent_70%)]" />
          <p className="relative text-[10px] uppercase tracking-[0.34em] text-white/60">Client care</p>
          <h1 className="relative mt-4 font-display text-[44px] leading-none sm:text-6xl">Contact JEEVA</h1>
          <p className="relative mx-auto mt-5 max-w-xl text-[14px] leading-7 text-white/70">An order, a size, a return or a question about a seller: tell us and we will help. Keep your order number handy for the quickest answer.</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-2">
            <a href={`mailto:${email}`} className="jeeva-liquid-dark inline-flex h-10 items-center rounded-full px-5 text-[13px] text-white">Email us</a>
            <a href={phoneHref} className="inline-flex h-10 items-center rounded-full bg-white px-5 text-[13px] font-medium text-[#0A0A0A]">Call {SUPPORT_PHONE}</a>
          </div>
        </div>
      </section>

      <Container className="pt-10">
        {/* Ways to reach us */}
        <h2 className="font-display text-3xl text-[#0A0A0A]">Ways to reach us</h2>
        <div className={`mt-5 grid gap-3 ${whatsapp ? "sm:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"}`}>
          <ChannelCard label="Email" value={email} note="Best for orders, returns and anything with photos. Add your order number in the subject." icon={ICONS.mail}>
            <a href={`mailto:${email}?subject=${encodeURIComponent("Order JV- : ")}`} className={action}>Write an email</a>
          </ChannelCard>
          <ChannelCard label="Phone" value={SUPPORT_PHONE} note="For something urgent about an order that is on its way." icon={ICONS.phone}>
            <a href={phoneHref} className={action}>Call now</a>
          </ChannelCard>
          {whatsapp && (
            <ChannelCard label="WhatsApp" value="Message us" note="Quick questions, delivery updates and size help." icon={ICONS.whatsapp}>
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={action}>Open WhatsApp</a>
            </ChannelCard>
          )}
          <ChannelCard label="Chat" value="Ask JEEVA" note="Instant answers on tracking, delivery, returns, refunds and sizes, in English or Hindi." icon={ICONS.chat}>
            <OpenChatButton className={action}>Start a chat</OpenChatButton>
          </ChannelCard>
        </div>

        {/* Quick help */}
        <h2 className="mt-14 font-display text-3xl text-[#0A0A0A]">Find it faster</h2>
        <p className="mt-2 text-[14px] text-[#5C5C5C]">Most answers are one tap away.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/track", title: "Track an order", text: "Order and shipment status with your order number and email.", i: ICONS.truck },
            { href: "/policies/return-refund-policy", title: "Returns & refunds", text: "What can be returned, how, and when the refund reaches you.", i: ICONS.back },
            { href: "/policies/shipping-policy", title: "Shipping & delivery", text: "Delivery areas, timelines and charges.", i: ICONS.box },
            { href: "/support", title: "My support requests", text: "Raise a request on an order and follow our replies.", i: ICONS.ticket },
          ].map((item) => (
            <Link key={item.href} href={item.href} className="group flex items-start gap-4 rounded-[18px] bg-white/70 p-5 ring-1 ring-black/[0.06] transition duration-200 hover:bg-white hover:ring-black/20">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5] text-[#0A0A0A] transition-colors duration-200 group-hover:bg-[#0A0A0A] group-hover:text-white">{item.i}</span>
              <span>
                <span className="block text-[15px] font-semibold text-[#0A0A0A]">{item.title} <span aria-hidden="true" className="inline-block transition-transform duration-200 group-hover:translate-x-0.5">→</span></span>
                <span className="mt-1 block text-[13px] leading-6 text-[#5C5C5C]">{item.text}</span>
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
          {/* FAQ */}
          <section aria-labelledby="contact-faq">
            <h2 id="contact-faq" className="font-display text-3xl text-[#0A0A0A]">Common questions</h2>
            <div className="mt-5 divide-y divide-black/10 rounded-[20px] bg-white px-5 ring-1 ring-black/[0.06] sm:px-7">
              {faqs.map((f) => (
                <details key={f.id} className="group py-1">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] font-medium text-[#0A0A0A] [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#F5F5F5] text-[15px] transition-transform duration-300 group-open:rotate-45">+</span>
                  </summary>
                  <div className="pb-5 pr-10">
                    <p className="text-[14px] leading-7 text-[#5C5C5C]">{f.answer}</p>
                    {f.links.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {f.links.map((l) => <Link key={l.href} href={l.href} className="jeeva-liquid-pill inline-flex h-9 items-center rounded-full px-4 text-[13px] text-[#0A0A0A] ring-1 ring-transparent transition hover:ring-[#0A0A0A]">{l.label}</Link>)}
                      </div>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>

          <aside className="space-y-3 lg:pt-[60px]">
            {/* What to include */}
            <section className="rounded-[20px] bg-white p-6 ring-1 ring-black/[0.06]">
              <h2 className="text-[15px] font-semibold text-[#0A0A0A]">When you write to us, include</h2>
              <ul className="mt-4 space-y-3 text-[13px] leading-6 text-[#5C5C5C]">
                {["Your order number (it starts with JV-)", "The email or phone number used for the order", "For a damaged or wrong item: clear photos of the item, the label and the parcel", "For a size question: your usual size and the piece you are looking at"].map((t) => (
                  <li key={t} className="flex gap-3"><span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0A0A0A]" />{t}</li>
                ))}
              </ul>
            </section>

            {/* Sellers */}
            <section className="rounded-[20px] bg-[#0A0A0A] p-6 text-white">
              <p className="text-[10px] uppercase tracking-[0.22em] text-white/55">For sellers</p>
              <h2 className="mt-2 font-display text-2xl">Sell on JEEVA</h2>
              <p className="mt-2 text-[13px] leading-6 text-white/70">Applying to sell, or already a seller and need help with listings, orders or payouts?</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/sell" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[13px] font-medium text-[#0A0A0A]">Start selling</Link>
                <Link href="/seller/help" className="jeeva-liquid-dark inline-flex h-9 items-center rounded-full px-4 text-[13px] text-white">Seller help</Link>
              </div>
            </section>

            {/* Safety */}
            <section className="flex gap-3 rounded-[20px] border border-alert/25 bg-alert-soft p-5">
              <span aria-hidden="true" className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-alert text-[13px] font-bold text-white">!</span>
              <div>
                <h2 className="text-[14px] font-semibold text-alert">Stay safe</h2>
                <p className="mt-1 text-[13px] leading-6 text-[#5C5C5C]">{SAFETY_NOTE.en}</p>
              </div>
            </section>
          </aside>
        </div>
      </Container>
    </main>
  );
}
