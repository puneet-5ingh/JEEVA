// Shared admin form styles and a JSON request helper for the catalogue-content managers.
export const inputCls = "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68] [color-scheme:dark]";
export const labelCls = "block text-[10px] uppercase tracking-[0.14em] text-[#A7A198]";
export const primaryBtn = "bg-[#D9BD8D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] hover:bg-[#E8D8BD] disabled:opacity-40";
export const ghostBtn = "border border-[#B99A68]/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";
export const dangerBtn = "border border-red-500/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-red-300 hover:bg-red-950/30 disabled:opacity-40";

export async function sendJson(url: string, method: string, body?: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) return { ok: false, error: typeof data.error === "string" ? data.error : "Could not save." };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Network error. Try again." };
  }
}

export async function uploadImage(file: File): Promise<{ url?: string; error?: string }> {
  const body = new FormData();
  body.append("file", file);
  body.append("mediaType", "IMAGE");
  const response = await fetch("/api/admin/media/upload", { method: "POST", body });
  const result = await response.json().catch(() => ({}));
  return response.ok && result.url ? { url: result.url } : { error: result.error || "Upload failed." };
}
