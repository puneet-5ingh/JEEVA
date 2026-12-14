import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { Reveal } from "@/components/ui/Reveal";

export const metadata: Metadata = { title: "Design system", robots: { index: false } };

const swatches = [
  ["Onyx", "#090909", "bg-onyx text-ivory"],
  ["Charcoal", "#171717", "bg-charcoal text-ivory"],
  ["Champagne Gold", "#D4AF72", "bg-gold text-onyx"],
  ["Ivory", "#F8F6F1", "bg-ivory text-onyx ring-1 ring-onyx/10"],
  ["Mist", "#A5A5A5", "bg-mist text-onyx"],
];

export default function DesignSystemPage() {
  // Internal reference page: never exposed on the production storefront.
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="py-16">
      <Container className="space-y-16">
        <header>
          <p className="text-xs uppercase tracking-luxe text-gold-deep">Internal reference</p>
          <h1 className="mt-3 font-display text-5xl">Design system</h1>
        </header>

        <section>
          <h2 className="font-display text-3xl">Colour</h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-5">
            {swatches.map(([name, hex, cls]) => (
              <li key={hex} className={`${cls} flex h-28 flex-col justify-end p-4 text-xs`}>
                <span className="font-medium">{name}</span>
                <span className="opacity-70">{hex}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="font-display text-3xl">Type</h2>
          <p className="mt-6 font-display text-6xl">Cormorant Garamond display</p>
          <p className="mt-3 text-lg">Jost for interface and body text, set with generous spacing.</p>
          <p className="mt-3 text-xs uppercase tracking-luxe text-mist">Small caps label · tracking 0.22em</p>
        </section>

        <section className="bg-onyx p-8">
          <h2 className="font-display text-3xl text-ivory">Buttons and badges</h2>
          <div className="mt-6 flex flex-wrap gap-4">
            <Button>Add to bag</Button>
            <Button variant="outline">Quick view</Button>
            <Button variant="ghost">Learn more</Button>
            <ButtonLink href="/" variant="dark" className="ring-1 ring-gold/40">Home</ButtonLink>
            <Button disabled>Sold out</Button>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Badge>Best seller</Badge>
            <Badge tone="dark">Trending</Badge>
            <Badge tone="light">-20%</Badge>
          </div>
        </section>

        <section>
          <h2 className="font-display text-3xl">Loading and motion</h2>
          <div className="mt-6 grid grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i}>
                <Skeleton className="aspect-[4/5] w-full" />
                <Skeleton className="mt-3 h-3 w-2/3" />
                <Skeleton className="mt-2 h-3 w-1/3" />
              </div>
            ))}
          </div>
          <Reveal className="mt-8 border border-gold p-6">Scroll-reveal container (fades up once, respects reduced motion).</Reveal>
        </section>
      </Container>
    </main>
  );
}
