import { db } from "@/lib/db";

/** Owner-managed FAQs for the Help page. Renders nothing when none are published. */
export default async function HelpFaqs() {
  const faqs = await db.faq.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { question: "asc" }], take: 100 }).catch(() => []);
  if (!faqs.length) return null;
  return (
    <section className="mx-auto max-w-4xl px-5 pb-16" aria-labelledby="help-faqs">
      <h2 id="help-faqs" className="font-display text-3xl">Frequently asked questions</h2>
      <div className="mt-6 divide-y divide-onyx/10 border-y border-onyx/10">
        {faqs.map((faq) => (
          <details key={faq.id} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium">{faq.question}<span className="text-gold-deep group-open:rotate-45" aria-hidden="true">+</span></summary>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-neutral-600">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
