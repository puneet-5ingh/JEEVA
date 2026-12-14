import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { createPickupAddressSchema } from "@/lib/pickup-address-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;

  if (!origin || !appUrl) return false;

  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);

  try {
    const addresses = await db.pickupAddress.findMany({
      orderBy: [
        { isDefault: "desc" },
        { isActive: "desc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({ success: true, addresses });
  } catch (error) {
    console.error("Pickup address list error:", error);
    return fail("Unable to load pickup addresses.", 500);
  }
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);
  if (!validOrigin(request)) return fail("Cross-origin request rejected.", 403);

  const parsed = createPickupAddressSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid pickup address.",
      400,
    );
  }

  const input = parsed.data;

  try {
    const address = await db.$transaction(async (tx) => {
      const makeDefault = input.isActive && input.isDefault;

      if (makeDefault) {
        await tx.pickupAddress.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await tx.pickupAddress.create({
        data: {
          label: input.label,
          contactName: input.contactName,
          phone: input.phone,
          email: input.email ?? null,
          line1: input.line1,
          line2: input.line2 ?? null,
          landmark: input.landmark ?? null,
          city: input.city,
          state: input.state,
          pincode: input.pincode,
          country: "India",
          gstin: input.gstin ?? null,
          shiprocketPickupLocation: input.shiprocketPickupLocation ?? null,
          isActive: input.isActive,
          isDefault: makeDefault,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "PICKUP_ADDRESS_CREATED",
          entity: "PickupAddress",
          entityId: created.id,
          before: Prisma.JsonNull,
          after: {
            label: created.label,
            city: created.city,
            state: created.state,
            pincode: created.pincode,
            isActive: created.isActive,
            isDefault: created.isDefault,
          },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });

      return created;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    return NextResponse.json({ success: true, address }, { status: 201 });
  } catch (error) {
    console.error("Pickup address creation error:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return fail("Another address update occurred. Refresh and try again.", 409);
    }

    return fail("Unable to save pickup address.", 500);
  }
}

