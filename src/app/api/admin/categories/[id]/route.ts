import { NextRequest, NextResponse } from "next/server";
import { isLocalImagePath } from "@/lib/media-paths";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const DISPLAY_TYPES = [
  "GRID",
  "HANGER",
  "FLOATING",
  "ROOM",
  "SHELF",
  "EDITORIAL",
] as const;

const ANIMATION_STYLES = [
  "NONE",
  "SWING",
  "FLOAT",
  "FADE",
  "REVEAL",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function validOrigin(request: NextRequest): boolean {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");

  if (!appUrl || !origin) return false;

  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function optionalUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;

  const url = text(value, 2000);

  if (!url) return null;
  if (isLocalImagePath(url)) return url;

  try {
    const parsed = new URL(url);

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }

    return url;
  } catch {
    return undefined;
  }
}

export async function GET(
  _request: NextRequest,
  context: RouteContext,
) {
  try {
    const owner = await getOwnerSession();

    if (!owner) {
      return errorResponse("Unauthorized.", 401);
    }

    const { id } = await context.params;

    const category = await db.category.findUnique({
      where: { id },
      include: {
        children: {
          orderBy: [
            { sortOrder: "asc" },
            { name: "asc" },
          ],
        },
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
      },
    });

    if (!category) {
      return errorResponse("Category not found.", 404);
    }

    return NextResponse.json({ category });
  } catch (error) {
    console.error("Admin category fetch failed:", error);
    return errorResponse("Unable to load category.", 500);
  }
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const owner = await getOwnerSession();

    if (!owner) {
      return errorResponse("Unauthorized.", 401);
    }

    if (!validOrigin(request)) {
      return errorResponse("Invalid request origin.", 403);
    }

    const { id } = await context.params;

    const rawBody: unknown = await request.json();

    if (!isRecord(rawBody)) {
      return errorResponse("Invalid request body.");
    }

    const existing = await db.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: { children: true },
        },
      },
    });

    if (!existing) {
      return errorResponse("Category not found.", 404);
    }

    const data: Record<string, unknown> = {};

    if ("name" in rawBody) {
      const name = text(rawBody.name, 120);

      if (!name) return errorResponse("Category name is required.");

      data.name = name;
    }

    if ("slug" in rawBody || "name" in rawBody) {
      const sourceSlug = "slug" in rawBody
        ? text(rawBody.slug, 180)
        : existing.slug;

      const slug = slugify(sourceSlug || text(rawBody.name, 120) || existing.name);

      if (!slug) return errorResponse("A valid category slug is required.");

      const duplicate = await db.category.findFirst({
        where: {
          slug,
          id: { not: id },
        },
        select: { id: true },
      });

      if (duplicate) {
        return errorResponse("This category URL slug is already in use.", 409);
      }

      data.slug = slug;
    }

    const textFields = [
      ["description", 2000],
      ["heroTitle", 200],
      ["heroDescription", 1000],
    ] as const;

    for (const [field, max] of textFields) {
      if (field in rawBody) {
        data[field] = text(rawBody[field], max) || null;
      }
    }

    for (const field of ["imageUrl", "bannerUrl"] as const) {
      if (field in rawBody) {
        const url = optionalUrl(rawBody[field]);

        if (url === undefined) {
          return errorResponse(`${field} must be a valid HTTP or HTTPS URL.`);
        }

        data[field] = url;
      }
    }

    if ("displayType" in rawBody) {
      const displayType = text(rawBody.displayType, 30);

      if (!DISPLAY_TYPES.includes(displayType as typeof DISPLAY_TYPES[number])) {
        return errorResponse("Invalid category display template.");
      }

      data.displayType = displayType;
    }

    if ("animationStyle" in rawBody) {
      const animationStyle = text(rawBody.animationStyle, 30);

      if (!ANIMATION_STYLES.includes(animationStyle as typeof ANIMATION_STYLES[number])) {
        return errorResponse("Invalid category animation style.");
      }

      data.animationStyle = animationStyle;
    }

    if ("sortOrder" in rawBody) {
      const sortOrder = Number(rawBody.sortOrder);

      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) {
        return errorResponse("Invalid category sort order.");
      }

      data.sortOrder = sortOrder;
    }

    if ("isActive" in rawBody) {
      if (typeof rawBody.isActive !== "boolean") {
        return errorResponse("isActive must be true or false.");
      }

      data.isActive = rawBody.isActive;
    }

    if ("parentId" in rawBody) {
      const parentId = text(rawBody.parentId, 100) || null;

      if (parentId === id) {
        return errorResponse("A category cannot be its own parent.");
      }

      if (parentId) {
        const parent = await db.category.findUnique({
          where: { id: parentId },
          select: { id: true, parentId: true },
        });

        if (!parent) {
          return errorResponse("Parent category was not found.");
        }

        if (parent.parentId) {
          return errorResponse("Only one subcategory level is supported.");
        }

        if (existing._count.children > 0) {
          return errorResponse(
            "Move or reorganize this category's subcategories before making it a subcategory.",
          );
        }
      }

      data.parentId = parentId;
    }

    if (Object.keys(data).length === 0) {
      return errorResponse("No valid category changes were provided.");
    }

    const category = await db.$transaction(async (tx) => {
      const updated = await tx.category.update({
        where: { id },
        data,
        include: {
          children: {
            orderBy: [
              { sortOrder: "asc" },
              { name: "asc" },
            ],
          },
          _count: {
            select: {
              products: true,
              children: true,
            },
          },
        },
      });

      // A hidden parent must not leave active child departments orphaned in the storefront.
      if (data.isActive === false && existing.parentId === null) {
        await tx.category.updateMany({
          where: { parentId: id, isActive: true },
          data: { isActive: false },
        });
      }
      return updated;
    });

    return NextResponse.json({ category });
  } catch (error) {
    console.error("Admin category update failed:", error);

    if (
      isRecord(error) &&
      error.code === "P2002"
    ) {
      return errorResponse("This category slug is already in use.", 409);
    }

    return errorResponse("Unable to update category.", 500);
  }
}
