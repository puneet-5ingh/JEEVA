import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { defaultShareImages, defaultTwitterImages } from "@/lib/share-image";

const description = "How JEEVA works: from seller registration and verification to your order's delivery, returns and seller settlement.";

export const metadata: Metadata = {
  title: "How JEEVA works",
  description,
  openGraph: { type: "website", title: "How JEEVA works", description, url: "/how-it-works", images: defaultShareImages },
  twitter: { card: "summary_large_image", title: "How JEEVA works", description, images: defaultTwitterImages },
};

type Step = { title: string; note: string; tone?: "check" | "live" };

const SELLER_STEPS: Step[] = [
  { title: "Seller registration", note: "Business and contact details" },
  { title: "Documents & KYC", note: "PAN, GST, address and bank proof" },
  { title: "JEEVA verification", note: "Our team checks every detail", tone: "check" },
  { title: "Seller account active", note: "The seller panel opens" },
  { title: "Add products & stock", note: "Photos, sizes, price and stock" },
  { title: "Product quality review", note: "Every listing is checked", tone: "check" },
  { title: "Live on JEEVA", note: "Now visible to customers", tone: "live" },
];

const ORDER_STEPS: Step[] = [
  { title: "You choose a product", note: "Browse and pick your size" },
  { title: "Bag & checkout", note: "Address and delivery option" },
  { title: "Payment confirmed", note: "Online or cash on delivery" },
  { title: "JEEVA order system", note: "Your order is recorded safely" },
  { title: "Sent to the seller", note: "It reaches the seller's panel" },
  { title: "Seller accepts", note: "Within 24 hours" },
  { title: "Packed with care", note: "Ready for pickup" },
  { title: "Courier pickup booked", note: "Through our delivery partner" },
  { title: "Picked up", note: "Your parcel is on its way" },
  { title: "In transit", note: "Track it any time" },
  { title: "Out for delivery", note: "Arriving today" },
  { title: "Delivered", note: "Order complete", tone: "live" },
];

const AFTER_STEPS: Step[] = [
  { title: "Return window", note: "Return or exchange if eligible" },
  { title: "Seller settlement", note: "Paid to the seller as per policy" },
];

const CONTROL = [
  { title: "Seller KYC & approval", icon: "✓" },
  { title: "Product moderation", icon: "◇" },
  { title: "Order monitoring", icon: "◎" },
  { title: "Payments & refunds", icon: "₹" },
  { title: "Returns & disputes", icon: "↺" },
  { title: "Seller settlements", icon: "⚖" },
  { title: "Customer support", icon: "✉" },
];

function StepCard({ step, index }: { step: Step; index: number }) {
  const ring =
    step.tone === "live"
      ? "border-[#D4AF72] bg-[#D4AF72] text-[#090909]"
      : step.tone === "check"
        ? "border-[#D4AF72] bg-transparent text-[#E7C990] rotate-45"
        : "border-[#D4AF72]/60 bg-[#090909] text-[#E7C990]";
  return (
    <li className="group relative flex flex-col border border-[#D4AF72]/15 bg-gradient-to-b from-[#16140F] to-[#0D0C0A] p-5 transition duration-500 hover:-translate-y-1 hover:border-[#D4AF72]/50 hover:shadow-[0_24px_50px_-30px_rgba(212,175,114,0.6)]">
      <span className={`flex h-9 w-9 items-center justify-center border text-xs font-semibold ${step.tone === "check" ? "" : "rounded-full"} ${ring}`}>
        <span className={step.tone === "check" ? "-rotate-45" : ""}>{step.tone === "live" ? "✓" : index + 1}</span>
      </span>
      <p className="mt-4 text-[13px] font-medium leading-5 text-ivory">{step.title}</p>
      <p className="mt-1 text-[11px] leading-5 text-ivory/50">{step.note}</p>
    </li>
  );
}

