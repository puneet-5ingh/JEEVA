"use client";

import { useEffect, useState } from "react";

const DEFAULT_MESSAGES = ["Free shipping across India on orders above ₹2,999", "Discover the latest arrivals at JEEVA", "Thoughtfully curated. Made to be yours."];

export default function AnnouncementSettingsPage() {
  const [messagesText, setMessagesText] = useState(DEFAULT_MESSAGES.join("\n"));
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [previewPaused, setPreviewPaused] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/store-announcement", { cache: "no-store" })
      .then(async (response) => { if (!response.ok) throw new Error(response.status === 401 ? "Please sign in again." : "Could not load announcement settings."); return response.json(); })
      .then((data) => { if (!active) return; setEnabled(data.enabled !== false); setMessagesText(Array.isArray(data.messages) ? data.messages.join("\n") : DEFAULT_MESSAGES.join("\n")); })
      .catch((error) => { if (active) setNotice(error.message || "Could not load settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const messages = messagesText.split("\n").map((item) => item.trim()).filter(Boolean);
  const previewDuration = `${Math.max(18, Math.min(72, messages.reduce((total, message) => total + message.length, 0) * 0.22 + messages.length * 3))}s`;
  const save = async () => {
    setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/admin/store-announcement", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled, messages }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save announcement.");
      setMessagesText(data.messages.join("\n"));
      setNotice("Announcement settings saved. The storefront will show the updated text.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save announcement."); }
    finally { setSaving(false); }
  };

  return (
    <main className="min-h-screen bg-[#090909] px-5 py-8 text-[#F5F0E7] sm:px-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B99A68]">Storefront · Content</p>
        <h1 className="mt-3 font-serif text-3xl sm:text-4xl">Announcement bar</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#A9A196]">Manage the moving message strip shown above the store header. Add one announcement per line; messages rotate continuously.</p>
        <section className="mt-8 border border-[#B99A68]/25 bg-[#11110F] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><h2 className="text-sm font-semibold">Display announcement bar</h2><p className="mt-1 text-xs text-[#8F887D]">Turn the ticker on or off without deleting messages.</p></div>
            <button type="button" onClick={() => setEnabled((value) => !value)} aria-pressed={enabled} className={"border px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition " + (enabled ? "border-[#B99A68] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#A9A196]")}>{enabled ? "Enabled" : "Disabled"}</button>
          </div>
          <label htmlFor="announcement-messages" className="mt-7 block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B99A68]">Announcement messages</label>
          <textarea id="announcement-messages" value={messagesText} onChange={(event) => setMessagesText(event.target.value)} rows={6} maxLength={720} disabled={loading} placeholder={"Free shipping across India\nDiscover the latest arrivals"} className="mt-3 w-full resize-y border border-white/15 bg-black/30 px-4 py-3 text-sm leading-7 text-white outline-none transition placeholder:text-white/25 focus:border-[#B99A68] disabled:opacity-50" />
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] text-[#81796D]"><span>One message per line · Up to 5 messages · 140 characters each</span><span>{messages.length}/5 messages</span></div>
          <div className="mt-7 border border-[#B99A68]/20 bg-[#B99A68]/[0.07] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#B99A68]">Live storefront preview</p>
              <span className="text-[9px] uppercase tracking-[0.14em] text-[#81796D]">Desktop &amp; mobile</span>
            </div>
            <div className="mt-3 overflow-hidden border border-[#B99A68]/30 bg-[#B99A68] text-[#15120D]" role="region" aria-label="Announcement bar preview">
              {enabled ? <div className="flex min-h-10 items-center">
                <span className="hidden shrink-0 border-r border-[#15120D]/15 px-4 py-3 text-[8px] font-bold uppercase tracking-[0.2em] sm:block">JEEVA <span className="ml-1 opacity-50">|</span> NEWS</span>
                <div className="min-w-0 flex-1 overflow-hidden py-3">
                  <div className="jeeva-announcement-preview-track flex w-max items-center" style={{ animationDuration: previewDuration, animationPlayState: previewPaused ? "paused" : "running" }}>
                    {[0, 1].map((copy) => <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
                      {messages.map((message, index) => <span key={index} className="flex items-center whitespace-nowrap px-6 text-[8px] font-semibold uppercase tracking-[0.16em] sm:px-9 sm:text-[9px]">{message}<span className="ml-6 text-[#15120D]/45 sm:ml-9" aria-hidden="true">✦</span></span>)}
                    </div>)}
                  </div>
                </div>
                <button type="button" aria-label={previewPaused ? "Resume preview ticker" : "Pause preview ticker"} aria-pressed={previewPaused} onClick={() => setPreviewPaused((paused) => !paused)} className="min-h-10 shrink-0 border-l border-[#15120D]/15 px-3 text-[8px] font-bold uppercase tracking-[0.12em] transition hover:bg-[#15120D]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#15120D]"><span aria-hidden="true">{previewPaused ? "▶" : "Ⅱ"}</span><span className="sr-only">{previewPaused ? "Resume" : "Pause"} preview</span></button>
                <span className="hidden shrink-0 border-l border-[#15120D]/15 px-4 py-3 text-[8px] font-bold uppercase tracking-[0.16em] sm:block">Est. JEEVA</span>
              </div> : <p className="px-4 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.16em]">Announcement bar is currently hidden</p>}
            </div>
            <p className="mt-2 text-[10px] text-[#81796D]">Preview scrolls continuously. Hover or use the pause control to stop the ticker.</p>
          </div>
          {notice && <p role="status" className="mt-5 text-xs text-[#E7C990]">{notice}</p>}
          <div className="mt-6 flex justify-end"><button type="button" onClick={save} disabled={loading || saving || messages.length > 5 || messages.some((item) => item.length > 140) || (enabled && messages.length === 0)} className="border border-[#B99A68] bg-[#B99A68] px-6 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#17130D] transition hover:bg-[#E7C990] disabled:cursor-not-allowed disabled:opacity-40">{saving ? "Saving…" : "Save announcement"}</button></div>
        </section>
      </div>
      <style jsx>{".jeeva-announcement-preview-track { animation: jeeva-announcement-preview 36s linear infinite; will-change: transform; } @keyframes jeeva-announcement-preview { from { transform: translateX(0); } to { transform: translateX(-50%); } } @media (prefers-reduced-motion: reduce) { .jeeva-announcement-preview-track { animation: none !important; transform: none; } }"}</style>
    </main>
  );
}
