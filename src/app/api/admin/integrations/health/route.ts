import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Check = { provider: string; configured: boolean; connected: boolean | null; detail: string };
// A key that is valid but limited (for example a sending-only key) is shown as restricted, never as connected.
class RestrictedKeyError extends Error {}
async function probe(provider: string, configured: boolean, run?: () => Promise<string>): Promise<Check> {
  if (!configured || !run) return { provider, configured, connected: null, detail: "Credentials missing" };
  try {
    const detail = await run();
    return { provider, configured: true, connected: true, detail };
  } catch (error) {
    if (error instanceof RestrictedKeyError) return { provider, configured: true, connected: null, detail: error.message.slice(0, 180) };
    const message = error instanceof Error ? error.message : "Provider check failed";
    return { provider, configured: true, connected: false, detail: message.slice(0, 180) };
  }
}
async function readProvider(response: Response, name: string) {
  if (!response.ok) throw new Error(`${name} rejected the connection (HTTP ${response.status})`);
}
export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const razorpayId = process.env.RAZORPAY_KEY_ID?.trim();
  const razorpaySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const cloudKey = process.env.CLOUDINARY_API_KEY?.trim();
  const cloudSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  const waToken = process.env.WHATSAPP_TOKEN?.trim();
  const waPhone = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const shipEmail = process.env.SHIPROCKET_EMAIL?.trim();
  const shipPassword = process.env.SHIPROCKET_PASSWORD?.trim();

  const checks = await Promise.all([
    probe("Razorpay", !!(razorpayId && razorpaySecret), async () => {
      const response = await fetch("https://api.razorpay.com/v1/payments?count=1", {
        headers: { Authorization: "Basic " + Buffer.from(razorpayId + ":" + razorpaySecret).toString("base64") },
        cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      await readProvider(response, "Razorpay");
      return "API credentials accepted; no payment was created.";
    }),
    probe("Resend", !!resendKey, async () => {
      const response = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: "Bearer " + resendKey },
        cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        if ((response.status === 401 || response.status === 403) && /restricted/i.test(body)) {
          throw new RestrictedKeyError("Restricted key: sending is allowed, but listing domains needs a full-access key, so sending is not verified here.");
        }
      }
      await readProvider(response, "Resend");
      return "API key accepted; sender-domain verification and inbox delivery need separate checks.";
    }),
    probe("WhatsApp Cloud API", !!(waToken && waPhone), async () => {
      const version = process.env.WHATSAPP_API_VERSION?.trim() || "v21.0";
      const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(waPhone!) }?fields=id,display_phone_number,verified_name`, {
        headers: { Authorization: "Bearer " + waToken },
        cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      await readProvider(response, "WhatsApp");
      return "Phone-number asset is accessible; template/opt-in delivery is not tested.";
    }),
    probe("Shiprocket", !!(shipEmail && shipPassword), async () => {
      const response = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: shipEmail, password: shipPassword }),
        cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      await readProvider(response, "Shiprocket");
      const payload = await response.json() as { token?: string };
      if (!payload.token) throw new Error("Shiprocket did not return an API token");
      return "API-user authentication accepted; courier/pickup booking still needs staging test.";
    }),
    probe("Cloudinary", !!(cloudName && cloudKey && cloudSecret), async () => {
      const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName!)}/usage`, {
        headers: { Authorization: "Basic " + Buffer.from(cloudKey + ":" + cloudSecret).toString("base64") },
        cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      await readProvider(response, "Cloudinary");
      return "Account API credentials accepted; upload test still required.";
    }),
  ]);
  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    checks,
    note: "Read-only credential checks. No payment, message, shipment, or media upload was created.",
  }, { headers: { "Cache-Control": "no-store" } });
}
