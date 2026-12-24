"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const input = "w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-4 py-3 text-center text-lg tracking-[0.4em] text-white outline-none focus:border-[#0A0A0A]";
const btn = "w-full bg-[#0A0A0A] px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#0A0A0A] disabled:opacity-40";
const link = "text-xs text-[#0A0A0A] underline underline-offset-4";

async function call(body: Record<string, unknown>) {
  const response = await fetch("/api/admin/auth/two-factor", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, data };
}

/** Second step of owner sign-in: enrol an authenticator (first time) or verify a code. */
export default function TwoFactorClient({ enrolled, email, next }: { enrolled: boolean; email: string; next: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"code" | "recovery">("code");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);

  function handle(result: Awaited<ReturnType<typeof call>>) {
    if (result.status === 401 || result.status === 429) {
      setError(String(result.data.error ?? "Please sign in again."));
      setTimeout(() => router.replace("/admin/login"), 2500);
      return false;
    }
    if (!result.ok) {
      setError(String(result.data.error ?? "Something went wrong."));
      return false;
    }
    return true;
  }

  async function startSetup() {
    setBusy(true);
    setError("");
    const result = await call({ action: "enrolStart" });
    setBusy(false);
    if (handle(result)) setSetup({ secret: String(result.data.secret), uri: String(result.data.otpauthUri) });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const action = !enrolled ? "enrolConfirm" : mode === "code" ? "verify" : "recovery";
    const result = await call({ action, code });
    setBusy(false);
    if (!handle(result)) {
      setCode("");
      return;
    }
    if (Array.isArray(result.data.recoveryCodes)) {
      setRecoveryCodes(result.data.recoveryCodes as string[]);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  if (recoveryCodes) {
    return (
      <div className="space-y-5">
        <h1 className="font-display text-3xl">Save your recovery codes</h1>
        <p className="text-sm text-[#5C5C5C]">Two-factor is now on. If you lose your phone, each code below signs you in <strong>once</strong>. They will never be shown again. Store them offline (printed, or in a password manager), not in email or chat.</p>
        <ol className="grid grid-cols-2 gap-2 border border-[#0A0A0A]/30 bg-[#EFEFEF] p-4 font-mono text-sm">
          {recoveryCodes.map((c) => <li key={c}>{c}</li>)}
        </ol>
        <div className="flex gap-3">
          <button type="button" className="border border-[#0A0A0A]/50 px-3 py-2 text-xs text-[#0A0A0A]" onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join("\n"))}>Copy</button>
          <button type="button" className="border border-[#0A0A0A]/50 px-3 py-2 text-xs text-[#0A0A0A]" onClick={() => window.print()}>Print</button>
        </div>
        <label className="flex items-start gap-2 text-sm text-[#333333]"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-1" /> I have saved these codes somewhere safe.</label>
        <button type="button" className={btn} disabled={!saved} onClick={() => { router.replace(next); router.refresh(); }}>Continue to admin</button>
      </div>
    );
  }

  if (!enrolled && !setup) {
    return (
      <div className="space-y-5">
        <h1 className="font-display text-3xl">Turn on two-step verification</h1>
        <p className="text-sm text-[#5C5C5C]">The owner account requires an authenticator app (Google Authenticator, Microsoft Authenticator, Authy or 1Password) on every sign-in for <span className="text-[#0A0A0A]">{email}</span>.</p>
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <button type="button" className={btn} disabled={busy} onClick={() => void startSetup()}>{busy ? "Preparing…" : "Set up authenticator"}</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="font-display text-3xl">{enrolled ? "Two-step verification" : "Link your authenticator"}</h1>
      {!enrolled && setup && (
        <div className="space-y-3 border border-[#0A0A0A]/25 bg-[#EFEFEF] p-4 text-sm text-[#5C5C5C]">
          <p>1. Open your authenticator app and add an account.</p>
          <p>2. On this phone: <a className={link} href={setup.uri}>Open in authenticator app</a>. On another device, choose <em>Enter a setup key</em> and type:</p>
          <p className="select-all break-all border border-[#0A0A0A]/25 bg-[#F5F5F5] px-3 py-2 text-center font-mono text-base tracking-widest text-[#0A0A0A]">{setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
          <p className="text-xs">Account: JEEVA ({email}) · Type: time-based · 6 digits</p>
          <p>3. Enter the 6-digit code the app shows.</p>
        </div>
      )}
      {enrolled && <p className="text-sm text-[#5C5C5C]">{mode === "code" ? "Enter the 6-digit code from your authenticator app." : "Enter one of your saved recovery codes. Each code works once."}</p>}
      <input
        className={input}
        value={code}
        onChange={(e) => setCode(mode === "code" || !enrolled ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value.toUpperCase().slice(0, 20))}
        inputMode={mode === "code" || !enrolled ? "numeric" : "text"}
        autoComplete="one-time-code"
        placeholder={mode === "code" || !enrolled ? "000000" : "XXXXX-XXXXX"}
        aria-label={mode === "code" ? "Authenticator code" : "Recovery code"}
        autoFocus
        required
      />
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <button type="submit" className={btn} disabled={busy || (mode === "code" || !enrolled ? code.length !== 6 : code.replace(/[^A-Z2-7]/g, "").length < 10)}>{busy ? "Checking…" : "Verify"}</button>
      {enrolled && (
        <button type="button" className={link} onClick={() => { setMode(mode === "code" ? "recovery" : "code"); setCode(""); setError(""); }}>
          {mode === "code" ? "Lost your phone? Use a recovery code" : "Use authenticator code instead"}
        </button>
      )}
    </form>
  );
}
