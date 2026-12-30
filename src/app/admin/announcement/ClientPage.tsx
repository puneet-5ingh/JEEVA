"use client";

import { useEffect, useMemo, useState } from "react";
import type { AnnouncementSettings } from "@/lib/store-announcement";

const DEFAULTS: AnnouncementSettings = {
  enabled: true,
  messages: ["Free shipping across India on orders above ₹2,999", "Discover the latest arrivals at JEEVA", "Thoughtfully curated. Made to be yours."],
  speed: 28, mode: "ticker", symbol: "✦", messageGap: 14, symbolGap: 12,
  fontSize: 9, fontWeight: "600", letterSpacing: 1.8,
  backgroundColor: "#B99A68", textColor: "#15120D", symbolColor: "#75603F",
  showDesktop: true, showMobile: true,
};

const field = "mt-2 w-full border border-white/15 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const label = "block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B99A68]";
const presets = ["✦", "◆", "•", "★", "◇", "—"];

export default function AnnouncementSettingsPage() {
  const [settings, setSettings] = useState<AnnouncementSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [previewPaused, setPreviewPaused] = useState(false);
  const messagesText = settings.messages.join("\n");
  const messages = useMemo(() => messagesText.split("\n").map(item => item.trim()).filter(Boolean), [messagesText]);
  const update = <K extends keyof AnnouncementSettings>(key: K, value: AnnouncementSettings[K]) =>
    setSettings(current => ({ ...current, [key]: value }));

  useEffect(() => {
    let active = true;
    fetch("/api/admin/store-announcement", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 401 ? "Please sign in again." : "Could not load announcement settings.");
        return response.json();
      })
      .then(data => { if (active) setSettings({ ...DEFAULTS, ...data }); })
      .catch(error => { if (active) setNotice(error.message || "Could not load settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const previewDuration = useMemo(() => {
    const approximateWidth = messages.reduce((sum, message) => sum + message.length * settings.fontSize * 0.68 + settings.messageGap + settings.symbolGap * 2 + settings.symbol.length * settings.fontSize, 0);
    return Math.max(8, approximateWidth / Math.max(8, settings.speed));
  }, [messages, settings.fontSize, settings.messageGap, settings.symbolGap, settings.symbol.length, settings.speed]);

  const save = async () => {
    setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/admin/store-announcement", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, messages }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save announcement.");
      setSettings({ ...DEFAULTS, ...data });
      setNotice("Published. Storefront announcement settings are updated.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save announcement."); }
    finally { setSaving(false); }
  };

  const reset = () => { setSettings(DEFAULTS); setPreviewPaused(false); setNotice("Defaults loaded. Save to publish them."); };

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B99A68]">JEEVA · Storefront studio</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="font-serif text-3xl sm:text-4xl">Announcement Bar Studio</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#A9A196]">Control the message, motion, spacing, typography, colours and device visibility from one place.</p></div>
          <span className="border border-[#B99A68]/30 px-3 py-2 text-[9px] uppercase tracking-[0.16em] text-[#D8BD8D]">Live configuration</span>
        </div>

        <section className="mt-7 border border-[#B99A68]/25 bg-[#11110F] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><h2 className="text-sm font-semibold">Storefront visibility</h2><p className="mt-1 text-xs text-[#8F887D]">Disable the bar without deleting its configuration.</p></div>
            <button type="button" onClick={() => update("enabled", !settings.enabled)} aria-pressed={settings.enabled} className={"border px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] " + (settings.enabled ? "border-[#B99A68] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#A9A196]")}>{settings.enabled ? "Enabled" : "Disabled"}</button>
          </div>
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <section className="border border-white/10 bg-[#11110F] p-4 sm:p-6">
            <h2 className="font-serif text-xl">01 · Messages</h2>
            <p className="mt-1 text-xs text-[#8F887D]">One message per line. Up to five messages, 140 characters each.</p>
            <label className={label + " mt-5"} htmlFor="announcement-messages">Announcement content</label>
            <textarea id="announcement-messages" className={field + " min-h-36 resize-y leading-7"} value={messagesText} maxLength={720} disabled={loading} onChange={event => update("messages", event.target.value.split("\n").slice(0, 5))} />
            <div className="mt-2 flex justify-between text-[10px] text-[#81796D]"><span>{messages.reduce((sum, item) => sum + item.length, 0)} / 700 characters</span><span>{messages.length} / 5 messages</span></div>
            {messages.some(item => item.length > 140) && <p className="mt-2 text-xs text-alert">Each message must be 140 characters or fewer.</p>}
          </section>

          <section className="border border-white/10 bg-[#11110F] p-4 sm:p-6">
            <h2 className="font-serif text-xl">02 · Motion & speed</h2>
            <label className={label + " mt-5"}>Animation mode</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["ticker", "static", "rotate"] as const).map(mode => <button key={mode} type="button" onClick={() => update("mode", mode)} className={"border px-3 py-3 text-[10px] font-semibold uppercase tracking-[0.15em] " + (settings.mode === mode ? "border-[#B99A68] bg-[#B99A68]/10 text-[#E7C990]" : "border-white/10 text-[#A9A196]")}>{mode === "ticker" ? "Continuous ticker" : mode === "static" ? "Static strip" : "One at a time (luxury)"}</button>)}
            </div>
            {settings.mode === "rotate" && <p className="mt-2 text-[11px] leading-5 text-[#8F887D]">Champagne silk bar with a soft gold sheen: one message at a time, centred, with arrows, dots and pause. It uses its own colours and lettering; speed and colour settings below apply to the other two modes.</p>}
            <div className="mt-5 flex items-center justify-between"><label className={label}>Movement speed</label><span className="text-xs tabular-nums text-[#E7C990]">{settings.speed} px/sec</span></div>
            <input aria-label="Ticker speed" type="range" min="8" max="60" step="1" value={settings.speed} onChange={event => update("speed", Number(event.target.value))} className="mt-3 w-full accent-[#B99A68]" />
            <div className="flex justify-between text-[10px] text-[#81796D]"><span>Slow · 8</span><span>Balanced · 28</span><span>Fast · 60</span></div>
            <p className="mt-3 text-[10px] leading-5 text-[#81796D]">Speed is configured in pixels per second, so message length does not intentionally change the movement rate.</p>
          </section>

          <section className="border border-white/10 bg-[#11110F] p-4 sm:p-6">
            <h2 className="font-serif text-xl">03 · Separator & spacing</h2>
            <label className={label + " mt-5"}>Symbol</label>
            <div className="mt-2 flex flex-wrap gap-2">{presets.map(symbol => <button key={symbol} type="button" onClick={() => update("symbol", symbol)} aria-pressed={settings.symbol === symbol} className={"h-10 w-10 border text-lg " + (settings.symbol === symbol ? "border-[#B99A68] bg-[#B99A68]/10 text-[#E7C990]" : "border-white/10 text-[#A9A196]")}>{symbol}</button>)}</div>
            <label className={label + " mt-4"} htmlFor="announcement-symbol">Custom symbol</label>
            <input id="announcement-symbol" className={field} maxLength={8} value={settings.symbol} onChange={event => update("symbol", event.target.value)} />
            <div className="mt-5 grid grid-cols-2 gap-4">
              <div><label className={label} htmlFor="message-gap">Message gap · px</label><input id="message-gap" className={field} type="number" min="8" max="120" value={settings.messageGap} onChange={event => update("messageGap", Number(event.target.value))} /></div>
              <div><label className={label} htmlFor="symbol-gap">Symbol gap · px</label><input id="symbol-gap" className={field} type="number" min="4" max="80" value={settings.symbolGap} onChange={event => update("symbolGap", Number(event.target.value))} /></div>
            </div>
          </section>

          <section className="border border-white/10 bg-[#11110F] p-4 sm:p-6">
            <h2 className="font-serif text-xl">04 · Typography</h2>
            <div className="mt-5 grid grid-cols-2 gap-4">
              <div><label className={label} htmlFor="font-size">Font size · px</label><input id="font-size" className={field} type="number" min="7" max="14" value={settings.fontSize} onChange={event => update("fontSize", Number(event.target.value))} /></div>
              <div><label className={label} htmlFor="font-weight">Font weight</label><select id="font-weight" className={field} value={settings.fontWeight} onChange={event => update("fontWeight", event.target.value as AnnouncementSettings["fontWeight"])}><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option></select></div>
            </div>
            <div className="mt-5"><div className="flex justify-between"><label className={label}>Letter spacing</label><span className="text-xs text-[#E7C990]">{settings.letterSpacing.toFixed(1)} px</span></div><input className="mt-3 w-full accent-[#B99A68]" type="range" min="0" max="4" step="0.1" value={settings.letterSpacing} onChange={event => update("letterSpacing", Number(event.target.value))} /></div>
          </section>

          <section className="border border-white/10 bg-[#11110F] p-4 sm:p-6">
            <h2 className="font-serif text-xl">05 · Brand colours</h2>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {([{key:"backgroundColor",title:"Background"},{key:"textColor",title:"Text"},{key:"symbolColor",title:"Symbol"}] as const).map(item => <label key={item.key} className="block"><span className={label}>{item.title}</span><input aria-label={item.title + " colour"} className="mt-2 h-12 w-full cursor-pointer border border-white/15 bg-transparent p-1" type="color" value={settings[item.key]} onChange={event => update(item.key, event.target.value)} /><span className="mt-1 block text-[9px] uppercase text-[#81796D]">{settings[item.key]}</span></label>)}
            </div>
          </section>

          <section className="border border-white/10 bg-[#11110F] p-4 sm:p-6">
            <h2 className="font-serif text-xl">06 · Device visibility</h2>
            <p className="mt-1 text-xs text-[#8F887D]">Choose where the announcement bar appears.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => update("showDesktop", !settings.showDesktop)} aria-pressed={settings.showDesktop} className={"border p-4 text-left " + (settings.showDesktop ? "border-[#B99A68] bg-[#B99A68]/10" : "border-white/10")}><span className="block text-xs font-semibold">Desktop</span><span className="mt-1 block text-[10px] text-[#A9A196]">{settings.showDesktop ? "Visible" : "Hidden"}</span></button>
              <button type="button" onClick={() => update("showMobile", !settings.showMobile)} aria-pressed={settings.showMobile} className={"border p-4 text-left " + (settings.showMobile ? "border-[#B99A68] bg-[#B99A68]/10" : "border-white/10")}><span className="block text-xs font-semibold">Mobile</span><span className="mt-1 block text-[10px] text-[#A9A196]">{settings.showMobile ? "Visible" : "Hidden"}</span></button>
            </div>
          </section>
        </div>

        <section className="mt-5 border border-[#B99A68]/25 bg-[#11110F] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-serif text-xl">Live storefront preview</h2><p className="mt-1 text-xs text-[#8F887D]">Preview reflects your current unsaved settings.</p></div><button type="button" onClick={() => setPreviewPaused(value => !value)} aria-pressed={previewPaused} className="border border-[#B99A68]/50 px-3 py-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#E7C990]">{previewPaused ? "Resume preview" : "Pause preview"}</button></div>
          {settings.mode === "rotate" && settings.enabled && (settings.showDesktop || settings.showMobile) ? <div className="jeeva-announce relative isolate mt-5 overflow-hidden border border-white/10">
            <div className="flex h-[38px] items-center justify-between gap-2 px-4">
              <span className="hidden items-center gap-2 sm:flex"><span className="h-1 w-1 rotate-45 bg-[#B58E4F]" /><span className="font-display text-[13px] italic text-[#8A6A35]">The JEEVA edit</span></span>
              <span className="flex min-w-0 items-center gap-3"><span className="text-[#8A6A35]">‹</span><span className="text-[9px] text-[#B58E4F]">{settings.symbol || "✦"}</span><span className="truncate text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#2A2620]/85">{messages[0] ?? ""}</span><span className="text-[9px] text-[#B58E4F]">{settings.symbol || "✦"}</span><span className="text-[#8A6A35]">›</span></span>
              <span className="hidden gap-1.5 sm:flex">{messages.map((_, index) => <span key={index} className={"h-[3px] rounded-full " + (index === 0 ? "w-4 bg-[#B58E4F]" : "w-[3px] bg-[#B58E4F]/35")} />)}</span>
            </div>
          </div> : <div className="mt-5 overflow-hidden border border-white/10" style={{ backgroundColor: settings.backgroundColor, color: settings.textColor }}>
            {settings.enabled && (settings.showDesktop || settings.showMobile) ? <div className="flex min-h-11 items-center overflow-hidden">
              <span className="hidden shrink-0 border-r border-current/20 px-4 py-3 text-[8px] font-bold uppercase tracking-[0.2em] sm:block">JEEVA · NEWS</span>
              <div className="min-w-0 flex-1 overflow-hidden py-3">
                {settings.mode === "static" ? <div className="flex flex-wrap items-center justify-center" style={{ gap: settings.messageGap }}>{messages.map((message,index) => <span key={index} className="whitespace-nowrap" style={{fontSize:settings.fontSize,fontWeight:settings.fontWeight,letterSpacing:settings.letterSpacing}}>{message}<span style={{color:settings.symbolColor,marginLeft:settings.symbolGap}}>{settings.symbol}</span></span>)}</div> : <div className="announcement-preview-track flex w-max items-center" style={{animationDuration: previewDuration + "s",animationPlayState:previewPaused?"paused":"running"}}>{[0,1].map(copy=><div key={copy} aria-hidden={copy===1} className="flex shrink-0 items-center" style={{gap:settings.messageGap}}>{messages.map((message,index)=><span key={index} className="flex shrink-0 items-center whitespace-nowrap" style={{fontSize:settings.fontSize,fontWeight:settings.fontWeight,letterSpacing:settings.letterSpacing}}>{message}<span style={{color:settings.symbolColor,marginLeft:settings.symbolGap}}>{settings.symbol}</span></span>)}</div>)}</div>}
              </div>
              <span className="hidden shrink-0 border-l border-current/20 px-4 py-3 text-[8px] font-bold uppercase tracking-[0.16em] sm:block">Est. JEEVA</span>
            </div> : <p className="px-4 py-4 text-center text-xs text-[#81796D]">Announcement bar is hidden by current visibility settings.</p>}
          </div>}
          <p className="mt-3 text-[10px] leading-5 text-[#81796D]">Customer storefront preview · Reduced-motion preferences disable automatic movement on supported devices.</p>
        </section>

        {notice && <p role="status" className="mt-5 border border-[#B99A68]/20 bg-[#B99A68]/5 p-3 text-xs text-[#E7C990]">{notice}</p>}
        <div className="mt-6 flex flex-wrap justify-between gap-3"><button type="button" onClick={reset} disabled={loading || saving} className="border border-white/15 px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A9A196] hover:border-white/40">Restore defaults</button><button type="button" onClick={save} disabled={loading || saving || messages.length > 5 || messages.some(item => item.length > 140) || (settings.enabled && messages.length === 0)} className="border border-[#B99A68] bg-[#B99A68] px-7 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#17130D] transition hover:bg-[#E7C990] disabled:cursor-not-allowed disabled:opacity-40">{saving ? "Publishing…" : "Save & publish"}</button></div>
      </div>
      <style jsx>{".announcement-preview-track { animation: announcement-preview 20s linear infinite; will-change: transform; } @keyframes announcement-preview { from { transform: translateX(0); } to { transform: translateX(-50%); } } @media (prefers-reduced-motion: reduce) { .announcement-preview-track { animation: none !important; transform: none; } }"}</style>
    </main>
  );
}
