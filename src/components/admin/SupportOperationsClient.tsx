"use client";

import { useMemo, useState } from "react";

type Message = { id: string; body: string; fromStaff: boolean; createdAt: string };
type Ticket = { id: string; email: string; subject: string; orderRef: string | null; status: string; createdAt: string; updatedAt: string; messages: Message[] };
const when = (v: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));

export default function SupportOperationsClient({ initial }: { initial: Ticket[] }) {
  const [tickets, setTickets] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("OPEN_QUEUE");
  const [selectedId, setSelectedId] = useState(initial[0]?.id || "");
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const selected = tickets.find(t => t.id === selectedId);
  const filtered = useMemo(() => tickets.filter(t => {
    const q = query.trim().toLowerCase();
    const match = !q || [t.subject,t.email,t.orderRef||"",t.id].some(x=>x.toLowerCase().includes(q));
    return match && (filter === "ALL" || t.status === filter || (filter === "OPEN_QUEUE" && ["OPEN","PENDING_CUSTOMER"].includes(t.status)));
  }), [tickets,query,filter]);
  const open = tickets.filter(t=>["OPEN","PENDING_CUSTOMER"].includes(t.status)).length;

  async function act(body: Record<string,string>) {
    if (!selected) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/support/"+encodeURIComponent(selected.id), { method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Support action failed.");
      setTickets(current => current.map(t => t.id === selected.id ? {...t,status:data.status,updatedAt:new Date().toISOString(),messages:body.action==="REPLY" ? [...t.messages,{id:data.messageId,body:body.message ?? "",fromStaff:true,createdAt:new Date().toISOString()}] : t.messages} : t));
      setReply(""); setNote(""); setMessage(body.action==="REPLY" ? "Reply saved and email notification queued. Delivery will be confirmed by the notification worker." : "Ticket status updated and audit logged.");
    } catch(error) { setMessage(error instanceof Error ? error.message : "Support action failed."); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-7xl space-y-6 p-5 text-[#F5F0E7] sm:p-8">
    <header><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">Customer care / Operations</p><h1 className="mt-2 font-display text-4xl">Support desk</h1><p className="mt-2 text-sm text-[#A7A198]">Reply to customers, control ticket status and maintain an owner audit trail.</p></header>
    <section className="grid gap-3 sm:grid-cols-3">{[["All loaded",tickets.length],["Open / waiting",open],["Resolved / closed",tickets.length-open]].map(([k,v])=><div key={String(k)} className="border border-white/10 bg-[#111] p-4"><p className="text-xs text-[#888]">{k}</p><p className="mt-2 text-2xl text-[#E7C990]">{v}</p></div>)}</section>
    {message&&<div role="status" className="border border-[#B99A68]/30 bg-[#171512] px-4 py-3 text-sm">{message}</div>}
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,.9fr)]">
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search ticket, email, order reference..." className="min-w-0 flex-1 border border-white/15 bg-[#111] px-4 py-3 text-sm"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="border border-white/15 bg-[#111] px-3 py-3 text-sm"><option value="OPEN_QUEUE">Open queue</option><option value="OPEN">Open</option><option value="PENDING_CUSTOMER">Waiting for customer</option><option value="RESOLVED">Resolved</option><option value="CLOSED">Closed</option><option value="ALL">All statuses</option></select></div>
        <div className="space-y-2">{filtered.map(t=><button key={t.id} onClick={()=>{setSelectedId(t.id);setMessage("");}} className={`w-full border p-4 text-left transition ${selectedId===t.id?"border-[#B99A68] bg-[#191711]":"border-white/10 bg-[#111] hover:border-white/30"}`}><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{t.subject}</strong><span className="text-[10px] uppercase tracking-wider text-[#D9BD8D]">{t.status.replaceAll("_"," ")}</span></div><p className="mt-1 text-xs text-[#A7A198]">{t.email} {t.orderRef?"· Order "+t.orderRef:""}</p><p className="mt-2 text-xs text-[#777]">{t.messages[t.messages.length - 1]?.body.slice(0,140)||"No message"} · {when(t.updatedAt)}</p></button>)}{!filtered.length&&<div className="border border-dashed border-white/15 p-10 text-center text-sm text-[#888]">No tickets match this view.</div>}</div>
      </div>
      <aside className="h-fit border border-[#B99A68]/25 bg-[#111] p-5">
        {selected ? <><p className="text-[10px] uppercase tracking-[.2em] text-[#B99A68]">Ticket conversation</p><h2 className="mt-2 font-display text-2xl">{selected.subject}</h2><p className="mt-2 text-xs text-[#A7A198]">{selected.email} · {selected.orderRef||"No order reference"} · {selected.status.replaceAll("_"," ")}</p>
          <div className="mt-5 max-h-[420px] space-y-3 overflow-y-auto">{selected.messages.map(m=><div key={m.id} className={`border p-3 text-sm ${m.fromStaff?"ml-5 border-[#B99A68]/30 bg-[#191711]":"mr-5 border-white/10 bg-[#090909]"}`}><div className="flex justify-between gap-2 text-[10px] uppercase text-[#A7A198]"><span>{m.fromStaff?"JEEVA support":"Customer"}</span><span>{when(m.createdAt)}</span></div><p className="mt-2 whitespace-pre-wrap">{m.body}</p></div>)}</div>
          <label className="mt-5 block text-xs text-[#A7A198]">Reply to customer<textarea rows={4} maxLength={3000} value={reply} onChange={e=>setReply(e.target.value)} className="mt-2 w-full border border-white/15 bg-[#090909] p-3 text-sm" placeholder="Write a clear and helpful reply..."/></label>
          <button disabled={busy||reply.trim().length<2||["CLOSED","RESOLVED"].includes(selected.status)} onClick={()=>void act({action:"REPLY",message:reply.trim()})} className="mt-3 w-full bg-[#C7A46B] px-4 py-3 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-40">{busy?"Saving...":"Send reply & queue email"}</button>
          <div className="mt-5 border-t border-white/10 pt-4"><label className="block text-xs text-[#A7A198]">Ticket status<select id="support-status" defaultValue={selected.status} key={selected.id+selected.status} className="mt-2 w-full border border-white/15 bg-[#090909] p-3 text-sm">{["OPEN","PENDING_CUSTOMER","RESOLVED","CLOSED"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label><input value={note} onChange={e=>setNote(e.target.value)} maxLength={300} placeholder="Internal status note (optional)" className="mt-2 w-full border border-white/15 bg-[#090909] p-3 text-sm"/><button disabled={busy} onClick={()=>{const el=document.getElementById("support-status") as HTMLSelectElement|null;if(el&&el.value!==selected.status)void act({action:"STATUS",status:el.value,note});}} className="mt-2 w-full border border-[#B99A68]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#E7C990] disabled:opacity-40">Update ticket status</button></div>
          <p className="mt-4 text-[10px] leading-5 text-[#777]">Email is queued, not guaranteed delivered. Every reply and status change is recorded in the owner audit log.</p>
        </> : <p className="text-sm text-[#888]">Select a ticket to view the conversation.</p>}
      </aside>
    </section>
  </main>;
}
