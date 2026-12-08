/**
 * Estimated delivery window from a dispatch date.
 * This is an ESTIMATE from configured days, never live courier data.
 * Sundays are skipped as non-working days.
 */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let remaining = days;
  while (remaining > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) remaining--;
  }
  return d;
}

export function estimateDelivery(from: Date, minDays: number, maxDays: number) {
  return { earliest: addBusinessDays(from, minDays), latest: addBusinessDays(from, maxDays) };
}
