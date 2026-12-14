/**
 * Store policy pages. Text is editable by the owner (stored in CmsPage);
 * these defaults are shown until edited. Defaults are a starting template for
 * an Indian e-commerce store and MUST be reviewed by the owner / a legal
 * advisor before launch (they are not legal advice).
 */
export const POLICY_SLUGS = ["privacy-policy", "terms", "shipping-policy", "return-refund-policy"] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

export function isPolicySlug(value: string): value is PolicySlug {
  return (POLICY_SLUGS as readonly string[]).includes(value);
}

const returnDays = () => Math.max(0, Math.min(30, Number(process.env.CUSTOMER_RETURN_WINDOW_DAYS || 7)));

export function defaultPolicy(slug: PolicySlug): { title: string; body: string } {
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "our support email";
  switch (slug) {
    case "privacy-policy":
      return {
        title: "Privacy Policy",
        body: `JEEVA respects your privacy. This policy explains what we collect and why.

## Information we collect
- Account details: name, email address, mobile number and password (stored only as a secure hash).
- Order details: delivery address, items purchased, payment method and order history.
- Technical data needed to keep the site secure (for example IP address and browser type for sign-in protection).

## How we use it
- To process and deliver your orders, including sharing your name, phone and delivery address with our courier partners.
- To send order, delivery, return and refund updates by email or WhatsApp.
- To send marketing messages only if you have opted in. You can opt out at any time from your account.
- To prevent fraud and keep your account secure.

## Payments
Card, UPI and net-banking details are processed by our payment partner. JEEVA does not store your card details.

## Sharing
We do not sell your personal data. We share only what is necessary with delivery, payment, email and messaging providers to fulfil your orders.

## Your choices
You can view and update your profile and addresses, change marketing preferences, or request deletion of your account by contacting ${support}.

## Contact
For privacy questions, contact ${support}.`,
      };
    case "terms":
      return {
        title: "Terms & Conditions",
        body: `By using the JEEVA website you agree to these terms.

## Orders
- Placing an order is an offer to buy. An order is accepted when we confirm it.
- We may cancel an order if an item is unavailable, a price was displayed in error, or delivery is not possible to your PIN code. Any amount paid will be refunded.

## Prices
All prices are in Indian Rupees (₹) and include applicable taxes unless stated otherwise. Shipping charges, if any, are shown at checkout before you place the order.

## Payment
We currently accept Cash on Delivery where available. Please keep the exact amount ready at delivery.

## Accounts
You are responsible for keeping your password secure. Tell us immediately if you suspect unauthorised use of your account.

## Product information
We try to show products accurately. Colours may vary slightly by screen.

## Governing law
These terms are governed by the laws of India.

## Contact
Questions about these terms: ${support}.`,
      };
    case "shipping-policy":
      return {
        title: "Shipping Policy",
        body: `## Where we deliver
We deliver to serviceable PIN codes across India. Enter your PIN code at checkout to confirm delivery and see the estimated delivery date.

## Shipping charges
Shipping charges, and any free-shipping threshold, are shown at checkout before you place your order.

## Dispatch and delivery
- Orders are usually dispatched within 1–3 business days.
- Estimated delivery dates are shown at checkout and in your order tracking.
- An order containing items from different locations may arrive in more than one parcel. You can track every parcel from your order page.

## Tracking
You will receive tracking updates by email and WhatsApp. You can also track your order any time from the Track Order page.

## Failed delivery
If the courier cannot deliver, they will try again. Parcels that cannot be delivered after repeated attempts are returned to us. For COD orders, please be available to receive the parcel.

## Contact
Shipping questions: ${support}.`,
      };
    case "return-refund-policy":
      return {
        title: "Return & Refund Policy",
        body: `## Returns
- You can request a return within ${returnDays()} days of delivery from your order page.
- Items must be unused, unwashed and in original condition with tags and packaging.
- Some items (for example innerwear, cosmetics once opened, or personalised items) may not be returnable; this is shown on the product page where applicable.

## How it works
1. Request a return from your order page and choose the item and reason.
2. We review the request and arrange a pickup where available.
3. After the item reaches us, it is inspected.
4. Once the return is accepted, your refund is processed.

## Refunds
- Prepaid orders: refunded to the original payment method.
- Cash on Delivery orders: refunded to your bank account or UPI after we confirm your details.
- Refunds are usually processed within 5–7 business days after the return is accepted. Your bank may take additional time.

## Cancellations
You can cancel an order from your order page before it is shipped.

## Damaged or wrong items
Contact ${support} within 48 hours of delivery with photos, and we will arrange a replacement or refund.`,
      };
  }
}
