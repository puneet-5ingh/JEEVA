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
    return <p className="text-sm text-[#333333]">{message || "Loading..."}</p>;
  }

  const { settings } = data;
  const capNumber = Number(cap);
  const capValid = Number.isInteger(capNumber) && capNumber >= 1 && capNumber <= 500;

  return (
    <div className="space-y-8">
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${data.waiting ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{data.waiting ? `${data.waiting} seller parcels waiting for a courier booking` : "No seller parcel is waiting for a booking"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · shipping</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Automation brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          Booking is {settings.book ? "ON" : "OFF"} · label is {settings.label ? "ON" : "OFF"} · daily cap {settings.dailyCap} · {data.waiting} waiting · {data.recent.length} recent events.
        </p>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-display text-2xl">Automation status</h2>
          <span className="text-[10px] uppercase tracking-widest text-[#8A8A8A]">Owner controls</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Book courier", settings.book ? "ON" : "OFF", "Books seller parcels with Shiprocket"],
            ["Create label", settings.label ? "ON" : "OFF", "Creates the label after booking"],
            ["Daily cap", String(settings.dailyCap), "Maximum automatic bookings per day"],
            ["Waiting parcels", String(data.waiting), "Ready to ship, not booked yet"],
          ].map(([label, value, hint]) => (
            <div key={label} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{label}</p>
              <p className="mt-2 font-display text-2xl text-[#0A0A0A]">{value}</p>
              <p className="mt-2 text-[11px] text-[#8A8A8A]">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      {!data.shiprocketConfigured && (
        <p className="border border-[#0A0A0A]/40 bg-[#0A0A0A]/10 p-4 text-sm text-[#0A0A0A]">Shiprocket is not configured. Bookings will not run until the API user is set in the server environment.</p>
      )}

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-6">
        <h2 className="font-display text-2xl text-[#0A0A0A]">Seller ready-to-ship</h2>
        <p className="mt-3 text-sm leading-6 text-[#333333]">
          When a seller marks an order Ready to ship, JEEVA can book that seller&apos;s parcels with Shiprocket and create the label. Each booking is a real courier pickup and can cost money.
        </p>
        <p className="mt-3 text-xs text-[#5C5C5C]">Parcels waiting for a booking right now: {data.waiting}</p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="border border-black/10 p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#5C5C5C]">Book courier</p>
            <p className="mt-2 text-xs text-[#333333]">Books the parcel with Shiprocket and gets an AWB.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => save({ book: !settings.book })}
              aria-pressed={settings.book}
              className="mt-4 border border-[#0A0A0A] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#0A0A0A] disabled:opacity-50"
            >
              {settings.book ? "ON · Turn off" : "OFF · Turn on"}
            </button>
          </div>

          <div className="border border-black/10 p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#5C5C5C]">Create label</p>
            <p className="mt-2 text-xs text-[#333333]">After a booking, creates the label the seller downloads.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => save({ label: !settings.label })}
              aria-pressed={settings.label}
              className="mt-4 border border-[#0A0A0A] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#0A0A0A] disabled:opacity-50"
            >
              {settings.label ? "ON · Turn off" : "OFF · Turn on"}
            </button>
          </div>
        </div>

        <div className="mt-6 border border-black/10 p-4">
          <label htmlFor="daily-cap" className="text-[11px] uppercase tracking-[0.16em] text-[#5C5C5C]">Daily booking cap (1 to 500)</label>
          <p className="mt-2 text-xs text-[#333333]">Stops automatic bookings after this many in a day, so a bad day cannot run up courier costs. Parcels over the cap need a manual booking.</p>
          <div className="mt-4 flex items-center gap-3">
            <input
              id="daily-cap"
              type="number"
              min={1}
              max={500}
              value={cap}
              onChange={(event) => setCap(event.target.value)}
              className="w-28 border border-black/15 bg-[#F5F5F5] px-3 py-2 text-sm text-white outline-none focus:border-[#0A0A0A]"
            />
            <button
              type="button"
              disabled={busy || !capValid || capNumber === settings.dailyCap}
              onClick={() => save({ dailyCap: capNumber })}
              className="border border-[#0A0A0A] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#0A0A0A] disabled:opacity-40"
            >
              Save cap
            </button>
          </div>
        </div>

        <p className="mt-6 text-[11px] text-[#5C5C5C]">
          {settings.updatedAt ? `Last changed ${new Date(settings.updatedAt).toLocaleString("en-IN")}` : "Never changed. Everything is OFF by default."}
        </p>
        {message && <p role="status" className="mt-3 text-xs text-[#333333]">{message}</p>}
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-6">
        <h2 className="font-display text-2xl text-[#0A0A0A]">Recent activity</h2>
        {data.recent.length === 0 ? (
          <p className="mt-4 text-sm text-[#5C5C5C]">No automatic bookings or labels yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-black/10 text-sm">
            {data.recent.map((row, index) => (
              <li key={`${row.shipmentId}-${row.createdAt}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <span className="tabular-nums text-xs text-[#8A8A8A]">#{index + 1}</span>
                <span className={row.action.endsWith("FAILED") ? "text-[#0A0A0A]" : "text-[#0A0A0A]"}>{ACTION_LABEL[row.action] ?? row.action}</span>
                <span className="text-xs text-[#5C5C5C]">{new Date(row.createdAt).toLocaleString("en-IN")}</span>
                {row.message && <span className="w-full text-xs text-[#333333]">{row.message}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
