"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export const IDLE_PREF_KEY = "jeeva-admin-idle-logout";
export const IDLE_PREF_EVENT = "jeeva-admin-idle-pref";

/** Auto sign-out is on by default; the owner can switch it off from the dashboard (this browser only). */
export function readIdleLogoutEnabled(): boolean {
  try {
    return window.localStorage.getItem(IDLE_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeIdleLogoutEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(IDLE_PREF_KEY, enabled ? "on" : "off");
  } catch {
    // Storage may be blocked; the change then lasts for this page only.
  }
  window.dispatchEvent(new Event(IDLE_PREF_EVENT));
}

const IDLE_MS = 15 * 60 * 1000;
const WARN_MS = 14 * 60 * 1000;
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "wheel"] as const;

/**
 * Signs an admin out after 15 minutes without mouse, keyboard, scroll or touch activity.
 * A warning appears one minute before, and any activity keeps the session open.
 */
export default function IdleLogout() {
  const router = useRouter();
  const [warning, setWarning] = useState(false);
  const warnTimer = useRef<number | null>(null);
  const logoutTimer = useRef<number | null>(null);
  const lastReset = useRef(0);
  const [enabled, setEnabled] = useState(true);

  // Read the saved choice after mount (localStorage is not available during server rendering).
  useEffect(() => {
    const sync = () => setEnabled(readIdleLogoutEnabled());
    sync();
    window.addEventListener(IDLE_PREF_EVENT, sync);
    return () => window.removeEventListener(IDLE_PREF_EVENT, sync);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/admin/auth/logout", { method: "POST", credentials: "same-origin", cache: "no-store" });
    } catch {
      // Even if the request fails, leave the admin area.
    }
    router.replace("/admin/login?reason=idle");
  }, [router]);

  const schedule = useCallback(() => {
    if (warnTimer.current) window.clearTimeout(warnTimer.current);
    if (logoutTimer.current) window.clearTimeout(logoutTimer.current);
    setWarning(false);
    warnTimer.current = window.setTimeout(() => setWarning(true), WARN_MS);
    logoutTimer.current = window.setTimeout(() => { void signOut(); }, IDLE_MS);
  }, [signOut]);

  useEffect(() => {
    if (!enabled) {
      if (warnTimer.current) window.clearTimeout(warnTimer.current);
      if (logoutTimer.current) window.clearTimeout(logoutTimer.current);
      setWarning(false);
      return;
    }
    const onActivity = () => {
      // Throttle: real activity is rarely more than once every few seconds, so this keeps the handler cheap.
      const now = Date.now();
      if (now - lastReset.current < 5000) return;
      lastReset.current = now;
      schedule();
    };
    schedule();
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));
    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity));
      if (warnTimer.current) window.clearTimeout(warnTimer.current);
      if (logoutTimer.current) window.clearTimeout(logoutTimer.current);
    };
  }, [schedule, enabled]);

  if (!enabled || !warning) return null;

  return (
    <div role="alertdialog" aria-live="assertive" aria-label="Session about to expire" className="fixed inset-x-4 bottom-4 z-[80] mx-auto flex max-w-md flex-col gap-3 border border-[#0A0A0A]/60 bg-[#FFFFFF] p-5 text-[#0A0A0A] shadow-2xl sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">You have been inactive for a while. You will be signed out in one minute to keep the admin area secure.</p>
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={schedule} className="border border-[#0A0A0A] bg-[#0A0A0A] px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-[#FFFFFF]">Stay signed in</button>
        <button type="button" onClick={() => { void signOut(); }} className="border border-black/20 px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]/80">Sign out</button>
      </div>
    </div>
  );
}
