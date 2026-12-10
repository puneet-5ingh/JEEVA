const RESEND_ENDPOINT = "https://api.resend.com/emails";

function requiredEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    throw new Error("Email delivery is not configured. Add RESEND_API_KEY and EMAIL_FROM to .env.local (or .env), then restart the dev server.");
  }
  return { apiKey, from };
}

export async function sendCustomerVerificationEmail(to: string, code: string) {
  const { apiKey, from } = requiredEmailConfig();
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your JEEVA email verification code",
      text: `Your JEEVA verification code is ${code}. It expires in 10 minutes. If you did not create a JEEVA account, you can ignore this email.`,
      html: `<div style="margin:0;padding:36px 16px;background:#f7f5f0;font-family:Arial,sans-serif;color:#171717"><div style="max-width:480px;margin:auto;padding:36px;background:#fff;border:1px solid #e8e3d9"><p style="letter-spacing:5px;font-size:22px;font-weight:700;text-align:center;margin:0 0 28px">JEEVA</p><h1 style="font-size:21px;text-align:center;font-weight:500">Verify your email</h1><p style="text-align:center;color:#666;line-height:1.6">Use this one-time code to finish creating your account.</p><div style="margin:28px 0;padding:18px;background:#f7f5f0;text-align:center;font-size:32px;letter-spacing:9px;font-weight:700">${code}</div><p style="text-align:center;color:#666;font-size:13px">This code expires in 10 minutes.</p><p style="text-align:center;color:#999;font-size:12px;margin-top:28px">If you did not request this code, ignore this email.</p></div></div>`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    let providerMessage = "";
    try {
      const payload = await response.json() as { message?: string; error?: string };
      providerMessage = payload.message || payload.error || "";
    } catch {
      // Keep a safe, actionable error when the provider response is not JSON.
    }
    throw new Error(`Email provider rejected the message (HTTP ${response.status})${providerMessage ? `: ${providerMessage.slice(0, 180)}` : ""}.`);
  }

  const result = await response.json().catch(() => ({})) as { id?: string };
  if (!result.id) throw new Error("Email provider did not confirm acceptance of the verification email.");
  return { providerMessageId: result.id };
}
