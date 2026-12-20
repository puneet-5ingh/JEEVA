import { NextRequest, NextResponse } from "next/server";
import { applyOrderStatusChange } from "@/lib/order-status-service";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { requireAdminPermission } from "@/lib/admin-guard";

export const runtime = "nodejs";

const statusSchema = z.object({
  status: z.enum([
    "ORDER_PLACED",
    "PENDING_CONFIRMATION",
    "CONFIRMED",
    "PROCESSING",
    "PACKING",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
    "RETURN_REQUESTED",
    "RETURNED",
    "REFUNDED",
  ]),
  note: z.string().trim().max(500).optional(),
});


function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdminPermission("orders:update");
  if (guard.error) return guard.error;
  const owner = guard.actor;

  // Same-origin protection for browser mutations.
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;

  if (!origin || !appUrl) {
    return fail("Request origin could not be verified.", 403);
  }

  try {
    if (new URL(origin).origin !== new URL(appUrl).origin) {
      return fail("Cross-origin request rejected.", 403);
    }
  } catch {
    return fail("Invalid request origin.", 403);
  }

  const parsed = statusSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid status update.",
      400,
    );
  }

  const { id } = await context.params;
  const nextStatus = parsed.data.status as OrderStatus;
  const note = parsed.data.note || null;

  try {
    const result = await applyOrderStatusChange({
      orderId: id,
      nextStatus,
      note,
      actor: owner,
      ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
      source: "admin",
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";

    const errors: Record<string, { message: string; status: number }> = {
      ORDER_NOT_FOUND: {
        message: "Order not found.",
        status: 404,
      },
      DEMO_ORDER: {
        message: "Demo orders are read-only.",
        status: 409,
      },
      INVALID_TRANSITION: {
        message: "This order status transition is not allowed.",
        status: 409,
      },
      ONLINE_PAYMENT_NOT_CAPTURED: {
        message: "This prepaid order has no verified payment yet. It confirms automatically once the gateway confirms the money.",
        status: 409,
      },
      OWNER_ONLY_CANCEL: {
        message: "Only the owner can cancel orders.",
        status: 403,
      },
      REFUND_REQUIRED: {
        message: "This order has a captured payment or collected COD payment. Complete the appropriate refund workflow before cancellation.",
        status: 409,
      },
      ORDER_CHANGED: {
        message: "The order changed during this request. Refresh and try again.",
        status: 409,
      },
    };

    const known = errors[reason];

    if (!known) {
      console.error("Admin order status update error:", error);
    }

    return fail(
      known?.message ?? "Unable to update order status.",
      known?.status ?? 500,
    );
  }
}