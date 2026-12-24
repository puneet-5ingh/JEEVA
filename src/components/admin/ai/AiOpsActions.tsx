"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const button = "border border-[#B99A68]/50 px-3 py-2 text-xs text-[#E8D8BD] transition hover:bg-[#B99A68]/10 disabled:cursor-not-allowed disabled:opacity-50";
const quietButton = "border border-white/15 px-3 py-2 text-xs text-[#CFC6B8] transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50";
const input = "w-full border border-white/15 bg-[#0d0d0d] px-3 py-2 text-sm text-[#F5F0E7] placeholder:text-[#6f6a62] focus:border-[#B99A68]/60 focus:outline-none";

async function callApi(url: string, method: "POST" | "PATCH", body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const response = await fetch(url, { method, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok, data };
}

function Message({ text, tone }: { text: string; tone: "error" | "ok" }) {
  if (!text) return null;
  return <p role={tone === "error" ? "alert" : "status"} className={`mt-2 text-xs ${tone === "error" ? "text-red-300" : "text-emerald-200"}`}>{text}</p>;
}

export function SyncRegistryButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "ok" }>({ text: "", tone: "ok" });
  async function run() {
    setBusy(true);
    setMsg({ text: "", tone: "ok" });
    const { ok, data } = await callApi("/api/admin/ai/registry/sync", "POST", {});
    setBusy(false);
    if (!ok) return setMsg({ text: String(data.error ?? "Sync nahi hua."), tone: "error" });
    setMsg({ text: `Sync ho gaya: ${String(data.created)} naye, ${String(data.updated)} update, ${String(data.unchanged)} same.`, tone: "ok" });
    router.refresh();
  }
  return <div><button type="button" className={button} disabled={busy} onClick={() => void run()}>{busy ? "Sync ho raha hai…" : "Registry sync karo"}</button><Message {...msg} /></div>;
}

export function PauseToggle({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    if (!paused && !window.confirm("Saare AI kaam rok dein? Worker koi naya kaam shuru nahi karega.")) return;
    setBusy(true);
    setError("");
    const { ok, data } = await callApi("/api/admin/ai/pause", "POST", { paused: !paused });
    setBusy(false);
    if (!ok) return setError(String(data.error ?? "Badlav nahi hua."));
    router.refresh();
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void toggle()} className={paused ? button : "border border-red-400/60 px-3 py-2 text-xs text-red-100 transition hover:bg-red-500/10 disabled:opacity-50"}>
        {paused ? "Resume karo" : "Pause all"}
      </button>
      <Message text={error} tone="error" />
    </div>
  );
}

export function TestApprovalButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    const { ok, data } = await callApi("/api/admin/ai/approvals", "POST", {});
    setBusy(false);
    if (!ok) return setError(String(data.error ?? "Test request nahi bani."));
    router.refresh();
  }
  return <div><button type="button" className={quietButton} disabled={busy} onClick={() => void run()}>{busy ? "Ban rahi hai…" : "Test request banao"}</button><Message text={error} tone="error" /></div>;
}

export function ApprovalDecisionForm({ id }: { id: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "ok" }>({ text: "", tone: "ok" });
  async function decide(decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED") {
    if (!/^\d{6}$/.test(code)) return setMsg({ text: "Pehle authenticator app ka 6 digit code daalo.", tone: "error" });
    setBusy(true);
    setMsg({ text: "", tone: "ok" });
    const { ok, data } = await callApi(`/api/admin/ai/approvals/${encodeURIComponent(id)}/decision`, "POST", { decision, code, note: note || undefined });
    setBusy(false);
    if (!ok) return setMsg({ text: String(data.error ?? "Faisla save nahi hua."), tone: "error" });
    setCode("");
    setNote("");
    router.refresh();
  }
  return (
    <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
      <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
        <input className={input} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="2FA code" aria-label="Authenticator code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        <input className={input} maxLength={1000} placeholder="Note (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={button} onClick={() => void decide("APPROVED")}>Approve</button>
        <button type="button" disabled={busy} className={quietButton} onClick={() => void decide("CHANGES_REQUESTED")}>Changes maango</button>
        <button type="button" disabled={busy} className="border border-red-400/50 px-3 py-2 text-xs text-red-100 transition hover:bg-red-500/10 disabled:opacity-50" onClick={() => void decide("REJECTED")}>Reject</button>
      </div>
      <Message {...msg} />
    </div>
  );
}

export type AgentOption = { id: string; name: string; department: string; maxLevel: string };

export function TaskCreateForm({ agents }: { agents: AgentOption[] }) {
  const router = useRouter();
  const [agentId, setAgentId] = useState(agents[0]?.id ?? "");
  const [objective, setObjective] = useState("");
  const [instructions, setInstructions] = useState("");
  const [priority, setPriority] = useState(2);
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "ok" }>({ text: "", tone: "ok" });
  if (agents.length === 0) return <p className="text-sm text-[#A7A198]">Pehle registry sync karo, phir agents ko kaam de sakte ho.</p>;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMsg({ text: "", tone: "ok" });
    const { ok, data } = await callApi("/api/admin/ai/tasks", "POST", { agentId, objective, instructions, priority, deadline: deadline || null });
    setBusy(false);
    if (!ok) return setMsg({ text: String(data.error ?? "Task nahi bana."), tone: "error" });
    setObjective("");
    setInstructions("");
    setDeadline("");
    setMsg({ text: data.deduped ? "Ye task pehle se tha; naya nahi bana." : "Task line mein lag gaya.", tone: "ok" });
    router.refresh();
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="grid gap-3">
      <label className="grid gap-1 text-xs text-[#A7A198]">Agent
        <select className={input} value={agentId} onChange={(e) => setAgentId(e.target.value)}>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.department} · {a.name} ({a.maxLevel})</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-[#A7A198]">Kaam (objective)
        <input className={input} required minLength={5} maxLength={300} value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Jaise: atke hue orders ki list banao" />
      </label>
      <label className="grid gap-1 text-xs text-[#A7A198]">Instructions (optional)
        <textarea className={`${input} min-h-[80px]`} maxLength={4000} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs text-[#A7A198]">Priority
          <select className={input} value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
            <option value={0}>P0 · sabse urgent</option><option value={1}>P1</option><option value={2}>P2 · normal</option><option value={3}>P3 · jab time ho</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs text-[#A7A198]">Deadline (optional)
          <input className={input} type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
      </div>
      <div><button type="submit" className={button} disabled={busy}>{busy ? "Ban raha hai…" : "Task line mein lagao"}</button><Message {...msg} /></div>
    </form>
  );
}

export function TaskActionButtons({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canCancel = ["QUEUED", "BLOCKED", "RUNNING", "WAITING_APPROVAL", "ESCALATED"].includes(status);
  const canRequeue = status === "ESCALATED" || status === "FAILED";
  if (!canCancel && !canRequeue) return null;
  async function move(to: "CANCELLED" | "QUEUED") {
    if (to === "CANCELLED" && !window.confirm("Ye task cancel karein?")) return;
    setBusy(true);
    setError("");
    const { ok, data } = await callApi(`/api/admin/ai/tasks/${encodeURIComponent(id)}`, "PATCH", { status: to });
    setBusy(false);
    if (!ok) return setError(String(data.error ?? "Badlav nahi hua."));
    router.refresh();
  }
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {canRequeue && <button type="button" className={quietButton} disabled={busy} onClick={() => void move("QUEUED")}>Re-queue</button>}
      {canCancel && <button type="button" className={quietButton} disabled={busy} onClick={() => void move("CANCELLED")}>Cancel</button>}
      <Message text={error} tone="error" />
    </div>
  );
}
