import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Container } from "@/components/ui/Container";
import { defaultPolicy, isPolicySlug, POLICY_SLUGS } from "@/lib/policies";
import { absoluteUrl } from "@/lib/seo";

export const revalidate = 300;

export function generateStaticParams() {
  return POLICY_SLUGS.map((slug) => ({ slug }));
}

async function loadPolicy(slug: string) {
  if (!isPolicySlug(slug)) return null;
  const saved = await db.cmsPage.findUnique({ where: { slug } }).catch(() => null);
  const fallback = defaultPolicy(slug);
  return { title: saved?.title || fallback.title, body: saved?.body || fallback.body, updatedAt: saved?.updatedAt ?? null };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const policy = await loadPolicy(slug);
  if (!policy) return { title: "Not found" };
  return { title: policy.title, alternates: { canonical: absoluteUrl(`/policies/${slug}`) } };
}

/** Minimal, XSS-safe renderer: "## heading", "- bullet", "1. step", paragraphs. No HTML is interpreted. */
function renderBody(body: string) {
  const blocks = body.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return blocks.map((block, index) => {
    const lines = block.split("\n").filter(Boolean);
    if (lines[0]?.startsWith("## ")) {
      const [heading, ...rest] = lines;
      return (
        <section key={index} className="mt-8">
          <h2 className="font-display text-2xl">{heading!.slice(3)}</h2>
          {rest.length > 0 && renderBody(rest.join("\n"))}
        </section>
      );
    }
    if (lines.every((line) => line.startsWith("- "))) {
      return <ul key={index} className="mt-3 list-disc space-y-1 pl-5 text-sm leading-7 text-onyx/75">{lines.map((line, i) => <li key={i}>{line.slice(2)}</li>)}</ul>;
    }
    if (lines.every((line) => /^\d+\.\s/.test(line))) {
      return <ol key={index} className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-7 text-onyx/75">{lines.map((line, i) => <li key={i}>{line.replace(/^\d+\.\s/, "")}</li>)}</ol>;
    }
    return <p key={index} className="mt-3 text-sm leading-7 text-onyx/75">{lines.join(" ")}</p>;
  });
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const policy = await loadPolicy(slug);
  if (!policy) notFound();
  return (
    <main className="bg-ivory py-16 sm:py-24">
      <Container>
        <article className="mx-auto max-w-3xl">
          <p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">JEEVA policies</p>
          <h1 className="mt-3 font-display text-4xl sm:text-5xl">{policy.title}</h1>
          {policy.updatedAt && <p className="mt-3 text-xs text-onyx/50">Last updated {new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(policy.updatedAt)}</p>}
          <div className="mt-6">{renderBody(policy.body)}</div>
        </article>
      </Container>
    </main>
  );
}
