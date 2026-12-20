const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const IST_OFFSET_MS = 330 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type FestivalScheduleType = "PRE_FESTIVAL" | "FIXED" | "DURATION";
export type FestivalDurationUnit = "HOURS" | "DAYS";
export type FestivalSchedule = {
  scheduleType?: FestivalScheduleType;
  startDate: string;
  endDate: string;
  leadTimeDays: number;
  scheduleStartAt?: string;
  scheduleEndAt?: string;
  durationValue?: number;
  durationUnit?: FestivalDurationUnit;
};
export type FestivalScheduleState = "SCHEDULED" | "ACTIVE" | "COMPLETED" | "INVALID";
export type FestivalScheduleWindow = { startAt: number; endAt: number };

export function isValidFestivalDate(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function getFestivalActivationStartDate(startDate: string, leadTimeDays: number): string | null {
  if (!isValidFestivalDate(startDate)) return null;
  const days = leadTimeDays === 10 ? 10 : 7;
  const year = Number(startDate.slice(0, 4));
  const month = Number(startDate.slice(5, 7));
  const day = Number(startDate.slice(8, 10));
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10);
}

export function isFestivalAutoActive(today: string, startDate: string, endDate: string, leadTimeDays: number): boolean {
  if (!isValidFestivalDate(today) || !isValidFestivalDate(startDate) || !isValidFestivalDate(endDate) || endDate < startDate) return false;
  const activationStart = getFestivalActivationStartDate(startDate, leadTimeDays);
  return activationStart !== null && today >= activationStart && today <= endDate;
}

export function parseIndiaDateTime(value: string): number | null {
  if (!DATE_TIME_PATTERN.test(value)) return null;
  const date = value.slice(0, 10);
  if (!isValidFestivalDate(date)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const hour = Number(value.slice(11, 13));
  const minute = Number(value.slice(14, 16));
  return Date.UTC(year, month - 1, day, hour, minute) - IST_OFFSET_MS;
}

export function getFestivalScheduleWindow(schedule: FestivalSchedule): FestivalScheduleWindow | null {
  const type = schedule.scheduleType ?? "PRE_FESTIVAL";
  if (type === "FIXED") {
    const startAt = parseIndiaDateTime(schedule.scheduleStartAt ?? "");
    const endAt = parseIndiaDateTime(schedule.scheduleEndAt ?? "");
    return startAt !== null && endAt !== null && endAt > startAt ? { startAt, endAt } : null;
  }
  if (type === "DURATION") {
    const startAt = parseIndiaDateTime(schedule.scheduleStartAt ?? "");
    const value = schedule.durationValue ?? 0;
    const unit = schedule.durationUnit;
    const max = unit === "HOURS" ? 8760 : 365;
    if (startAt === null || !Number.isInteger(value) || value < 1 || value > max || (unit !== "HOURS" && unit !== "DAYS")) return null;
    return { startAt, endAt: startAt + value * (unit === "HOURS" ? HOUR_MS : DAY_MS) };
  }
  if (!isValidFestivalDate(schedule.startDate) || !isValidFestivalDate(schedule.endDate) || schedule.endDate < schedule.startDate) return null;
  const activationStart = getFestivalActivationStartDate(schedule.startDate, schedule.leadTimeDays);
  if (!activationStart) return null;
  const endExclusive = new Date(Date.parse(`${schedule.endDate}T00:00:00.000Z`) + DAY_MS).toISOString().slice(0, 10);
  const startAt = parseIndiaDateTime(`${activationStart}T00:00`);
  const endAt = parseIndiaDateTime(`${endExclusive}T00:00`);
  return startAt !== null && endAt !== null ? { startAt, endAt } : null;
}

export function getFestivalScheduleState(nowMs: number, schedule: FestivalSchedule): FestivalScheduleState {
  const window = getFestivalScheduleWindow(schedule);
  if (!window) return "INVALID";
  if (nowMs < window.startAt) return "SCHEDULED";
  if (nowMs < window.endAt) return "ACTIVE";
  return "COMPLETED";
}

export function isFestivalScheduleActive(nowMs: number, schedule: FestivalSchedule): boolean {
  return getFestivalScheduleState(nowMs, schedule) === "ACTIVE";
}
