import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { updatePickupAddressSchema } from "@/lib/pickup-address-validation";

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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);
  if (!validOrigin(request)) return fail("Cross-origin request rejected.", 403);

  const parsed = updatePickupAddressSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid pickup address update.",
      400,
    );
  }

  const { id } = await context.params;
  const input = parsed.data;

  try {
    const address = await db.$transaction(async (tx) => {
      const existing = await tx.pickupAddress.findUnique({
        where: { id },
      });

      if (!existing) throw new Error("ADDRESS_NOT_FOUND");

      const nextActive = input.isActive ?? existing.isActive;

      if (input.isDefault === true && !nextActive) {
        throw new Error("DEFAULT_MUST_BE_ACTIVE");
      }

      const updateData: Prisma.PickupAddressUpdateInput = {};

      if (input.label !== undefined) updateData.label = input.label;
      if (input.contactName !== undefined) updateData.contactName = input.contactName;
      if (input.phone !== undefined) updateData.phone = input.phone;
      if (input.email !== undefined) updateData.email = input.email;
      if (input.line1 !== undefined) updateData.line1 = input.line1;
      if (input.line2 !== undefined) updateData.line2 = input.line2;
      if (input.landmark !== undefined) updateData.landmark = input.landmark;
      if (input.city !== undefined) updateData.city = input.city;
      if (input.state !== undefined) updateData.state = input.state;
      if (input.pincode !== undefined) updateData.pincode = input.pincode;
      if (input.gstin !== undefined) updateData.gstin = input.gstin;
      if (input.shiprocketPickupLocation !== undefined) updateData.shiprocketPickupLocation = input.shiprocketPickupLocation;
      if (input.isActive !== undefined) updateData.isActive = input.isActive;

      const shouldSetDefault = input.isDefault === true;
      const shouldClearDefault = !nextActive || input.isDefault === false;

      if (shouldSetDefault) {
        await tx.pickupAddress.updateMany({
          where: { isDefault: true, NOT: { id } },
          data: { isDefault: false },
        });
        updateData.isDefault = true;
      } else if (shouldClearDefault) {
        updateData.isDefault = false;
      }

      const updated = await tx.pickupAddress.update({
        where: { id },
        data: updateData,
      });

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "PICKUP_ADDRESS_UPDATED",
          entity: "PickupAddress",
          entityId: updated.id,
          before: {
            label: existing.label,
            city: existing.city,
            state: existing.state,
            pincode: existing.pincode,
            isActive: existing.isActive,
            isDefault: existing.isDefault,
          },
          after: {
            label: updated.label,
            city: updated.city,
            state: updated.state,
            pincode: updated.pincode,
            isActive: updated.isActive,
            isDefault: updated.isDefault,
          },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });

      return updated;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    return NextResponse.json({ success: true, address });
  } catch (error) {
    if (error instanceof Error && error.message === "ADDRESS_NOT_FOUND") {
      return fail("Pickup address not found.", 404);
    }

    if (error instanceof Error && error.message === "DEFAULT_MUST_BE_ACTIVE") {
      return fail("The default pickup address must be active.", 400);
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return fail("Another address update occurred. Refresh and try again.", 409);
    }

    console.error("Pickup address update error:", error);
    return fail("Unable to update pickup address.", 500);
  }
}

