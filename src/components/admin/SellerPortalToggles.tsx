"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SellerPortalSettings } from "@/lib/seller-portal-settings";

function Switch({ label, hint, checked, disabled, onChange }: { label: string; hint: string; checked: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-6 border-b border-black/10 py-5 last:border-b-0">
      <span>
        <span className="block text-sm text-[#0A0A0A]">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-[#5C5C5C]">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? "bg-[#0A0A0A]" : "bg-black/15"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-[#FFFFFF] transition ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

export default function SellerPortalToggles({ initial }: { initial: SellerPortalSettings }) {
  const router = useRouter();
  const [settings, setSettings] = useState<SellerPortalSettings>(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(next: SellerPortalSettings) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/seller-portal-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    setBusy(false);
    if (!response.ok) {
      setMessage("Could not save. Please try again.");
      return;
    }
    setSettings(next);
    setMessage("Saved.");
    router.refresh();
  }

  return (
    <div>
      <Switch
        label="Seller portal (/seller)"
        hint="When off, linked sellers see a 'closed' notice instead of their dashboard. Nothing is deleted."
        checked={settings.portalEnabled}
        disabled={busy}
        onChange={(value) => void save({ ...settings, portalEnabled: value })}
      />
      <Switch
        label="New product submissions"
        hint="When off, sellers can still see their dashboard, but they cannot submit new products. Pending products stay in the approval queue."
        checked={settings.submissionsEnabled}
        disabled={busy}
        onChange={(value) => void save({ ...settings, submissionsEnabled: value })}
      />
      {message && <p className="mt-4 text-xs text-[#0A0A0A]">{message}</p>}
    </div>
  );
}
