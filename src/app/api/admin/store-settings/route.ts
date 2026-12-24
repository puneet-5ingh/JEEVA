import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rupeesToPaise } from "@/lib/finance/cod-remittance";
import { productDelivery } from "@/lib/delivery-live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pin = z.string().trim().regex(/^[1-9]\d{5}$/, "PIN codes are 6 digits and cannot start with 0.");
const money = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const paise = rupeesToPaise(value);
  if (paise === null) { ctx.addIssue({ code: "custom", message: "Enter rupees with at most 2 decimals." }); return z.NEVER; }
  return paise;
});

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("upsertPins"),
    // Paste many PINs at once: separated by commas, spaces or new lines.
    pins: z.string().max(200000),
    isServiceable: z.boolean().default(true),
    codAvailable: z.boolean().default(true),
    etaDays: z.number().int().min(1).max(30).nullable().optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
  }),
  z.object({ action: z.literal("setPin"), pincode: pin, isServiceable: z.boolean(), codAvailable: z.boolean() }),
  z.object({ action: z.literal("testPin"), pincode: pin }),
  // Owner overrides beat the courier answer: block a PIN fully, allow prepaid only, or clear back to normal.
  z.object({ action: z.literal("override"), pincode: pin, mode: z.enum(["block", "noCod", "clear"]) }),
  z.object({
    action: z.literal("saveMethod"),
    id: z.string().max(100).optional(),
    name: z.string().trim().min(2).max(60),
    price: money,
    freeAbove: money.nullable().optional(),
    minDays: z.number().int().min(0).max(30),
    maxDays: z.number().int().min(0).max(60),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(100).default(0),
  }),
  z.object({ action: z.literal("savePolicy"), slug: z.enum(["privacy-policy", "terms", "shipping-policy", "return-refund-policy"]), title: z.string().trim().min(2).max(120), body: z.string().trim().min(20).max(50000) }),
]);

/** Owner-only delivery & store-policy settings. */
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const input = parsed.data;

  try {
    if (input.action === "upsertPins") {
      const tokens = [...new Set(input.pins.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean))];
      const valid = tokens.filter((t) => /^[1-9]\d{5}$/.test(t));
      const invalid = tokens.filter((t) => !/^[1-9]\d{5}$/.test(t));
      if (valid.length === 0) return NextResponse.json({ error: "No valid 6-digit PIN codes found." }, { status: 400 });
      if (valid.length > 20000) return NextResponse.json({ error: "Up to 20,000 PIN codes at a time." }, { status: 400 });
      const data = { isServiceable: input.isServiceable, codAvailable: input.isServiceable && input.codAvailable, etaDays: input.etaDays ?? null, source: "MANUAL", ...(input.city ? { city: input.city } : {}), ...(input.state ? { state: input.state } : {}) };
      // Chunked upserts keep each transaction small.
      for (let i = 0; i < valid.length; i += 500) {
        await db.$transaction(valid.slice(i, i + 500).map((pincode) => db.pincodeServiceability.upsert({ where: { pincode }, create: { pincode, ...data }, update: data })));
      }
      await db.auditLog.create({ data: { actorId: owner.id, action: "PINCODES_UPDATED", entity: "PincodeServiceability", entityId: "bulk", after: { count: valid.length, isServiceable: data.isServiceable, codAvailable: data.codAvailable } } });
      return NextResponse.json({ ok: true, message: `${valid.length} PIN code(s) saved.${invalid.length ? ` Skipped ${invalid.length} invalid: ${invalid.slice(0, 5).join(", ")}${invalid.length > 5 ? "…" : ""}` : ""}` });
    }

    if (input.action === "setPin") {
      await db.pincodeServiceability.update({ where: { pincode: input.pincode }, data: { isServiceable: input.isServiceable, codAvailable: input.isServiceable && input.codAvailable } });
      await db.auditLog.create({ data: { actorId: owner.id, action: "PINCODE_UPDATED", entity: "PincodeServiceability", entityId: input.pincode, after: { isServiceable: input.isServiceable, codAvailable: input.codAvailable } } });
      return NextResponse.json({ ok: true, message: `PIN ${input.pincode} updated.` });
    }

    if (input.action === "testPin") {
      // Read-only check (records nothing), same answer the product page would give.
      const answer = await productDelivery(null, input.pincode, { record: false });
      return NextResponse.json({ ok: true, result: answer });
    }

    if (input.action === "override") {
      const key = { pincode: input.pincode };
      if (input.mode === "block") {
        await db.pincodeServiceability.upsert({ where: key, create: { ...key, isServiceable: false, codAvailable: false, source: "OWNER_BLOCKED" }, update: { isServiceable: false, codAvailable: false, source: "OWNER_BLOCKED" } });
      } else if (input.mode === "noCod") {
        await db.pincodeServiceability.upsert({ where: key, create: { ...key, isServiceable: true, codAvailable: false, source: "OWNER_NO_COD" }, update: { codAvailable: false, source: "OWNER_NO_COD" } });
      } else {
        // Back to normal: served with COD again; with live checks on, the next Shiprocket check replaces this.
        await db.pincodeServiceability.update({ where: key, data: { isServiceable: true, codAvailable: true, source: "MANUAL" } });
      }
      await db.auditLog.create({ data: { actorId: owner.id, action: "PINCODE_OVERRIDE", entity: "PincodeServiceability", entityId: input.pincode, after: { mode: input.mode } } });
      const text = input.mode === "block" ? `PIN ${input.pincode} blocked. No orders will ship there.` : input.mode === "noCod" ? `PIN ${input.pincode} set to prepaid only.` : `Override removed for ${input.pincode}.`;
      return NextResponse.json({ ok: true, message: text });
    }

    if (input.action === "saveMethod") {
      if (input.maxDays < input.minDays) return NextResponse.json({ error: "Max days must be at least min days." }, { status: 400 });
      const data = {
        name: input.name,
        price: new Prisma.Decimal(input.price).div(100),
        freeAbove: input.freeAbove == null ? null : new Prisma.Decimal(input.freeAbove).div(100),
        minDays: input.minDays,
        maxDays: input.maxDays,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      };
      const method = input.id ? await db.shippingMethod.update({ where: { id: input.id }, data }) : await db.shippingMethod.create({ data });
      await db.auditLog.create({ data: { actorId: owner.id, action: "SHIPPING_METHOD_SAVED", entity: "ShippingMethod", entityId: method.id, after: { name: method.name, price: method.price.toString(), freeAbove: method.freeAbove?.toString() ?? null, isActive: method.isActive } } });
      return NextResponse.json({ ok: true, message: "Shipping method saved." });
    }

    const page = await db.cmsPage.upsert({ where: { slug: input.slug }, create: { slug: input.slug, title: input.title, body: input.body }, update: { title: input.title, body: input.body } });
    await db.auditLog.create({ data: { actorId: owner.id, action: "POLICY_UPDATED", entity: "CmsPage", entityId: page.slug, after: { title: page.title, length: page.body.length } } });
    return NextResponse.json({ ok: true, message: `${page.title} published.` });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "Not found." }, { status: 404 });
    console.error("Delivery settings failed:", error);
    return NextResponse.json({ error: "Could not save. Nothing was changed." }, { status: 500 });
  }
}
