"use client";

import { useEffect, useState } from "react";
import { IDLE_PREF_EVENT, readIdleLogoutEnabled, writeIdleLogoutEnabled } from "@/components/admin/IdleLogout";

/** Dashboard switch for automatic sign-out after 15 minutes of inactivity. */
export default function IdleLogoutToggle() {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    const sync = () => setEnabled(readIdleLogoutEnabled());
    sync();
    window.addEventListener(IDLE_PREF_EVENT, sync);
    return () => window.removeEventListener(IDLE_PREF_EVENT, sync);
  }, []);

  return (
    <div className="flex items-center gap-3 border border-[#B99A68]/30 bg-[#111110] px-4 py-3">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Auto sign-out</p>
        <p className="mt-1 text-xs text-[#A7A198]">{enabled ? "On · after 15 min of inactivity" : "Off · stays signed in"}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Automatic sign-out after inactivity"
        onClick={() => writeIdleLogoutEnabled(!enabled)}
        className={`relative h-6 w-11 shrink-0 border transition ${enabled ? "border-[#D4AF72] bg-[#D4AF72]" : "border-white/20 bg-transparent"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 bg-[#090909] transition-all ${enabled ? "left-6" : "left-0.5 bg-[#A7A198]"}`} />
      </button>
    </div>
  );
}
