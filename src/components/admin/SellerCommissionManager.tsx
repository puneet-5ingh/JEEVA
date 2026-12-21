"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type Rule = {
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string;
  isActive: boolean;
  updatedAt: string;
  updatedBy: string | null;
} | null;

type CategoryRow = {
  id: string;
  name: string;
  parentName: string | null;
  isActive: boolean;
  rule: Rule;
};

type Draft = {
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string;
  isActive: boolean;
  cleared: boolean;
};

type FilterMode = "ALL" | "SET" | "UNSET" | "CHANGED";

const inputClass =
  "w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const buttonClass =
  "border border-[#B99A68]/40 px-3 py-2 text-xs uppercase tracking-wider text-[#D9BD8D] transition hover:border-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "bg-[#B99A68] px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#090909] transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50";

function draftFromRule(rule: Rule): Draft {
  if (!rule) return { commissionType: "PERCENTAGE", commissionValue: "", isActive: true, cleared: false };
  return { commissionType: rule.commissionType, commissionValue: rule.commissionValue, isActive: rule.isActive, cleared: false };
}

function isChanged(rule: Rule, draft: Draft) {
  if (draft.cleared) return rule !== null;
  if (!rule) return draft.commissionValue.trim() !== "";
  return (
    rule.commissionType !== draft.commissionType ||
    Number(rule.commissionValue) !== Number(draft.commissionValue) ||
    rule.isActive !== draft.isActive
  );
}

function validateDraft(draft: Draft): string {
  if (draft.cleared) return "";
  const value = Number(draft.commissionValue);
  if (draft.commissionValue.trim() === "" || !Number.isFinite(value) || value < 0) return "Enter a commission of 0 or more.";
  if (draft.commissionType === "PERCENTAGE" && value > 100) return "Percentage cannot exceed 100.";
  return "";
}

function formatRule(rule: Rule) {
  if (!rule) return "Not set";
  const amount = rule.commissionType === "PERCENTAGE" ? `${Number(rule.commissionValue)}%` : `₹${Number(rule.commissionValue)}`;
  return `${amount}${rule.isActive ? "" : " (paused)"}`;
}

export default function SellerCommissionManager() {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("ALL");
  const [bulkType, setBulkType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [bulkValue, setBulkValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [calcCategoryId, setCalcCategoryId] = useState("");
  const [calcPrice, setCalcPrice] = useState("");
  const [history, setHistory] = useState<{ id: string; createdAt: string; actor: string; count: number | null }[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/seller-commissions", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load commission rules.");
      const rows = result.categories as CategoryRow[];
      setCategories(rows);
      setDrafts(Object.fromEntries(rows.map((row) => [row.id, draftFromRule(row.rule)])));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load commission rules.");
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminLive(load);
  useEffect(() => {
    void load();
  }, [load]);

  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/seller-commissions/history", { cache: "no-store" });
      const result = await response.json();
      if (response.ok && result.success) setHistory(result.history);
    } catch {
      // History is informational only; the editor works without it.
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const draftFor = useCallback(
    (row: CategoryRow) => drafts[row.id] ?? draftFromRule(row.rule),
    [drafts],
  );

  const changedRows = useMemo(
    () => categories.filter((row) => isChanged(row.rule, draftFor(row))),
    [categories, draftFor],
  );
  const changedIds = useMemo(() => new Set(changedRows.map((row) => row.id)), [changedRows]);

  const rowErrors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of changedRows) {
      const message = validateDraft(draftFor(row));
      if (message) map[row.id] = message;
    }
    return map;
  }, [changedRows, draftFor]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return categories.filter((row) => {
      const text = `${row.parentName ?? ""} ${row.name}`.toLowerCase();
      if (term && !text.includes(term)) return false;
      if (filter === "SET") return row.rule !== null;
      if (filter === "UNSET") return row.rule === null;
      if (filter === "CHANGED") return changedIds.has(row.id);
      return true;
    });
  }, [categories, search, filter, changedIds]);

  const summary = useMemo(
    () => ({
      total: categories.length,
      withRule: categories.filter((row) => row.rule?.isActive).length,
      unset: categories.filter((row) => row.rule === null).length,
      changed: changedRows.length,
    }),
    [categories, changedRows],
  );

  useEffect(() => {
    if (changedRows.length === 0) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changedRows.length]);

  function patchDraft(row: CategoryRow, patch: Partial<Draft>) {
    setNotice("");
    setDrafts((previous) => ({
      ...previous,
      [row.id]: { ...(previous[row.id] ?? draftFromRule(row.rule)), ...patch },
    }));
  }

  function clearRule(row: CategoryRow) {
    setNotice("");
    setDrafts((previous) => ({
      ...previous,
      [row.id]: { ...draftFromRule(null), cleared: true },
    }));
  }

  function restoreRow(row: CategoryRow) {
    setDrafts((previous) => ({ ...previous, [row.id]: draftFromRule(row.rule) }));
  }

  function applyBulk() {
    const value = bulkValue.trim();
    if (value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) {
      setError("Enter a valid bulk commission value.");
      return;
    }
    if (bulkType === "PERCENTAGE" && Number(value) > 100) {
      setError("Percentage cannot exceed 100.");
      return;
    }
    const label = bulkType === "PERCENTAGE" ? `${value}%` : `₹${value}`;
    if (!window.confirm(`Set ${label} on ${visible.length} visible categor${visible.length === 1 ? "y" : "ies"}? Nothing is saved until you click Save changes.`)) return;
    setDrafts((previous) => {
      const next = { ...previous };
      for (const row of visible) {
        const current = previous[row.id] ?? draftFromRule(row.rule);
        next[row.id] = { commissionType: bulkType, commissionValue: value, isActive: current.isActive, cleared: false };
      }
      return next;
    });
    setError("");
    setNotice(`${label} staged for ${visible.length} categories. Review, then save.`);
  }

  async function saveChanges() {
    if (changedRows.length === 0) return;
    const firstError = Object.values(rowErrors)[0];
    if (firstError) {
      setError(firstError);
      return;
    }
    const rules = changedRows.map((row) => {
      const draft = draftFor(row);
      if (draft.cleared) {
        return { categoryId: row.id, commissionType: "PERCENTAGE" as const, commissionValue: 0, isActive: false, remove: true };
      }
      return {
        categoryId: row.id,
        commissionType: draft.commissionType,
        commissionValue: Number(draft.commissionValue),
        isActive: draft.isActive,
      };
    });

    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/seller-commissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not save commission rules.");
      setNotice(`${result.saved} categor${result.saved === 1 ? "y" : "ies"} saved. New supplier products will use these defaults.`);
      await load();
      void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save commission rules.");
    } finally {
      setSaving(false);
    }
  }

  function discardChanges() {
    if (changedRows.length === 0) return;
    if (!window.confirm(`Discard ${changedRows.length} unsaved change(s)?`)) return;
    setDrafts(Object.fromEntries(categories.map((row) => [row.id, draftFromRule(row.rule)])));
    setNotice("Unsaved changes discarded.");
    setError("");
  }

  const calcRow = categories.find((row) => row.id === calcCategoryId) ?? null;
  const calcResult = (() => {
    const price = Number(calcPrice);
    if (!calcRow || !Number.isFinite(price) || price <= 0) return null;
    const draft = draftFor(calcRow);
    const rate = draft.cleared || draft.commissionValue.trim() === "" ? 0 : Number(draft.commissionValue);
    if (!Number.isFinite(rate) || rate < 0) return null;
    const commission = draft.commissionType === "PERCENTAGE" ? (price * rate) / 100 : rate;
    return { commission, payout: price - commission, usesDefault: rate === 0 };
  })();

  function formatInr(value: number) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
  }

  function exportCsv() {
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const header = ["Category", "Parent", "Type", "Value", "Active"];
    const rows = categories.map((row) => {
      const draft = draftFor(row);
      return [
        row.name,
        row.parentName ?? "",
        draft.cleared ? "" : draft.commissionType,
        draft.cleared ? "" : draft.commissionValue,
        draft.cleared ? "no" : draft.isActive ? "yes" : "no",
      ];
    });
    const csv = [header, ...rows].map((line) => line.map(escape).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `seller-commission-defaults-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${summary.changed > 0 ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : summary.unset > 0 ? "border-amber-600/40 bg-[#1a1408] text-amber-200" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>
          {summary.changed > 0
            ? `${summary.changed} unsaved commission change(s). Save to apply them to new supplier products.`
            : summary.unset > 0
              ? `${summary.unset} categor${summary.unset === 1 ? "y has" : "ies have"} no default, so products there use 0%.`
              : "Every category has a commission default."}
        </span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · defaults</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111111] to-[#111111] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Commission brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          {summary.total} categories · {summary.withRule} with an active default · {summary.unset} at 0% · {summary.changed} unsaved.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Categories", value: summary.total, onClick: () => setFilter("ALL") },
          { label: "Rules active", value: summary.withRule, onClick: () => setFilter("SET") },
          { label: "Using 0% (not set)", value: summary.unset, onClick: () => setFilter("UNSET") },
          { label: "Unsaved changes", value: summary.changed, onClick: () => setFilter("CHANGED") },
        ].map((card) => (
          <button key={card.label} type="button" onClick={card.onClick} className="border border-[#B99A68]/25 bg-[#111111] p-5 text-left transition hover:border-[#D9BD8D]/70">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#A7A198]">{card.label}</p>
            <p className="mt-3 font-display text-3xl text-[#D9BD8D]">{card.value.toLocaleString("en-IN")}</p>
          </button>
        ))}
      </section>

      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="border border-emerald-700/30 bg-emerald-950/20 p-3 text-sm text-emerald-300">{notice}</p>}

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="border border-[#B99A68]/25 bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Commission calculator</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
              Category
              <select className={`${inputClass} mt-2`} value={calcCategoryId} onChange={(event) => setCalcCategoryId(event.target.value)}>
                <option value="">Select category</option>
                {categories.map((row) => (
                  <option key={row.id} value={row.id}>{row.parentName ? `${row.parentName} › ` : ""}{row.name}</option>
                ))}
              </select>
            </label>
            <label className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
              Selling price (INR)
              <input type="number" min="0" step="0.01" className={`${inputClass} mt-2`} value={calcPrice} onChange={(event) => setCalcPrice(event.target.value)} placeholder="e.g. 1499" />
            </label>
          </div>
          {calcResult ? (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-[#A7A198]">Commission to JEEVA</dt>
              <dd className="text-right text-[#D9BD8D]">{formatInr(calcResult.commission)}</dd>
              <dt className="text-[#A7A198]">Supplier share (before shipping)</dt>
              <dd className="text-right text-[#D9BD8D]">{formatInr(calcResult.payout)}</dd>
              {calcResult.usesDefault && <dd className="col-span-2 text-xs text-amber-300">This category has no commission set, so it is 0%.</dd>}
            </dl>
          ) : (
            <p className="mt-4 text-xs text-[#8F887E]">Pick a category and enter a price to see the split.</p>
          )}
          <p className="mt-3 text-[10px] leading-5 text-[#777168]">Uses unsaved values if you have them. Shipping and settlement mode are not included.</p>
        </div>

        <div className="border border-[#B99A68]/25 bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Recent saves</p>
          {history.length === 0 ? (
            <p className="mt-4 text-xs text-[#8F887E]">No saves yet.</p>
          ) : (
            <ul className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1 text-xs text-[#A7A198]">
              {history.map((entry) => (
                <li key={entry.id} className="flex justify-between gap-3 border-b border-[#B99A68]/10 pb-2">
                  <span>{new Date(entry.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span>{entry.actor}{entry.count !== null ? ` · ${entry.count} change(s)` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="border border-[#B99A68]/25 bg-[#111111] p-5 sm:p-7">
        <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_200px]">
          <label className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
            Search category
            <input className={`${inputClass} mt-2`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Type a category or parent name" />
          </label>
          <label className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
            Show
            <select className={`${inputClass} mt-2`} value={filter} onChange={(event) => setFilter(event.target.value as FilterMode)}>
              <option value="ALL">All categories</option>
              <option value="SET">Rule set</option>
              <option value="UNSET">Not set (0%)</option>
              <option value="CHANGED">Unsaved changes</option>
            </select>
          </label>
        </div>

        <div className="mb-5 grid gap-3 border border-[#B99A68]/20 bg-[#090909] p-4 sm:grid-cols-[160px_1fr_auto] sm:items-end">
          <label className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
            Bulk type
            <select className={`${inputClass} mt-2`} value={bulkType} onChange={(event) => setBulkType(event.target.value as "PERCENTAGE" | "FIXED")}>
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FIXED">Fixed (INR)</option>
            </select>
          </label>
          <label className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
            Set this value on all visible categories
            <input type="number" min="0" step="0.01" className={`${inputClass} mt-2`} value={bulkValue} onChange={(event) => setBulkValue(event.target.value)} placeholder="e.g. 12" />
          </label>
          <button type="button" className={buttonClass} onClick={applyBulk} disabled={visible.length === 0}>Stage for {visible.length} visible</button>
        </div>

        {loading ? (
          <p className="text-sm text-[#A7A198]">Loading categories…</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-[#A7A198]">No categories match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
                <tr className="border-b border-[#B99A68]/20">
                  <th className="py-3 pr-4 font-normal">Sr. No.</th>
                  <th className="py-3 pr-4 font-normal">Category</th>
                  <th className="py-3 pr-4 font-normal">Saved default</th>
                  <th className="py-3 pr-4 font-normal">Type</th>
                  <th className="py-3 pr-4 font-normal">Value</th>
                  <th className="py-3 pr-4 font-normal">Active</th>
                  <th className="py-3 font-normal">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row, index) => {
                  const draft = draftFor(row);
                  const changed = changedIds.has(row.id);
                  const rowError = rowErrors[row.id];
                  return (
                    <tr key={row.id} className={`border-b border-[#B99A68]/10 align-top ${changed ? "bg-[#1a160f]" : ""}`}>
                      <td className="py-3 pr-4 tabular-nums text-xs text-[#777168]">{index + 1}</td>
                      <td className="py-3 pr-4">
                        <p className="text-[#F5F0E7]">{row.name}</p>
                        <p className="text-xs text-[#8F887E]">{row.parentName ? `in ${row.parentName}` : "Top level"}{row.isActive ? "" : " · category hidden"}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#A7A198]">
                        {formatRule(row.rule)}
                        {row.rule?.updatedBy && <p className="text-[10px] text-[#777168]">by {row.rule.updatedBy}</p>}
                      </td>
                      <td className="py-3 pr-4">
                        {draft.cleared ? (
                          <span className="text-xs text-red-300">Will be cleared</span>
                        ) : (
                          <select className={inputClass} value={draft.commissionType} onChange={(event) => patchDraft(row, { commissionType: event.target.value as "PERCENTAGE" | "FIXED" })}>
                            <option value="PERCENTAGE">%</option>
                            <option value="FIXED">₹ fixed</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={draft.cleared}
                          className={`${inputClass} w-32 ${rowError ? "border-red-400" : ""}`}
                          value={draft.cleared ? "" : draft.commissionValue}
                          placeholder="—"
                          onChange={(event) => patchDraft(row, { commissionValue: event.target.value })}
                        />
                        {rowError && <p className="mt-1 text-[11px] text-red-300">{rowError}</p>}
                      </td>
                      <td className="py-3 pr-4">
                        <input type="checkbox" className="h-4 w-4 accent-[#B99A68]" disabled={draft.cleared} checked={draft.isActive} onChange={(event) => patchDraft(row, { isActive: event.target.checked })} aria-label={`Rule active for ${row.name}`} />
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-2">
                          {changed ? (
                            <button type="button" className={buttonClass} onClick={() => restoreRow(row)}>Undo</button>
                          ) : (
                            row.rule && <button type="button" className={buttonClass} onClick={() => clearRule(row)}>Clear rule</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#B99A68]/20 bg-[#111111] pt-4">
          <p className="text-xs text-[#A7A198]">
            {changedRows.length > 0 ? `${changedRows.length} unsaved change(s).` : "No unsaved changes."} Product commission and supplier commission still win over these defaults.
          </p>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} onClick={exportCsv} disabled={categories.length === 0}>Export CSV</button>
            <button type="button" className={buttonClass} onClick={discardChanges} disabled={changedRows.length === 0 || saving}>Discard</button>
            <button type="button" className={primaryButton} onClick={saveChanges} disabled={changedRows.length === 0 || saving || Object.keys(rowErrors).length > 0}>
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