function Branch({ title, note, back }: { title: string; note: string; back?: string }) {
  return (
    <div className="flex items-start gap-3 border border-[#B5524A]/35 bg-[#1A0F0D] px-4 py-3">
      <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#B5524A] text-[11px] font-bold text-ivory">!</span>
      <div>
        <p className="text-xs font-semibold text-[#F1C7BF]">{title}</p>
        <p className="mt-0.5 text-[11px] leading-5 text-ivory/55">{note}</p>
        {back && <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-[#E7C990]">↺ {back}</p>}
      </div>
    </div>
  );
}

function SectionHead({ letter, title, lead }: { letter: string; title: string; lead: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D4AF72] font-display text-lg text-[#E7C990]">{letter}</span>
        <h2 className="font-display text-3xl text-ivory sm:text-4xl">{title}</h2>
      </div>
      <p className="max-w-md text-sm leading-6 text-ivory/55">{lead}</p>
    </div>
  );
}

export default function HowItWorksPage() {
  return (
    <main id="main-content" className="bg-onyx text-ivory">
      <section className="relative overflow-hidden border-b border-[#D4AF72]/15 py-20 text-center sm:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(212,175,114,0.16),transparent_60%)]" />
        <Container className="relative">
          <p className="text-[9px] uppercase tracking-[0.4em] text-[#D4AF72]">The JEEVA marketplace</p>
          <h1 className="mx-auto mt-5 max-w-3xl font-display text-4xl leading-tight sm:text-6xl">
            <span className="jeeva-logo-foil">How JEEVA works</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-ivory/60">
            From a seller&apos;s first application to the parcel at your door, every step is checked by our team. Here is the complete journey, end to end.
          </p>
          <nav aria-label="Sections" className="mt-10 flex flex-wrap justify-center gap-3 text-[10px] uppercase tracking-[0.2em]">
            <a href="#sellers" className="rounded-full border border-[#D4AF72]/40 px-5 py-2.5 text-[#E7C990] transition hover:bg-[#D4AF72]/10">A · For sellers</a>
            <a href="#orders" className="rounded-full border border-[#D4AF72]/40 px-5 py-2.5 text-[#E7C990] transition hover:bg-[#D4AF72]/10">B · Your order</a>
            <a href="#control" className="rounded-full border border-[#D4AF72]/40 px-5 py-2.5 text-[#E7C990] transition hover:bg-[#D4AF72]/10">JEEVA control</a>
          </nav>
        </Container>
      </section>

      <section id="sellers" className="scroll-mt-28 py-16 sm:py-20">
        <Container>
          <SectionHead letter="A" title="Seller registration & approval" lead="Only verified sellers can sell on JEEVA, and every product is reviewed before it goes live." />
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {SELLER_STEPS.map((step, index) => <StepCard key={step.title} step={step} index={index} />)}
          </ol>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <Branch title="More documents required" note="The seller is told exactly what to fix and uploads it again." back="Back to JEEVA verification" />
            <Branch title="Product needs changes" note="The seller gets the reason with the update and corrects the listing." back="Back to product review" />
          </div>
          <div className="mt-8">
            <Link href="/sell" className="inline-block rounded-full bg-[#D4AF72] px-7 py-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#090909] transition hover:bg-[#E7C990]">Become a seller →</Link>
          </div>
        </Container>
      </section>

      <section id="orders" className="scroll-mt-28 border-t border-[#D4AF72]/10 py-16 sm:py-20">
        <Container>
          <SectionHead letter="B" title="Your order & delivery" lead="Twelve steps from the moment you choose a product to the moment it reaches you. You can follow each one in My orders." />
          <ol className="mt-10 grid gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {ORDER_STEPS.map((step, index) => <StepCard key={step.title} step={step} index={index} />)}
          </ol>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <Branch title="Payment failed" note="The order is not confirmed. You can complete the payment from My orders while your items are held." back="Retry payment" />
            <Branch title="Pickup or delivery failed" note="Our operations and support team takes over and arranges the next attempt." back="Back in transit" />
          </div>
          <p className="mt-10 text-[10px] uppercase tracking-[0.3em] text-[#D4AF72]">After delivery</p>
          <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
            {AFTER_STEPS.map((step, index) => <StepCard key={step.title} step={step} index={12 + index} />)}
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/categories" className="inline-block rounded-full bg-[#D4AF72] px-7 py-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#090909] transition hover:bg-[#E7C990]">Start shopping →</Link>
            <Link href="/track" className="inline-block rounded-full border border-[#D4AF72]/50 px-7 py-3 text-[10px] uppercase tracking-[0.2em] text-[#E7C990] transition hover:bg-[#D4AF72]/10">Track an order</Link>
          </div>
        </Container>
      </section>

      <section id="control" className="scroll-mt-28 border-t border-[#D4AF72]/10 py-16 sm:py-20">
        <Container>
          <SectionHead letter="✦" title="JEEVA operations control" lead="Behind every order, our team watches over sellers, products, money and support." />
          <ul className="mt-10 grid gap-px overflow-hidden border border-[#D4AF72]/15 bg-[#D4AF72]/15 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {CONTROL.map((item) => (
              <li key={item.title} className="flex items-center gap-3 bg-[#0D0C0A] px-5 py-6">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4AF72]/50 text-[#E7C990]">{item.icon}</span>
                <span className="text-[13px] leading-5 text-ivory/85">{item.title}</span>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </main>
  );
}
