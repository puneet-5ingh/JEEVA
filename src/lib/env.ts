import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  OWNER_EMAIL: z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().email().optional()),
  OWNER_WHATSAPP: z.string().optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  SHIPROCKET_EMAIL: z.string().optional(),
  SHIPROCKET_PASSWORD: z.string().optional(),
  CRON_SECRET: z.string().optional(),
});
export type Env = z.infer<typeof schema>;

export function getAuthSecret(): string {
  const parsed = z.string()
    .min(32, "AUTH_SECRET must be at least 32 characters")
    .safeParse(process.env.AUTH_SECRET);

  if (!parsed.success) {
    throw new Error("Invalid AUTH_SECRET configuration. Check that it is set and has at least 32 characters.");
  }

  return parsed.data;
}

let cached: Env | undefined;
/** Server-only. Validates once and fails fast with a readable message. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

/** Integrations report honestly whether they are configured. Nothing is "live" without credentials. */
export const configured = {
  razorpay: () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  email: () => Boolean(process.env.RESEND_API_KEY && process.env.OWNER_EMAIL),
  whatsapp: () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.OWNER_WHATSAPP),
  shiprocket: () => Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD),
};

