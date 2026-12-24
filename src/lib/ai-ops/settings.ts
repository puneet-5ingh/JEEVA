import { z } from "zod";
import { db } from "@/lib/db";

const KEY = "ai_ops";

const SettingsSchema = z.object({
  paused: z.boolean().default(false),
  pausedAt: z.string().nullable().default(null),
  pausedBy: z.string().nullable().default(null),
});

export type AiOpsSettings = z.infer<typeof SettingsSchema>;

export async function getAiOpsSettings(): Promise<AiOpsSettings> {
  const row = await db.siteSetting.findUnique({ where: { key: KEY } });
  const parsed = SettingsSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : { paused: false, pausedAt: null, pausedBy: null };
}

export async function setAiOpsPaused(paused: boolean, by: string): Promise<AiOpsSettings> {
  const value: AiOpsSettings = { paused, pausedAt: paused ? new Date().toISOString() : null, pausedBy: paused ? by : null };
  await db.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  return value;
}

/** The worker (Phase 2) runs only when this env flag is set on the server. */
export function workerEnabled(): boolean {
  return process.env.AI_OPS_ENABLED === "true";
}
