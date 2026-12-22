"use client";

import { useRouter, usePathname } from "next/navigation";
import { useTransition, type FormEvent, type ReactNode } from "react";

/**
 * GET form that updates the current page in place. Submitting it navigates
 * on the client, so the storefront does not reload the whole document.
 */
export default function SoftGetForm({ action, className, role, children }: { action?: string; className?: string; role?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const target = action ?? pathname;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === "string" && value.trim() !== "") params.append(key, value.trim());
    });
    const query = params.toString();
    startTransition(() => router.push(query ? `${target}?${query}` : target, { scroll: false }));
  }

  return (
    <form method="get" action={target} onSubmit={onSubmit} className={className} role={role}>
      {children}
    </form>
  );
}
