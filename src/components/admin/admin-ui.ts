// Shared admin form styles and a JSON request helper for the catalogue-content managers.
export const inputCls = "mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A] [color-scheme:dark]";
export const labelCls = "block text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C]";
export const primaryBtn = "bg-[#0A0A0A] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#0A0A0A] disabled:opacity-40";
export const ghostBtn = "border border-[#0A0A0A]/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/10 disabled:opacity-40";
export const dangerBtn = "border border-red-500/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-red-800 hover:bg-red-50/30 disabled:opacity-40";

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
