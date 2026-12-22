"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/cookie-consent";

const VISITOR_KEY = "jeeva-visitor";
const SESSION_KEY = "jeeva-visit-session";
const HEARTBEAT_MS = 30000;

function visitorId(): string {
  let id = window.localStorage.getItem(VISITOR_KEY);
  if (!id || id.length < 8) {
    id = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, id);
  }
  // The checkout route reads this cookie to mark the visit as converted when an order is placed.
  document.cookie = `jeeva_visitor=${id}; path=/; max-age=31536000; samesite=lax`;
  return id;
}

/** Counts storefront visits (no personal data). Heartbeats keep the time-on-site measure accurate. */
export function VisitorTracker() {
  const pathname = usePathname();
  const sessionRef = useRef<string | null>(null);
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    const send = async () => {
      // Nothing is tracked until the visitor accepts.
      if (readConsent() !== "accepted") return;
      if (document.visibilityState !== "visible") return;
      try {
        const id = visitorId();
        const response = await fetch("/api/track/visit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({ visitorId: id, sessionId: sessionRef.current ?? window.sessionStorage.getItem(SESSION_KEY) ?? undefined, path: pathRef.current, referrer: document.referrer || undefined, utmSource: new URLSearchParams(window.location.search).get("utm_source") || undefined }),
        });
        const data = (await response.json().catch(() => null)) as { sessionId?: string } | null;
        if (data?.sessionId && !cancelled) {
          sessionRef.current = data.sessionId;
          window.sessionStorage.setItem(SESSION_KEY, data.sessionId);
        }
      } catch {
        // Tracking is best-effort and must never affect shopping.
      }
    };
    void send();
    const timer = window.setInterval(send, HEARTBEAT_MS);
    const onConsent = () => { void send(); };
    window.addEventListener(CONSENT_CHANGED_EVENT, onConsent);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(CONSENT_CHANGED_EVENT, onConsent);
    };
  }, [pathname]);

  return null;
}
