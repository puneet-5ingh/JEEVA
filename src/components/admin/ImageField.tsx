"use client";

import { useState } from "react";
import { ghostBtn, inputCls, labelCls, uploadImage } from "@/components/admin/admin-ui";

/** Image upload (Cloudinary) with a paste-a-link fallback and a preview. */
export default function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div>
      <p className={labelCls}>{label}</p>
      <div className="mt-2 flex items-center gap-3">
        {value ? <img src={value} alt="" className="h-16 w-24 border border-black/10 object-cover" /> : <span className="flex h-16 w-24 items-center justify-center border border-dashed border-black/20 text-[10px] text-[#8A8A8A]">No image</span>}
        <label className={`${ghostBtn} cursor-pointer`}>{busy ? "Uploading…" : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); setError(""); const r = await uploadImage(f); setBusy(false); if (r.url) onChange(r.url); else setError(r.error ?? "Upload failed."); }} /></label>
        {value && <button type="button" className="text-xs text-red-800" onClick={() => onChange("")}>Remove</button>}
      </div>
      <input className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} placeholder="or paste an https image link" />
      {error && <p className="mt-1 text-xs text-red-800">{error}</p>}
    </div>
  );
}
