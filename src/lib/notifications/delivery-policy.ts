export const MAX_NOTIFICATION_ATTEMPTS = 5;
/** A claimed row is leased for this long; a crash after claiming retries after the lease. */
export const CLAIM_LEASE_MINUTES = 15;

export type OutboxChannel = "EMAIL" | "WHATSAPP";

/**
 * Channels whose provider credentials are set. Rows for other channels are left
 * PENDING and untouched, so they go out once the credentials are added.
 */
export function readyChannels(env: Record<string, string | undefined>): OutboxChannel[] {
  const channels: OutboxChannel[] = [];
  if (env.RESEND_API_KEY?.trim() && env.EMAIL_FROM?.trim()) channels.push("EMAIL");
  if (env.WHATSAPP_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim()) channels.push("WHATSAPP");
  return channels;
}

/** Exponential back-off in minutes, capped at one hour. */
export function retryDelayMinutes(attemptsAfterFailure: number): number {
  return Math.min(60, 2 ** attemptsAfterFailure);
}

/** The row update after a failed send. Exhausted rows stay FAILED with no next attempt (dead letter). */
export function failureUpdate(attemptsAfterFailure: number, message: string, now: Date) {
  const exhausted = attemptsAfterFailure >= MAX_NOTIFICATION_ATTEMPTS;
  return {
    status: "FAILED" as const,
    lastError: (message || "Notification delivery failed.").slice(0, 500),
    nextAttemptAt: exhausted ? null : new Date(now.getTime() + retryDelayMinutes(attemptsAfterFailure) * 60_000),
  };
}
