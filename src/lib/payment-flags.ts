/**
 * Online payment launch gate.
 *
 * Razorpay must stay disabled ("Coming Soon") until the owner has verified the
 * full test-mode and live-mode flow (order creation, signature verification,
 * webhook verification, refunds). Having API keys present is NOT enough:
 * the owner must explicitly set RAZORPAY_ENABLED="true" after verification.
 */
export function isRazorpayEnabled(): boolean {
  const flag = process.env.RAZORPAY_ENABLED?.trim().toLowerCase();
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return flag === "true" && Boolean(keyId) && Boolean(keySecret);
}
