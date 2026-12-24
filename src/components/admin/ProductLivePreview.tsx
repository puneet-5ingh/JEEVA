"use client";

import { useEffect, useRef, useState } from "react";
import { PREVIEW_MESSAGE, PREVIEW_READY, type ProductPreviewData } from "@/lib/product-preview";

type Device = "phone" | "desktop";
const DEVICES: Record<Device, { width: number; label: string }> = {
  phone: { width: 390, label: "Phone" },
  desktop: { width: 1366, label: "Desktop" },
};
const STORAGE_KEY = "jeeva:live-preview";
/** Any button can open the panel by sending this event (used by the preview card in the form). */
export const OPEN_LIVE_PREVIEW_EVENT = "jeeva:open-live-preview";

/**
 * Live preview of the product page beside the product form. The real storefront page runs in a frame
 * (/product-preview) and receives what is typed, so phone and desktop layouts look exactly as shoppers see them.
 */
export default function ProductLivePreview({ data }: { data: ProductPreviewData }) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [device, setDevice] = useState<Device>("phone");
  const [box, setBox] = useState({ width: 0, height: 0 });
  const frame = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const latest = useRef(data);
  useEffect(() => { latest.current = data; }, [data]);

  // Open by default on wide screens; afterwards remember the owner's choice on this device.
  useEffect(() => {
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(STORAGE_KEY); } catch { /* storage unavailable */ }
    setOpen(saved ? saved === "open" : window.matchMedia("(min-width: 1536px)").matches);
    const openPanel = () => {
      setOpen(true);
      try { window.localStorage.setItem(STORAGE_KEY, "open"); } catch { /* storage unavailable */ }
    };
    window.addEventListener(OPEN_LIVE_PREVIEW_EVENT, openPanel);
    return () => window.removeEventListener(OPEN_LIVE_PREVIEW_EVENT, openPanel);
  }, []);

  function remember(next: boolean) {
    setOpen(next);
    if (!next) setFull(false);
    try { window.localStorage.setItem(STORAGE_KEY, next ? "open" : "closed"); } catch { /* storage unavailable */ }
  }

  // The preview page says when it is ready; it then gets the form as it is now.
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== window.location.origin || !frame.current || event.source !== frame.current.contentWindow) return;
      if ((event.data as { type?: unknown } | null)?.type === PREVIEW_READY) {
        frame.current.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, data: latest.current }, window.location.origin);
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  // Every change in the form reaches the preview a moment later.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, data }, window.location.origin);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [data, open]);

  // Escape leaves full screen.
  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  useEffect(() => {
    const node = area.current;
    if (!open || !node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setBox({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => remember(true)}
        className="fixed bottom-6 right-6 z-[70] inline-flex items-center gap-2.5 rounded-full border border-[#0A0A0A]/50 bg-[#EFEFEF]/95 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0A0A0A] shadow-[0_20px_44px_-16px_rgba(0,0,0,.9)] backdrop-blur transition hover:-translate-y-0.5 hover:border-[#0A0A0A]"
      >
        <EyeIcon /> Live preview
      </button>
    );
  }

  const size = DEVICES[device];
  const scale = box.width > 0 ? Math.min(1, (box.width - (device === "phone" ? 16 : 0)) / size.width) : 0.5;
  const frameHeight = box.height > 0 ? Math.max(400, Math.floor((box.height - (device === "phone" ? 16 : 0)) / scale)) : 800;

  return (
    <div
      role="dialog"
      aria-label="Live product preview"
      className={`fixed z-[70] flex flex-col overflow-hidden border border-[#0A0A0A]/35 bg-[#EFEFEF] shadow-[0_40px_90px_-30px_rgba(0,0,0,.95)] ${full ? "inset-0" : "inset-0 sm:inset-auto sm:bottom-4 sm:right-4 sm:top-4 sm:w-[440px] sm:rounded-2xl"}`}
    >
      <div className="flex items-center gap-3 border-b border-[#0A0A0A]/25 px-4 py-3">
        <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#0A0A0A]">Live preview</p>
        <div className="ml-auto flex items-center gap-1 rounded-full border border-black/10 p-0.5" role="group" aria-label="Preview size">
          {(Object.keys(DEVICES) as Device[]).map((key) => (
            <button key={key} type="button" aria-pressed={device === key} onClick={() => setDevice(key)} className={`rounded-full px-3 py-1 text-[10px] uppercase tracking-[0.14em] transition ${device === key ? "bg-[#0A0A0A] text-[#FFFFFF]" : "text-[#5C5C5C] hover:text-[#0A0A0A]"}`}>{DEVICES[key].label}</button>
          ))}
        </div>
        <button type="button" onClick={() => setFull((value) => !value)} className="hidden h-8 w-8 place-items-center rounded-full border border-black/10 text-[#5C5C5C] hover:border-[#0A0A0A]/60 hover:text-[#0A0A0A] sm:grid" aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen (Esc)" : "Full screen"}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}</svg>
        </button>
        <button type="button" onClick={() => remember(false)} className="grid h-8 w-8 place-items-center rounded-full border border-black/10 text-lg leading-none text-[#5C5C5C] hover:border-[#0A0A0A]/60 hover:text-[#0A0A0A]" aria-label="Close live preview">×</button>
      </div>
      <div ref={area} className="relative flex flex-1 justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,#1d1912_0%,#0b0a09_70%)]">
        <div
          className={`relative shrink-0 overflow-hidden bg-[#0A0A0A] ${device === "phone" ? "mt-2 rounded-[1.75rem] ring-[6px] ring-[#D9D9D9]" : ""}`}
          style={{ width: Math.floor(size.width * scale), height: Math.floor(frameHeight * scale) }}
        >
          <iframe
            ref={frame}
            src="/product-preview"
            title="Product page preview"
            className="absolute left-0 top-0 origin-top-left border-0"
            style={{ width: size.width, height: frameHeight, transform: `scale(${scale})` }}
          />
        </div>
      </div>
      <p className="border-t border-[#0A0A0A]/20 px-4 py-2 text-[10px] leading-4 text-[#5C5C5C]">Updates as you type. Nothing is saved or shown to shoppers until you save the product.</p>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#0A0A0A]" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
