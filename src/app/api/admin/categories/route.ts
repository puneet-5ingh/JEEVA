import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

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

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET() {
  try {
    const owner = await getOwnerSession();

    if (!owner) {
      return responseError("Unauthorized.", 401);
    }

    const categories = await db.category.findMany({
      orderBy: [
        { sortOrder: "asc" },
        { name: "asc" },
      ],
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

    return NextResponse.json({ categories });
  } catch (error) {
    console.error("Admin categories fetch failed:", error);
    return responseError("Unable to load categories.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const owner = await getOwnerSession();

    if (!owner) {
      return responseError("Unauthorized.", 401);
    }

    if (!validOrigin(request)) {
      return responseError("Invalid request origin.", 403);
    }

    const rawBody: unknown = await request.json();

    if (!isRecord(rawBody)) {
      return responseError("Invalid request body.");
    }

    const name = text(rawBody.name, 120);
    const slug = slugify(text(rawBody.slug, 180) || name);

    if (!name) {
      return responseError("Category name is required.");
    }

    if (!slug) {
      return responseError("A valid category URL slug is required.");
    }

    const displayType = text(rawBody.displayType, 30) || "GRID";
    const animationStyle = text(rawBody.animationStyle, 30) || "FADE";

    if (!DISPLAY_TYPES.includes(displayType as typeof DISPLAY_TYPES[number])) {
      return responseError("Invalid category display template.");
    }

    if (!ANIMATION_STYLES.includes(animationStyle as typeof ANIMATION_STYLES[number])) {
      return responseError("Invalid category animation style.");
    }

    const sortOrderValue = Number(rawBody.sortOrder ?? 0);

    if (
      !Number.isInteger(sortOrderValue) ||
      sortOrderValue < 0 ||
      sortOrderValue > 100000
    ) {
      return responseError("Invalid category sort order.");
    }

    const parentId = text(rawBody.parentId, 100) || null;

    if (parentId) {
      const parent = await db.category.findUnique({
        where: { id: parentId },
        select: { id: true, parentId: true },
      });

      if (!parent) {
        return responseError("Parent category was not found.");
      }

      if (parent.parentId) {
        return responseError("Only one subcategory level is supported.");
      }
    }

    const existingSlug = await db.category.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (existingSlug) {
      return responseError("This category URL slug is already in use.", 409);
    }

    const category = await db.category.create({
      data: {
        name,
        slug,
        description: text(rawBody.description, 2000) || null,
        parentId,
        imageUrl: text(rawBody.imageUrl, 2000) || null,
        bannerUrl: text(rawBody.bannerUrl, 2000) || null,
        heroTitle: text(rawBody.heroTitle, 200) || null,
        heroDescription: text(rawBody.heroDescription, 1000) || null,
        displayType,
        animationStyle,
        sortOrder: sortOrderValue,
        isActive: rawBody.isActive !== false,
      },
      include: {
        children: true,
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
      },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    console.error("Admin category creation failed:", error);

    if (
      isRecord(error) &&
      error.code === "P2002"
    ) {
      return responseError("This category slug is already in use.", 409);
    }

    return responseError("Unable to create category.", 500);
  }
}
