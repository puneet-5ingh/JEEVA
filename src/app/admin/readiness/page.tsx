import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { checkSchemaReady } from "@/lib/schema-health";
import { cronJobStatus } from "@/lib/cron-heartbeat";
import { access, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import { mediaRoot } from "@/lib/media-storage";
import { kycStorageRoot } from "@/lib/seller-kyc-storage";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const metadata = { title: "System health" };

export const dynamic = "force-dynamic";

type State = "READY" | "ACTION_REQUIRED" | "MANUAL" | "UNKNOWN";
type Check = { name: string; detail: string; state: State; action?: string; href?: string };
const envReady = (...keys: string[]) => keys.every((key) => Boolean(process.env[key]?.trim()));
const stateLabel: Record<State, string> = {
  READY: "Ready",
  ACTION_REQUIRED: "Action required",
  MANUAL: "Manual verification",
  UNKNOWN: "Unable to verify",
};
const stateClass: Record<State, string> = {
  READY: "border-emerald-500/25 bg-emerald-500/[.06] text-emerald-800",
  ACTION_REQUIRED: "border-red-500/25 bg-red-500/[.06] text-red-800",
  MANUAL: "border-amber-500/25 bg-amber-500/[.06] text-amber-800",
  UNKNOWN: "border-black/15 bg-black/[.03] text-[#333333]",
};

/** Whether the app can write files into a folder (creates it if missing). */
async function writable(dir: string) {
  try { await mkdir(dir, { recursive: true }); await access(dir, constants.W_OK); return true; }
  catch { return false; }
}

async function safeCheck<T>(run: () => Promise<T>) {
  try { return { ok: true as const, value: await run() }; }
  catch { return { ok: false as const, value: null }; }
}

export default async function ProductionReadinessPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Freadiness");

  const [database, migration, imageGaps, failedNotifications, webhookErrors, activeProducts, activeShipments, schema, owners, pinCodes, activeMethods, cronJobs] = await Promise.all([
    safeCheck(() => db.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`),
    safeCheck(() => db.$queryRaw<Array<{ failed: number; applied: number }>>`SELECT
      COUNT(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::int AS failed,
      COUNT(*) FILTER (WHERE finished_at IS NOT NULL)::int AS applied
      FROM "_prisma_migrations"`),
    safeCheck(() => db.product.count({ where: { status: "ACTIVE", deletedAt: null, media: { none: { type: "IMAGE" } } } })),
    safeCheck(() => db.notification.count({ where: { status: "FAILED", audience: { in: ["OWNER", "USER"] } } })),
    safeCheck(() => db.webhookEvent.count({ where: { error: { not: null }, processedAt: null } })),
    safeCheck(() => db.product.count({ where: { status: "ACTIVE", deletedAt: null } })),
    safeCheck(() => db.shipment.count({ where: { status: { in: ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] } } })),
    safeCheck(() => checkSchemaReady()),
    safeCheck(() => db.user.findMany({ where: { role: "SUPER_ADMIN", isActive: true }, select: { totpEnabledAt: true } })),
    safeCheck(() => db.pincodeServiceability.count({ where: { isServiceable: true } })),
    safeCheck(() => db.shippingMethod.count({ where: { isActive: true } })),
    safeCheck(() => cronJobStatus()),
  ]);
  const [mediaWritable, kycWritable] = await Promise.all([writable(mediaRoot()), writable(kycStorageRoot())]);

  const unfinished = migration.ok ? migration.value[0]?.failed ?? 0 : 0;
  const ownersWithout2fa = owners.ok ? owners.value.filter((owner) => !owner.totpEnabledAt).length : 0;
  const cronLate = cronJobs.ok ? cronJobs.value.filter((job) => job.late) : [];
  const cronNeverRan = cronJobs.ok && cronJobs.value.every((job) => !job.lastRunAt);
  const cloudinaryReady = envReady("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET");
  const onlinePayments = process.env.RAZORPAY_ENABLED === "true";

  const checks: Check[] = [
    { name: "Database connectivity", detail: database.ok ? "Live database query completed successfully." : "Database query failed. Check database availability and credentials.", state: database.ok ? "READY" : "ACTION_REQUIRED" },
    { name: "Database migrations", detail: !schema.ok ? "Could not compare the database with this release." : !schema.value.ok ? "Database changes still to apply: " + schema.value.missing.join(", ") + ". Run the migrate step before starting this version." : unfinished ? unfinished + " unfinished migration record(s); inspect the migration logs." : "Every database change this release needs is applied" + (migration.ok ? " (" + migration.value[0]?.applied + " migrations)." : "."), state: !schema.ok ? "UNKNOWN" : !schema.value.ok || unfinished ? "ACTION_REQUIRED" : "READY" },
    { name: "Razorpay credentials", detail: (envReady("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET") ? "Key variables are present; run the connection check on Integrations to confirm Razorpay accepts them." : "One or more Razorpay key variables are missing.") + (onlinePayments ? " Online payments are ON." : " Online payments are OFF (Cash on Delivery only)."), state: envReady("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET") ? "MANUAL" : "ACTION_REQUIRED", action: "Check connections", href: "/admin/integrations" },
    { name: "Email delivery", detail: envReady("RESEND_API_KEY", "EMAIL_FROM") ? "Resend credentials and sender are configured; verify a real inbox delivery." : "RESEND_API_KEY and EMAIL_FROM must both be configured.", state: envReady("RESEND_API_KEY", "EMAIL_FROM") ? "MANUAL" : "ACTION_REQUIRED", action: "Review email provider setup" },
    { name: "WhatsApp delivery", detail: envReady("WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID") ? "WhatsApp credentials are present; verify template/policy and a real delivery." : "WhatsApp Cloud API token or phone number ID is missing.", state: envReady("WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID") ? "MANUAL" : "ACTION_REQUIRED", action: "Review WhatsApp setup" },
    { name: "Shipping integration", detail: envReady("SHIPROCKET_EMAIL", "SHIPROCKET_PASSWORD") ? "Shiprocket credential variables are present; confirm API authentication and pickup serviceability." : "Shiprocket credentials are not fully configured.", state: envReady("SHIPROCKET_EMAIL", "SHIPROCKET_PASSWORD") ? "MANUAL" : "ACTION_REQUIRED", action: "Check connections", href: "/admin/integrations" },
    { name: "Photo uploads", detail: cloudinaryReady ? "New photos go to Cloudinary; confirm with the connection check." : mediaWritable ? "Photos are saved on this server (" + mediaRoot() + "), shrunk to WebP with a card-size copy. Back them up daily with deploy/backup-media.sh." : "The photo folder on this server (" + mediaRoot() + ") is not writable, so photo uploads fail. Fix the folder permission (see the deploy guide).", state: cloudinaryReady ? "MANUAL" : mediaWritable ? "READY" : "ACTION_REQUIRED", action: cloudinaryReady ? "Check connections" : undefined, href: cloudinaryReady ? "/admin/integrations" : undefined },
    { name: "Seller document storage", detail: kycWritable ? "Seller KYC documents can be saved (encrypted) on this server." : "The seller document folder (" + kycStorageRoot() + ") is not writable, so seller applications with documents fail. Fix the folder permission (see the deploy guide).", state: kycWritable ? "READY" : "ACTION_REQUIRED" },
    { name: "Catalogue", detail: !activeProducts.ok ? "Could not count live products." : activeProducts.value ? activeProducts.value + " product(s) are live on the storefront." : "No product is live yet, so the storefront is empty.", state: !activeProducts.ok ? "UNKNOWN" : activeProducts.value ? "READY" : "ACTION_REQUIRED", action: "Open products", href: "/admin/products" },
    { name: "Delivery areas and shipping", detail: !pinCodes.ok || !activeMethods.ok ? "Could not read delivery settings." : !pinCodes.value || !activeMethods.value ? [!pinCodes.value ? "no delivery PIN code is listed" : "", !activeMethods.value ? "no shipping method is active" : ""].filter(Boolean).join(" and ").replace(/^./, (c) => c.toUpperCase()) + ", so customers cannot check out." : pinCodes.value + " delivery PIN code(s) and " + activeMethods.value + " active shipping method(s).", state: !pinCodes.ok || !activeMethods.ok ? "UNKNOWN" : pinCodes.value && activeMethods.value ? "READY" : "ACTION_REQUIRED", action: "Delivery & policies", href: "/admin/store-settings" },
    { name: "Scheduled jobs", detail: !envReady("CRON_SECRET") ? "CRON_SECRET is missing; scheduled jobs cannot authenticate." : !cronJobs.ok ? "Could not read when the scheduled jobs last ran." : cronNeverRan ? "No scheduled job has run yet. Add the cron lines on the server: " + cronJobs.value.map((job) => job.label + " " + job.every).join(", ") + "." : cronLate.length ? "Not running on time: " + cronLate.map((job) => job.label + " (" + job.every + (job.lastRunAt ? ", last " + job.lastRunAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : ", never ran") + ")").join("; ") + "." : "All " + cronJobs.value.length + " scheduled jobs ran on time.", state: !envReady("CRON_SECRET") || (cronJobs.ok && cronLate.length) ? "ACTION_REQUIRED" : !cronJobs.ok ? "UNKNOWN" : "READY" },
    { name: "Product image coverage", detail: !imageGaps.ok ? "Could not inspect product media records." : imageGaps.value + " active product(s) have no image media record.", state: !imageGaps.ok ? "UNKNOWN" : imageGaps.value ? "ACTION_REQUIRED" : "READY", href: "/admin/products", action: "Review catalogue" },
    { name: "Notification queue", detail: !failedNotifications.ok ? "Could not inspect notification delivery records." : failedNotifications.value + " notification(s) currently have FAILED status.", state: !failedNotifications.ok ? "UNKNOWN" : failedNotifications.value ? "ACTION_REQUIRED" : "READY", href: "/admin/notifications", action: "Review notifications" },
    { name: "Webhook exceptions", detail: !webhookErrors.ok ? "Could not inspect webhook event records." : webhookErrors.value + " unprocessed webhook event(s) contain an error.", state: !webhookErrors.ok ? "UNKNOWN" : webhookErrors.value ? "ACTION_REQUIRED" : "READY", href: "/admin/sla", action: "Review operations" },
    { name: "Owner two-factor authentication", detail: !owners.ok ? "Could not read owner accounts." : ownersWithout2fa ? ownersWithout2fa + " of " + owners.value.length + " owner account(s) have no authenticator app set up yet; they are asked to set it up at their next sign-in." : "Every owner account signs in with password plus authenticator app (" + owners.value.length + " account" + (owners.value.length === 1 ? "" : "s") + ").", state: !owners.ok ? "UNKNOWN" : ownersWithout2fa ? "ACTION_REQUIRED" : "READY", action: "Security", href: "/admin/security" },
    { name: "Search engines", detail: process.env.ALLOW_INDEXING === "true" ? "Google and other search engines may index the storefront." : "The storefront is hidden from Google (robots.txt blocks everything). Set ALLOW_INDEXING=true in .env.production on launch day.", state: process.env.ALLOW_INDEXING === "true" ? "READY" : "MANUAL" },
    { name: "Backup and restore", detail: "This application cannot prove that an external backup exists or that a restore works. Verify a recent off-site backup and perform a restore drill.", state: "MANUAL", action: "Complete a restore drill" },
    { name: "Rate limiting and abuse controls", detail: "Configuration presence alone cannot prove route-level enforcement. Run authentication, checkout, OTP and public API abuse tests before launch.", state: "MANUAL", action: "Run security verification" },
    { name: "Checkout and payment lifecycle", detail: "Database readiness is not an end-to-end checkout test. Complete a real test-mode order, verified payment callback, refund and COD reconciliation.", state: "MANUAL", action: "Run payment and checkout tests" },
    { name: "Returns and customer tracking", detail: "Verify a customer-visible multi-parcel tracking journey and a full return/refund lifecycle with test orders.", state: "MANUAL", action: "Run customer journey tests" },
    { name: "Production build and load", detail: "Build status and concurrent-user capacity must be confirmed by CI and load testing against the actual deployment environment.", state: "MANUAL", action: "Review CI and load-test results" },
  ];

  const ready = checks.filter((item) => item.state === "READY").length;
  const actionRequired = checks.filter((item) => item.state === "ACTION_REQUIRED").length;
  const manual = checks.filter((item) => item.state === "MANUAL" || item.state === "UNKNOWN").length;
  const score = Math.round((ready / checks.length) * 100);

  return <main className="min-h-screen bg-[#EFEFEF] px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
    <div className="mx-auto max-w-[1600px] space-y-8">
      <AdminPageHeader eyebrow={"JEEVA · System control"} title={"System health"} description={"Live configuration and database checks, plus clearly identified tasks that still require human or provider verification."} />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${actionRequired ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{actionRequired ? `${actionRequired} launch checks need action before go-live` : "No launch check is failing right now"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · launch</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Readiness brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {checks.length} checks · {ready} verified ready · {actionRequired} need action · {manual} need manual verification · readiness {score}%.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="border border-[#0A0A0A]/25 bg-[#FFFFFF] p-5"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Readiness indicator</p><p className="mt-2 font-display text-4xl text-[#0A0A0A]">{score}%</p><p className="mt-2 text-[10px] text-[#8A8A8A]">Share of checks currently verified as ready; not a certification.</p></article>
        <article className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Verified ready</p><p className="mt-2 text-3xl text-emerald-800">{ready}</p><p className="mt-2 text-[10px] text-[#8A8A8A]">Checks that passed an automated check.</p></article>
        <article className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Action required</p><p className="mt-2 text-3xl text-red-800">{actionRequired}</p><p className="mt-2 text-[10px] text-[#8A8A8A]">Known configuration or implementation gaps.</p></article>
        <article className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Manual / unknown</p><p className="mt-2 text-3xl text-amber-800">{manual}</p><p className="mt-2 text-[10px] text-[#8A8A8A]">Must be verified outside this read-only screen.</p></article>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 border border-amber-500/20 bg-amber-500/[.04] p-4 text-xs leading-5 text-amber-800/80">
        <span>This page never sends test payments, messages, shipments or payouts. Credentials are never displayed.</span>
        <span>Checked: {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date())} IST</span>
      </div>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3"><div><h2 className="font-display text-2xl">Readiness checklist</h2><p className="mt-1 text-xs text-[#8A8A8A]">Green means the exact automated check passed—not that the full third-party workflow is certified.</p></div><span className="text-xs text-[#5C5C5C]">{checks.length} checks</span></div>
        <div className="grid gap-3 xl:grid-cols-2">
          {checks.map((item, index) => <article key={item.name} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="pt-0.5 text-xs text-[#8A8A8A]">{String(index + 1).padStart(2, "0")}</span><div><h3 className="text-sm font-medium text-[#0A0A0A]">{item.name}</h3><p className="mt-2 text-xs leading-5 text-[#5C5C5C]">{item.detail}</p></div></div><span className={"shrink-0 border px-2.5 py-1 text-[9px] uppercase tracking-wider " + stateClass[item.state]}>{stateLabel[item.state]}</span></div>
            {(item.href || item.action) && <div className="mt-3 border-t border-black/5 pt-3">{item.href ? <Link href={item.href} className="text-[10px] uppercase tracking-wider text-[#0A0A0A] underline underline-offset-4">{item.action || "Open workspace"} ↗</Link> : <p className="text-[10px] uppercase tracking-wider text-[#0A0A0A]">{item.action}</p>}</div>}
          </article>)}
        </div>
      </section>
      <p className="border-t border-[#0A0A0A]/15 pt-4 text-[10px] leading-5 text-[#8A8A8A]">Read-only diagnostic. This score is intentionally conservative: a configured API key is not proof of successful delivery, and a database connection is not proof that checkout, refunds, backups, security or production traffic are healthy.</p>
    </div>
  </main>;
}
