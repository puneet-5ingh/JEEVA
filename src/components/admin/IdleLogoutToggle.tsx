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
    <div className="flex items-center gap-3 border border-[#0A0A0A]/30 bg-[#FFFFFF] px-4 py-3">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Auto sign-out</p>
        <p className="mt-1 text-xs text-[#5C5C5C]">{enabled ? "On · after 15 min of inactivity" : "Off · stays signed in"}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Automatic sign-out after inactivity"
        onClick={() => writeIdleLogoutEnabled(!enabled)}
        className={`relative h-6 w-11 shrink-0 border transition ${enabled ? "border-[#0A0A0A] bg-[#0A0A0A]" : "border-black/20 bg-transparent"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 bg-[#EFEFEF] transition-all ${enabled ? "left-6" : "left-0.5 bg-[#E6E6E6]"}`} />
      </button>
    </div>
  );
}
