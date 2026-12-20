"use client";

import { useEffect, useState } from "react";

type Snapshot = {
  settings: { book: boolean; label: boolean; dailyCap: number; updatedAt: string | null; updatedBy: string | null };
  waiting: number;
  recent: { action: string; shipmentId: string; message: string; createdAt: string }[];
  shiprocketConfigured: boolean;
};

const ACTION_LABEL: Record<string, string> = {
  SHIP_AUTO_BOOKED: "Booked",
  SHIP_AUTO_BOOK_FAILED: "Booking failed",
  SHIP_AUTO_LABEL_CREATED: "Label created",
  SHIP_AUTO_LABEL_FAILED: "Label failed",
};

export default function ShipAutomationPanel() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [cap, setCap] = useState("50");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/admin/shipping-automation", { credentials: "same-origin" });
    if (!response.ok) {
      setMessage("Could not load the shipping settings.");
      return;
    }
    const next = (await response.json()) as Snapshot;
    setData(next);
    setCap(String(next.settings.dailyCap));
  }

  useEffect(() => {
    load();
  }, []);

  async function save(patch: { book?: boolean; label?: boolean; dailyCap?: number }) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/shipping-automation", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = (await response.json()) as Snapshot | { error?: string };
      if (!response.ok || !("settings" in body)) throw new Error("error" in body && body.error ? body.error : "Could not save.");
      setData(body);
      setCap(String(body.settings.dailyCap));
      setMessage("Saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return <p className="text-sm text-[#C9C1B5]">{message || "Loading..."}</p>;
  }

  const { settings } = data;
  const capNumber = Number(cap);
  const capValid = Number.isInteger(capNumber) && capNumber >= 1 && capNumber <= 500;

  return (
    <div className="space-y-8">
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${data.waiting ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{data.waiting ? `${data.waiting} seller parcels waiting for a courier booking` : "No seller parcel is waiting for a booking"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · shipping</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Automation brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          Booking is {settings.book ? "ON" : "OFF"} · label is {settings.label ? "ON" : "OFF"} · daily cap {settings.dailyCap} · {data.waiting} waiting · {data.recent.length} recent events.
        </p>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-display text-2xl">Automation status</h2>
          <span className="text-[10px] uppercase tracking-widest text-[#777168]">Owner controls</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Book courier", settings.book ? "ON" : "OFF", "Books seller parcels with Shiprocket"],
            ["Create label", settings.label ? "ON" : "OFF", "Creates the label after booking"],
            ["Daily cap", String(settings.dailyCap), "Maximum automatic bookings per day"],
            ["Waiting parcels", String(data.waiting), "Ready to ship, not booked yet"],
          ].map(([label, value, hint]) => (
            <div key={label} className="border border-[#B99A68]/20 bg-[#111110] p-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{label}</p>
              <p className="mt-2 font-display text-2xl text-[#E7C990]">{value}</p>
              <p className="mt-2 text-[11px] text-[#777168]">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      {!data.shiprocketConfigured && (
        <p className="border border-[#B99A68]/40 bg-[#B99A68]/10 p-4 text-sm text-[#E7C990]">Shiprocket is not configured. Bookings will not run until the API user is set in the server environment.</p>
      )}

      <section className="border border-[#B99A68]/20 bg-[#111110] p-6">
        <h2 className="font-display text-2xl text-[#F5F0E7]">Seller ready-to-ship</h2>
        <p className="mt-3 text-sm leading-6 text-[#C9C1B5]">
          When a seller marks an order Ready to ship, JEEVA can book that seller&apos;s parcels with Shiprocket and create the label. Each booking is a real courier pickup and can cost money.
        </p>
        <p className="mt-3 text-xs text-[#8F887E]">Parcels waiting for a booking right now: {data.waiting}</p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="border border-white/10 p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#8F887E]">Book courier</p>
            <p className="mt-2 text-xs text-[#C9C1B5]">Books the parcel with Shiprocket and gets an AWB.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => save({ book: !settings.book })}
              aria-pressed={settings.book}
              className="mt-4 border border-[#B99A68] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#E7C990] disabled:opacity-50"
            >
              {settings.book ? "ON · Turn off" : "OFF · Turn on"}
            </button>
          </div>

          <div className="border border-white/10 p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#8F887E]">Create label</p>
            <p className="mt-2 text-xs text-[#C9C1B5]">After a booking, creates the label the seller downloads.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => save({ label: !settings.label })}
              aria-pressed={settings.label}
              className="mt-4 border border-[#B99A68] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#E7C990] disabled:opacity-50"
            >
              {settings.label ? "ON · Turn off" : "OFF · Turn on"}
            </button>
          </div>
        </div>

        <div className="mt-6 border border-white/10 p-4">
          <label htmlFor="daily-cap" className="text-[11px] uppercase tracking-[0.16em] text-[#8F887E]">Daily booking cap (1 to 500)</label>
          <p className="mt-2 text-xs text-[#C9C1B5]">Stops automatic bookings after this many in a day, so a bad day cannot run up courier costs. Parcels over the cap need a manual booking.</p>
          <div className="mt-4 flex items-center gap-3">
            <input
              id="daily-cap"
              type="number"
              min={1}
              max={500}
              value={cap}
              onChange={(event) => setCap(event.target.value)}
              className="w-28 border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#B99A68]"
            />
            <button
              type="button"
              disabled={busy || !capValid || capNumber === settings.dailyCap}
              onClick={() => save({ dailyCap: capNumber })}
              className="border border-[#B99A68] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#E7C990] disabled:opacity-40"
            >
              Save cap
            </button>
          </div>
        </div>

        <p className="mt-6 text-[11px] text-[#8F887E]">
          {settings.updatedAt ? `Last changed ${new Date(settings.updatedAt).toLocaleString("en-IN")}` : "Never changed. Everything is OFF by default."}
        </p>
        {message && <p role="status" className="mt-3 text-xs text-[#C9C1B5]">{message}</p>}
      </section>

      <section className="border border-[#B99A68]/20 bg-[#111110] p-6">
        <h2 className="font-display text-2xl text-[#F5F0E7]">Recent activity</h2>
        {data.recent.length === 0 ? (
          <p className="mt-4 text-sm text-[#8F887E]">No automatic bookings or labels yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-white/10 text-sm">
            {data.recent.map((row, index) => (
              <li key={`${row.shipmentId}-${row.createdAt}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <span className="tabular-nums text-xs text-[#777168]">#{index + 1}</span>
                <span className={row.action.endsWith("FAILED") ? "text-[#F2B8B5]" : "text-[#E7C990]"}>{ACTION_LABEL[row.action] ?? row.action}</span>
                <span className="text-xs text-[#8F887E]">{new Date(row.createdAt).toLocaleString("en-IN")}</span>
                {row.message && <span className="w-full text-xs text-[#C9C1B5]">{row.message}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
