import { Prisma } from "@prisma/client";

export type Money = Prisma.Decimal;

export const D = (v: Prisma.Decimal.Value): Money => new Prisma.Decimal(v);

/** Round half-up to 2 decimals (paise). */
export const round2 = (v: Money): Money => v.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/** Razorpay and most gateways want integer paise. */
export const toPaise = (v: Prisma.Decimal.Value): number => round2(D(v)).mul(100).toNumber();

export const formatINR = (v: Prisma.Decimal.Value): string =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
    D(v).toNumber(),
  );

/** Shopper-facing price: ₹3,499 for whole rupees, ₹3,499.50 when there are paise. */
export const formatPrice = (v: Prisma.Decimal.Value): string => {
  const value = round2(D(v)).toNumber();
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value);
};

/** GST-inclusive price → tax portion. rate is a percentage, e.g. 18. */
export const taxFromInclusive = (inclusive: Prisma.Decimal.Value, rate: Prisma.Decimal.Value): Money => {
  const total = D(inclusive);
  const r = D(rate);
  return round2(total.sub(total.div(D(1).add(r.div(100)))));
};
