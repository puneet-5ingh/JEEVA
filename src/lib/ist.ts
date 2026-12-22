/**
 * India Standard Time helpers. Owner reports count days from 12:00 am IST, whatever time zone
 * the server runs in (the production container runs in UTC unless TZ is set).
 */
export const IST_TIME_ZONE = "Asia/Kolkata";

/** YYYY-MM-DD of the given moment in IST. */
export function istDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** 12:00 am IST on the given YYYY-MM-DD, or undefined when the text is not a real date. */
export function istDayStart(key?: string | null): Date | undefined {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return undefined;
  const date = new Date(`${key}T00:00:00+05:30`);
  return Number.isNaN(date.getTime()) || istDateKey(date) !== key ? undefined : date;
}

export const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);

/** Formats a moment for owner screens in IST. */
export function istDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: IST_TIME_ZONE, dateStyle: "medium", timeStyle: "short" }).format(date);
}
