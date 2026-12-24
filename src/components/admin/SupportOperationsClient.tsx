"use client";

import { useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

type Message = { id: string; body: string; fromStaff: boolean; createdAt: string };
type Ticket = { id: string; email: string; subject: string; orderRef: string | null; status: string; createdAt: string; updatedAt: string; messages: Message[] };

const STATUSES = ["OPEN", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"];
const TONE: Record<string, string> = {
  OPEN: "border-amber-500/40 text-amber-800",
  PENDING_CUSTOMER: "border-sky-500/40 text-sky-800",
  RESOLVED: "border-emerald-600/40 text-emerald-800",
  CLOSED: "border-stone-500/40 text-stone-300",
};
const when = (v: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
const label = (v: string) => v.replaceAll("_", " ").toLowerCase();
const field = "w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";

export default function SupportOperationsClient({ initial }: { initial: Ticket[] }) {
  const [tickets, setTickets] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("OPEN_QUEUE");
  const [selectedId, setSelectedId] = useState(initial[0]?.id || "");
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [statusDraft, setStatusDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");

  const selected = tickets.find((t) => t.id === selectedId);
  const filtered = useMemo(
    () =>
      tickets.filter((t) => {
        const q = query.trim().toLowerCase();
        const match = !q || [t.subject, t.email, t.orderRef || "", t.id].some((x) => x.toLowerCase().includes(q));
        return match && (filter === "ALL" || t.status === filter || (filter === "OPEN_QUEUE" && ["OPEN", "PENDING_CUSTOMER"].includes(t.status)));
      }),
    [tickets, query, filter],
  );
  const open = tickets.filter((t) => ["OPEN", "PENDING_CUSTOMER"].includes(t.status)).length;
  const closedCount = tickets.length - open;
  const currentStatus = selected ? (statusDraft || selected.status) : "";

  function select(id: string) {
    setSelectedId(id);
    setMessage("");
    setReply("");
    setNote("");
    setStatusDraft("");
  }

  async function act(body: Record<string, string>) {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/support/" + encodeURIComponent(selected.id), {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Support action failed.");
      setTickets((current) =>
        current.map((t) =>
          t.id === selected.id
            ? {
                ...t,
                status: data.status,
                updatedAt: new Date().toISOString(),
                messages: body.action === "REPLY"
                  ? [...t.messages, { id: data.messageId, body: body.message ?? "", fromStaff: true, createdAt: new Date().toISOString() }]
                  : t.messages,
              }
            : t,
        ),
      );
      setReply("");
      setNote("");
      setStatusDraft("");
      setMessageTone("ok");
      setMessage(
        body.action === "REPLY"
          ? "Reply saved and email notification queued. Delivery will be confirmed by the notification worker."
          : "Ticket status updated and audit logged.",
      );
    } catch (error) {
      setMessageTone("error");
      setMessage(error instanceof Error ? error.message : "Support action failed.");
    } finally {
      setBusy(false);
    }
  }

  const replyLocked = !selected || ["CLOSED", "RESOLVED"].includes(selected.status);

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Customer care · Operations"
        title="Support desk"
        description="Reply to customers, control ticket status and keep an owner audit trail."
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${open ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{open ? `${open} customer tickets need a reply or are waiting on the customer` : "No open customer tickets right now"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · customer care</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Support brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {tickets.length} tickets loaded · {open} open or waiting · {closedCount} resolved or closed.
        </p>
      </section>

      <section aria-label="Ticket summary" className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "All loaded", value: tickets.length, hint: "Latest 200 tickets" },
          { label: "Open / waiting", value: open, hint: "Needs a reply or customer response" },
          { label: "Resolved / closed", value: closedCount, hint: "Completed conversations" },
        ].map((card) => (
          <article key={card.label} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{card.label}</p>
            <p className="mt-3 font-display text-3xl tabular-nums text-[#0A0A0A]">{card.value}</p>
            <p className="mt-2 text-[11px] text-[#8A8A8A]">{card.hint}</p>
          </article>
        ))}
      </section>

      {message && (
        <div role="status" aria-live="polite" className={`mt-4 border px-4 py-3 text-sm ${messageTone === "ok" ? "border-emerald-700/40 bg-emerald-50/20 text-emerald-800" : "border-red-500/30 bg-red-50/20 text-red-800"}`}>
          {message}
        </div>
      )}

      <section className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.9fr)]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ticket, email or order reference" aria-label="Search tickets" className={`${field} bg-[#FFFFFF] px-4 py-3`} />
            <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter tickets" className="border border-[#0A0A0A]/25 bg-[#FFFFFF] px-3 py-3 text-sm text-[#0A0A0A] [color-scheme:dark]">
              <option value="OPEN_QUEUE">Open queue</option>
              <option value="OPEN">Open</option>
              <option value="PENDING_CUSTOMER">Waiting for customer</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
              <option value="ALL">All statuses</option>
            </select>
          </div>

          <ul className="space-y-2">
            {filtered.map((t, index) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => select(t.id)}
                  aria-current={selectedId === t.id ? "true" : undefined}
                  className={`w-full border p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] ${selectedId === t.id ? "border-[#0A0A0A] bg-[#F5F5F5]" : "border-black/10 bg-[#FFFFFF] hover:border-[#0A0A0A]/40"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 tabular-nums text-xs text-[#8A8A8A]">#{index + 1}</span>
                      <strong className="truncate text-sm font-medium">{t.subject}</strong>
                    </span>
                    <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${TONE[t.status] ?? "border-stone-500/40 text-stone-300"}`}>{label(t.status)}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#5C5C5C]">{t.email}{t.orderRef ? ` · Order ${t.orderRef}` : ""}</p>
                  <p className="mt-2 line-clamp-2 text-xs text-[#8A8A8A]">{t.messages[t.messages.length - 1]?.body.slice(0, 140) || "No message"}</p>
                </button>
              </li>
            ))}
            {!filtered.length && <li className="border border-dashed border-[#0A0A0A]/25 p-10 text-center text-sm text-[#5C5C5C]">No tickets match this view.</li>}
          </ul>
        </div>

        <aside aria-label="Ticket conversation" className="h-fit border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5 xl:sticky xl:top-6">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Conversation</p>
                  <h2 className="mt-2 font-display text-2xl">{selected.subject}</h2>
                  <p className="mt-2 text-xs text-[#5C5C5C]">{selected.email} · {selected.orderRef || "No order reference"}</p>
                </div>
                <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${TONE[selected.status] ?? "border-stone-500/40 text-stone-300"}`}>{label(selected.status)}</span>
              </div>

              <div className="mt-5 max-h-[420px] space-y-3 overflow-y-auto pr-1">
                {selected.messages.map((m) => (
                  <div key={m.id} className={`border p-3 text-sm ${m.fromStaff ? "ml-6 border-[#0A0A0A]/30 bg-[#F5F5F5]" : "mr-6 border-black/10 bg-[#EFEFEF]"}`}>
                    <div className="flex justify-between gap-2 text-[10px] uppercase tracking-wider text-[#5C5C5C]">
                      <span>{m.fromStaff ? "JEEVA support" : "Customer"}</span>
                      <span>{when(m.createdAt)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap leading-6">{m.body}</p>
                  </div>
                ))}
                {!selected.messages.length && <p className="text-sm text-[#8A8A8A]">No messages yet.</p>}
              </div>

              <div className="mt-5 border-t border-[#0A0A0A]/15 pt-5">
                <label className="grid gap-2 text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
                  Reply to customer
                  <textarea
                    rows={4}
                    maxLength={3000}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    disabled={replyLocked}
                    placeholder={replyLocked ? "This ticket is closed or resolved. Reopen it to reply." : "Write a clear and helpful reply…"}
                    className={`${field} normal-case tracking-normal`}
                  />
                </label>
                <div className="mt-2 flex items-center justify-between text-[10px] text-[#8A8A8A]"><span>{reply.length}/3000</span></div>
                <button
                  type="button"
                  disabled={busy || reply.trim().length < 2 || replyLocked}
                  onClick={() => void act({ action: "REPLY", message: reply.trim() })}
                  className="mt-3 w-full bg-[#0A0A0A] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? "Saving…" : "Send reply & queue email"}
                </button>
              </div>

              <div className="mt-6 space-y-3 border-t border-[#0A0A0A]/15 pt-5">
                <label className="grid gap-2 text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
                  Ticket status
                  <select id="support-status" value={currentStatus} onChange={(e) => setStatusDraft(e.target.value)} className={`${field} normal-case tracking-normal [color-scheme:dark]`}>
                    {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                  </select>
                </label>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Internal status note (optional)" aria-label="Internal status note" className={field} />
                <button
                  type="button"
                  disabled={busy || currentStatus === selected.status}
                  onClick={() => void act({ action: "STATUS", status: currentStatus, note })}
                  className="w-full border border-[#0A0A0A]/50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#0A0A0A] transition hover:border-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Update status
                </button>
              </div>

              <p className="mt-5 text-[11px] leading-5 text-[#8A8A8A]">Email is queued, not guaranteed delivered. Every reply and status change is recorded in the owner audit log.</p>
            </>
          ) : (
            <p className="text-sm text-[#8A8A8A]">Select a ticket to view the conversation.</p>
          )}
        </aside>
      </section>
    </main>
  );
}
