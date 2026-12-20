const RESEND_ENDPOINT = "https://api.resend.com/emails";

/**
 * Best-effort security email to the owner. Never throws and never blocks sign-in:
 * if email is not configured or the provider fails, the login still works and the audit log still records it.
 */
export async function notifyOwnerSecurity(to: string, subject: string, text: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return;
  try {
    await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    // Alerts are best-effort by design.
  }
}
