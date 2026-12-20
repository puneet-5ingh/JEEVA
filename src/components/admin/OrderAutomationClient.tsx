"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Rule = {
  key: string;
  title: string;
  description: string;
  risk: string;
  hasThreshold: boolean;
  defaultThresholdHours: number | null;
  batchLimit: number;
  enabled: boolean;
  thresholdHours: number | null;
  lastRunAt: string | null;
  lastRunSummary: string | null;
  preview: { count: number; capped: boolean };
};
type Run = { id: string; createdAt: string; key: string; after: Record<string, unknown> | null };
type RunResult = { key: string; matched: number; done: number; failed: number; skipped: string | null; errors: string[] };

const card = "border border-[#B99A68]/20 bg-[#111111] p-6";
const field = "w-28 border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68] [color-scheme:dark]";

export default function OrderAutomationClient({ rules, shiprocketReady, runs }: { rules: Rule[]; shiprocketReady: boolean; runs: Run[] }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, { enabled: boolean; thresholdHours: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [lastRun, setLastRun] = useState<RunResult[] | null>(null);

  const draftFor = (rule: Rule) => drafts[rule.key] ?? { enabled: rule.enabled, thresholdHours: String(rule.thresholdHours ?? "") };
  const dirty = (rule: Rule) => {
    const d = draftFor(rule);
    return d.enabled !== rule.enabled || (rule.hasThreshold && Number(d.thresholdHours) !== rule.thresholdHours);
  };

  async function save(rule: Rule) {
    const d = draftFor(rule);
    const hours = rule.hasThreshold ? Number(d.thresholdHours) : undefined;
    if (rule.hasThreshold && (!Number.isInteger(hours) || (hours ?? 0) < 1 || (hours ?? 0) > 720)) {
      setMessage({ tone: "error", text: "Enter a time limit between 1 and 720 hours." });
      return;
    }
    if (d.enabled && !rule.enabled && !window.confirm(`Turn on "${rule.title}"? It will act on real orders on the next scheduled run.`)) return;
    setBusy(rule.key);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/order-automation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ key: rule.key, enabled: d.enabled, ...(rule.hasThreshold ? { thresholdHours: hours } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save this rule.");
      setDrafts((current) => { const next = { ...current }; delete next[rule.key]; return next; });
      setMessage({ tone: "ok", text: `${rule.title} saved.` });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not save this rule." });
    } finally {
      setBusy(null);
    }
  }

  async function runNow() {
    const active = rules.filter((r) => r.enabled).length;
    if (!active) { setMessage({ tone: "error", text: "Turn on at least one rule before running." }); return; }
    if (!window.confirm(`Run ${active} enabled rule(s) now? This can change real orders.`)) return;
    setBusy("run");
    setMessage(null);
    try {
      const response = await fetch("/api/admin/order-automation", { method: "POST", credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Run failed.");
      setLastRun(data.results as RunResult[]);
      setMessage({ tone: "ok", text: "Run finished. Results are below and logged in the audit trail." });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Run failed." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <div role="note" className="border-l-2 border-[#E7C990] bg-[#1A1710] p-4 text-xs leading-6 text-[#E8D8BD]">
        Automations act on real orders. A scheduled run executes every 15 minutes only for rules that are switched on. Check the preview counts before enabling a rule.
      </div>

      {message && (
        <div role="status" aria-live="polite" className={`border px-4 py-3 text-sm ${message.tone === "ok" ? "border-emerald-700/40 bg-emerald-950/20 text-emerald-200" : "border-red-500/30 bg-red-950/20 text-red-200"}`}>
          {message.text}
        </div>
      )}

      <section aria-label="Automation rules" className="space-y-4">
        {rules.map((rule) => {
          const d = draftFor(rule);
          const isDirty = dirty(rule);
          return (
            <article key={rule.key} className={card}>
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div className="min-w-0 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl">{rule.title}</h2>
                    <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${rule.enabled ? "border-emerald-600/40 text-emerald-300" : "border-stone-500/40 text-stone-400"}`}>
                      {rule.enabled ? "On" : "Off"}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-[#A7A198]">{rule.description}</p>
                  <p className="mt-2 text-xs leading-5 text-[#C9A46B]">{rule.risk}</p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={d.enabled}
                  aria-label={`Enable ${rule.title}`}
                  disabled={busy === rule.key}
                  onClick={() => setDrafts((c) => ({ ...c, [rule.key]: { ...d, enabled: !d.enabled } }))}
                  className={`group flex shrink-0 items-center gap-3 border px-3 py-2 text-[11px] uppercase tracking-[0.16em] transition duration-300 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990] disabled:opacity-40 ${d.enabled ? "border-[#E7C990]/60 bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#8F887E] hover:border-[#B99A68]/40 hover:text-[#D9BD8D]"}`}
                >
                  <span>{d.enabled ? "On" : "Off"}</span>
                  <span aria-hidden="true" className={`relative inline-flex h-6 w-11 items-center border transition duration-300 ${d.enabled ? "border-[#E7C990] bg-[#B99A68]" : "border-white/20 bg-[#0B0B0A]"}`}>
                    <span className={`h-4 w-4 transition-transform duration-300 ${d.enabled ? "translate-x-6 bg-[#090909]" : "translate-x-1 bg-[#8F887E]"}`} />
                  </span>
                </button>
              </div>

              <div className="mt-6 grid gap-4 border-t border-[#B99A68]/15 pt-5 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Matches right now</p>
                  <p className="mt-2 font-display text-2xl tabular-nums">{rule.preview.count}{rule.preview.capped ? "+" : ""}</p>
                  <p className="mt-1 text-[11px] text-[#777168]">Max {rule.batchLimit} per run</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Last run</p>
                  <p className="mt-2 text-sm">{rule.lastRunAt ? new Date(rule.lastRunAt).toLocaleString("en-IN") : "Never"}</p>
                  <p className="mt-1 text-[11px] text-[#777168]">{rule.lastRunSummary ?? "No runs yet"}</p>
                </div>
                {rule.hasThreshold ? (
                  <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
                    Time limit (hours)
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={d.thresholdHours}
                      onChange={(e) => setDrafts((c) => ({ ...c, [rule.key]: { ...d, thresholdHours: e.target.value } }))}
                      className={field}
                    />
                    <span className="text-[11px] normal-case tracking-normal text-[#777168]">Cancel only if unconfirmed for longer than this.</span>
                  </label>
                ) : (
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Time limit</p>
                    <p className="mt-2 text-sm text-[#A7A198]">Not needed</p>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void save(rule)}
                  disabled={!isDirty || busy === rule.key}
                  className="bg-[#C7A46B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy === rule.key ? "Saving…" : "Save rule"}
                </button>
                {isDirty && <span className="text-[11px] text-[#C9A46B]">Unsaved changes</span>}
                {rule.key === "AUTO_BOOK_SHIPMENT" && !shiprocketReady && (
                  <span className="text-[11px] text-amber-200">Shiprocket is not configured, so this rule will skip.</span>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section aria-labelledby="run-heading" className="border border-[#B99A68]/20 bg-[#0D0D0C] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Manual run</p>
            <h2 id="run-heading" className="mt-1.5 font-display text-2xl">Run enabled rules now</h2>
            <p className="mt-1 text-xs text-[#8F887E]">Use this to test a change without waiting for the schedule. Limited to 6 runs per 10 minutes.</p>
          </div>
          <button type="button" onClick={() => void runNow()} disabled={busy === "run"} className="border border-[#B99A68]/50 px-5 py-2.5 text-xs uppercase tracking-wider text-[#E7C990] transition hover:border-[#E7C990] disabled:opacity-40">
            {busy === "run" ? "Running…" : "Run now"}
          </button>
        </div>

        {lastRun && (
          <ul className="mt-5 divide-y divide-[#B99A68]/15 border-t border-[#B99A68]/15">
            {lastRun.map((r) => {
              const meta = rules.find((x) => x.key === r.key);
              return (
                <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span>{meta?.title ?? r.key}</span>
                  <span className="text-xs text-[#A7A198] tabular-nums">
                    {r.skipped ? `Skipped: ${r.skipped}` : `Matched ${r.matched} · done ${r.done} · failed ${r.failed}`}
                  </span>
                  {r.errors.length > 0 && <span className="w-full text-[11px] text-red-300">{r.errors.join(" · ")}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-heading" className="space-y-4">
        <h2 id="history-heading" className="font-display text-2xl">Recent runs</h2>
        <div className="overflow-x-auto border border-[#B99A68]/20">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#090909] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              <tr className="border-b border-[#B99A68]/20">
                <th scope="col" className="px-4 py-3 text-left font-semibold">When</th>
                <th scope="col" className="px-4 py-3 text-left font-semibold">Rule</th>
                <th scope="col" className="px-4 py-3 text-left font-semibold">Trigger</th>
                <th scope="col" className="px-4 py-3 text-left font-semibold">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B99A68]/15">
              {runs.map((run) => {
                const a = run.after ?? {};
                const meta = rules.find((x) => x.key === run.key);
                return (
                  <tr key={run.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-[#A7A198]">{new Date(run.createdAt).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">{meta?.title ?? run.key}</td>
                    <td className="px-4 py-3 text-[#A7A198]">{String(a.trigger ?? "—")}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {a.skipped ? `Skipped: ${String(a.skipped)}` : `Matched ${String(a.matched ?? 0)} · done ${String(a.done ?? 0)} · failed ${String(a.failed ?? 0)}`}
                    </td>
                  </tr>
                );
              })}
              {!runs.length && <tr><td colSpan={4} className="px-4 py-10 text-center text-[#8F887E]">No automation runs yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <aside aria-label="Automation notes" className="border-l-2 border-[#B99A68]/60 bg-[#111111] p-4 text-xs leading-6 text-[#8F887E]">
        Customer emails and WhatsApp messages for every status change are already queued by the order status service, so turning on automations does not add extra messages. Refunds are never automated here.
      </aside>
    </div>
  );
}
