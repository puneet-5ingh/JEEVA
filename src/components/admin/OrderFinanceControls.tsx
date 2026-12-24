"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Payment = { id: string; provider: "RAZORPAY" | "COD"; status: string; amount: string; providerPaymentId: string | null };
type ReturnOption = { id: string; status: string; title: string; quantity: number };
export default function OrderFinanceControls({ orderId, payments, returns, demo, delivered }: { orderId: string; payments: Payment[]; returns: ReturnOption[]; demo: boolean; delivered: boolean }) {
  const router = useRouter();
  const [paymentId,setPaymentId] = useState("");
  const [returnRequestId,setReturnRequestId] = useState("");
  const [amount,setAmount] = useState("");
  const [reason,setReason] = useState("");
  const [manualReference,setManualReference] = useState("");
  const [confirmManual,setConfirmManual] = useState(false);
  const [codConfirm,setCodConfirm] = useState(false);
  const [codNote,setCodNote] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const selected=payments.find(p=>p.id===paymentId);
  const refundable=selected && (selected.status==="CAPTURED" || selected.status==="COD_COLLECTED" || selected.status==="PARTIALLY_REFUNDED");
  async function submitRefund() {
    setError("");setMessage("");
    if(!selected || !refundable || !Number.isFinite(Number(amount)) || Number(amount)<=0 || reason.trim().length<3) {setError("Select an eligible payment, amount and reason.");return;}
    if(selected.provider==="COD" && (!confirmManual || !manualReference.trim())) {setError("Confirm the actual bank transfer and enter its reference.");return;}
    setBusy(true);
    try {
      const response=await fetch("/api/admin/orders/"+encodeURIComponent(orderId)+"/refunds",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({paymentId,returnRequestId:returnRequestId||undefined,amount:Number(amount),reason,confirmManualTransfer:confirmManual,manualReference})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data.error||"Refund could not be submitted.");
      setMessage(data.status==="pending"?"Razorpay refund submitted; gateway processing is pending.":"Refund recorded successfully.");
      setAmount("");setReason("");setManualReference("");setConfirmManual(false);router.refresh();
    } catch(e) {setError(e instanceof Error?e.message:"Refund request failed.");}
    finally {setBusy(false);}
  }
  async function collectCod(p:Payment) {
    setError("");setMessage("");setBusy(true);
    try {
      const response=await fetch("/api/admin/orders/"+encodeURIComponent(orderId)+"/cod-collection",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({paymentId:p.id,confirmedCashReceived:true,note:codNote})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data.error||"COD reconciliation failed.");
      setMessage("COD cash collection recorded.");setCodConfirm(false);setCodNote("");router.refresh();
    } catch(e) {setError(e instanceof Error?e.message:"COD reconciliation failed.");}
    finally {setBusy(false);}
  }
  return <div className="mt-5 space-y-5 border-t border-[#0A0A0A]/20 pt-5">
    <div><h3 className="text-sm font-semibold text-[#0A0A0A]">Refund operations</h3>
      {!demo && payments.some(p=>p.status==="CAPTURED"||p.status==="COD_COLLECTED"||p.status==="PARTIALLY_REFUNDED") ? <>
        <label className="mt-3 block text-xs text-[#5C5C5C]">Payment record</label>
        <select value={paymentId} onChange={e=>setPaymentId(e.target.value)} className="mt-1 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-3 text-sm text-[#333333]"><option value="">Select payment</option>{payments.filter(p=>p.status==="CAPTURED"||p.status==="COD_COLLECTED"||p.status==="PARTIALLY_REFUNDED").map(p=><option key={p.id} value={p.id}>{p.provider} · {p.status} · ₹{p.amount}</option>)}</select>
        <select value={returnRequestId} onChange={e=>setReturnRequestId(e.target.value)} className="mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-3 text-sm text-[#333333]"><option value="">General refund (not linked to a return)</option>{returns.filter(r=>r.status==="RECEIVED"||r.status==="COMPLETED").map(r=><option key={r.id} value={r.id}>{r.title} × {r.quantity} · {r.status}</option>)}</select>
        <input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Refund amount (INR)" className="mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-3 text-sm text-[#333333]"/>
        <textarea rows={2} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Refund reason" className="mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-3 text-sm text-[#333333]"/>
        {selected?.provider==="COD" && <div className="space-y-2 border border-[#0A0A0A]/20 p-3"><input value={manualReference} onChange={e=>setManualReference(e.target.value)} placeholder="Actual bank transfer / UTR reference" className="w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2 text-sm text-[#333333]"/><label className="flex gap-2 text-xs text-[#5C5C5C]"><input type="checkbox" checked={confirmManual} onChange={e=>setConfirmManual(e.target.checked)}/> I confirm the refund was actually transferred to the customer.</label></div>}
        <button type="button" disabled={busy} onClick={submitRefund} className="bg-[#0A0A0A] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-40">{busy?"Submitting...":"Submit refund"}</button>
      </> : <p className="mt-2 text-xs text-[#8A8A8A]">{demo?"Demo order: read-only.":"No captured / collected payment is currently refundable."}</p>}
    </div>
    {delivered && payments.filter(p=>p.provider==="COD"&&p.status==="COD_PENDING").map(p=><div key={p.id} className="border border-[#0A0A0A]/25 p-3"><h3 className="text-sm font-semibold text-[#0A0A0A]">COD cash reconciliation · ₹{p.amount}</h3><label className="mt-3 flex gap-2 text-xs text-[#5C5C5C]"><input type="checkbox" checked={codConfirm} onChange={e=>setCodConfirm(e.target.checked)}/> I confirm the courier / customer cash has actually been received.</label><input value={codNote} onChange={e=>setCodNote(e.target.value)} placeholder="Settlement evidence (required): bank UTR / receipt reference" className="mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2 text-sm text-[#333333]"/><button type="button" disabled={busy||!codConfirm||demo||codNote.trim().length<10} onClick={()=>collectCod(p)} className="mt-3 border border-[#0A0A0A]/40 px-3 py-2 text-xs text-[#0A0A0A] disabled:opacity-40">{busy?"Saving...":"Confirm COD collected"}</button><p className="mt-2 text-[10px] text-[#8A8A8A]">Courier-shipped orders are settled under Finance → COD remittances.</p></div>)}
    {message&&<p role="status" className="text-xs text-ok">{message}</p>}
    {error&&<p role="alert" className="text-xs text-alert">{error}</p>}
    <p className="text-[10px] text-[#8A8A8A]">Razorpay refunds are submitted to the live gateway. COD refunds are recorded only after your manual transfer confirmation. COD collection is not inferred from delivery.</p>
  </div>;
}
