"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CONSENT_OPEN_EVENT, readConsent, writeConsent } from "@/lib/cookie-consent";

/** Asks for consent before anonymous visit analytics starts. Shown until the visitor chooses. */
export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (readConsent() === null) setVisible(true);
    const open = () => { setLeaving(false); setVisible(true); };
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, open);
  }, []);

  if (!visible) return null;

  function choose(choice: "accepted" | "declined") {
    writeConsent(choice);
    setLeaving(true);
    window.setTimeout(() => setVisible(false), 400);
  }

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="jeeva-consent-title"
      className={`fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-2xl transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:mx-0 ${leaving ? "translate-y-6 opacity-0" : "animate-[jeeva-consent-in_.8s_cubic-bezier(0.22,1,0.36,1)_both]"}`}
    >
      <div className="relative overflow-hidden border border-gold/45 bg-gradient-to-br from-[#1a1712]/95 via-[#0b0a09]/95 to-[#16130e]/95 p-[clamp(1rem,2vw,1.5rem)] shadow-[0_40px_90px_-24px_rgba(0,0,0,.95),0_0_0_1px_rgba(212,175,114,.06)] backdrop-blur-md">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-gold/[0.06] to-transparent animate-[jeeva-hint-shine_6s_ease-in-out_infinite]" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4 sm:max-w-[60%]">
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center border border-gold/60 font-serif text-lg text-gold shadow-[inset_0_0_18px_rgba(212,175,114,.18)]">J</span>
            <div>
              <p className="text-[9px] uppercase tracking-[0.28em] text-gold">Your privacy</p>
              <h2 id="jeeva-consent-title" className="mt-1 font-serif text-xl font-light leading-tight text-ivory sm:text-2xl">A considered approach to cookies</h2>
              <p className="mt-2 text-[13px] leading-6 text-ivory/65">
                We use anonymous visit insights to refine your experience. No name, email or address is stored.{" "}
                <Link href="/policies/privacy-policy" className="text-gold underline decoration-gold/50 underline-offset-4 transition hover:decoration-gold">Read our privacy policy</Link>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:ml-auto sm:flex-row">
            <button type="button" onClick={() => choose("declined")} className="border border-white/20 px-5 py-3 text-[10px] uppercase tracking-[0.22em] text-ivory/70 transition duration-500 hover:border-gold/60 hover:text-gold">
              Decline
            </button>
            <button type="button" onClick={() => choose("accepted")} className="group relative overflow-hidden border border-gold bg-gradient-to-b from-[#e3c48a] to-gold px-6 py-3 text-[10px] font-medium uppercase tracking-[0.22em] text-[#0b0a09] shadow-[0_14px_30px_-12px_rgba(212,175,114,.6)] transition duration-500 hover:shadow-[0_18px_40px_-10px_rgba(212,175,114,.8)]">
              <span className="relative z-10">Accept</span>
              <span aria-hidden="true" className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
