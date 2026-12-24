"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ADMIN_LIVE_EVENT } from "@/lib/admin-live";

// Every 60 seconds the server data of the open admin page is refreshed in place (no browser reload,
// no state reset), and list pages that subscribe via useAdminLive re-fetch their own data.
// It waits while the owner is working: a field has focus, a popup is open, a text box has text,
// or a checkbox was changed and not saved.
const INTERVAL_MS = 60000;

function ownerIsWorking(): boolean {
  if (document.visibilityState !== "visible") return true;
  const active = document.activeElement;
  if (active instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable)) return true;
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true;
  const fields = Array.from(document.querySelectorAll<HTMLElement>("#admin-content input, #admin-content textarea, #admin-content select"));
  return fields.some((field) => {
    if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) return field.checked !== field.defaultChecked;
    if (field instanceof HTMLInputElement && ["button", "submit", "reset", "file", "range", "color", "hidden"].includes(field.type)) return false;
    if (field instanceof HTMLSelectElement) return false;
    return (field as HTMLInputElement | HTMLTextAreaElement).value.trim().length > 0;
  });
}

export default function AdminLiveRefresh({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (ownerIsWorking()) return;
      // The dashboard refreshes only the sections on screen (see DashboardRefresh).
      if (pathname === "/admin") window.dispatchEvent(new Event("jeeva:dashboard-refresh"));
      else router.refresh();
      window.dispatchEvent(new Event(ADMIN_LIVE_EVENT));
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [router, pathname]);

  return <>{children}</>;
}
