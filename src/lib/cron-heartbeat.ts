import { db } from "@/lib/db";

/**
 * Scheduled jobs and how often the server's crontab should call them. Each job records the time it
 * was last called, so System health can show whether the scheduler is really running.
 */
export const CRON_JOBS = [
  { key: "notifications", label: "Notifications", every: "every 5 minutes", maxAgeMinutes: 30 },
  { key: "inventory-reservations", label: "Stock holds", every: "every 5 minutes", maxAgeMinutes: 30 },
  { key: "sla", label: "SLA alerts", every: "every 15 minutes", maxAgeMinutes: 90 },
  { key: "shipments", label: "Shipment tracking", every: "every 2 hours", maxAgeMinutes: 6 * 60 },
  { key: "supplier-ledger", label: "Seller ledger", every: "once a day", maxAgeMinutes: 36 * 60 },
] as const;

export type CronJobKey = (typeof CRON_JOBS)[number]["key"];
export type CronJobStatus = (typeof CRON_JOBS)[number] & { lastRunAt: Date | null; late: boolean };

const settingKey = (job: CronJobKey) => `cron:last-run:${job}`;

/** Notes that the scheduler called a job. Never throws: failing to record must not fail the job. */
export async function recordCronRun(job: CronJobKey): Promise<void> {
  const value = { at: new Date().toISOString() };
  await db.siteSetting
    .upsert({ where: { key: settingKey(job) }, create: { key: settingKey(job), value }, update: { value } })
    .catch(() => undefined);
}

/** When each job last ran, and whether it is overdue. */
export async function cronJobStatus(now = new Date()): Promise<CronJobStatus[]> {
  const rows = await db.siteSetting.findMany({ where: { key: { in: CRON_JOBS.map((job) => settingKey(job.key)) } } });
  const byKey = new Map(rows.map((row) => [row.key, row.value as { at?: unknown } | null]));
  return CRON_JOBS.map((job) => {
    const at = byKey.get(settingKey(job.key))?.at;
    const lastRunAt = typeof at === "string" && !Number.isNaN(Date.parse(at)) ? new Date(at) : null;
    const late = !lastRunAt || now.getTime() - lastRunAt.getTime() > job.maxAgeMinutes * 60_000;
    return { ...job, lastRunAt, late };
  });
}
