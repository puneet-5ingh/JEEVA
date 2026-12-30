import type { ReactNode } from "react";

/**
 * Shared header for owner/admin pages: one eyebrow, one title, optional
 * description and page-level actions. Keeps every admin page on the same rhythm.
 */
export default function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
  divider = true,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  divider?: boolean;
}) {
  return (
    <header className={`mb-8 flex flex-col gap-5 pb-6 sm:flex-row sm:items-end sm:justify-between ${divider ? "border-b border-[#B99A68]/20" : ""}`}>
      <div className="min-w-0">
        <p className="mb-2 text-[10px] uppercase tracking-[0.25em] text-[#B99A68]">{eyebrow}</p>
        <h1 className="font-display text-3xl sm:text-4xl">{title}</h1>
        {description && <div className="mt-3 max-w-3xl text-sm leading-6 text-[#A7A198]">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
