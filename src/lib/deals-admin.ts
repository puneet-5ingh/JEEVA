import { z } from "zod";

// Shared by the deal APIs. Kept out of route files: Next.js only allows route handlers to be exported there.
export const dealSchema = z.object({
  name: z.string().trim().min(3, "Give the deal a name.").max(80),
  discountPercent: z.coerce.number().min(1, "Discount must be at least 1%.").max(90, "Discount cannot be more than 90%."),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  isActive: z.boolean().default(true),
  productIds: z.array(z.string().min(1).max(100)).min(1, "Add at least one product.").max(200),
});

export function dealStatus(deal: { isActive: boolean; startsAt: Date; endsAt: Date }, now = new Date()) {
  if (!deal.isActive) return "PAUSED";
  if (deal.endsAt <= now) return "ENDED";
  if (deal.startsAt > now) return "SCHEDULED";
  return "LIVE";
}

