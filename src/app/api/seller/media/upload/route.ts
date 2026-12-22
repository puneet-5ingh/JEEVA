import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import { devLocalUploadEnabled } from "@/lib/dev-local-upload";
import { imageDimensions, MIN_IMAGE_SIDE } from "@/lib/listing-checks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

function validOrigin(request: NextRequest) {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");
  if (!appUrl || !origin) return false;
  try { return new URL(origin).origin === new URL(appUrl).origin; } catch { return false; }
}

// Sellers upload product photos only (images, not video). Same Cloudinary account as admin media, separate folder.
export async function POST(request: NextRequest) {
  try {
    const customer = await getCustomerSession();
    if (!customer) return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });
    const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true } });
    if (!seller || seller.status !== "ACTIVE") return NextResponse.json({ error: "This account is not an active seller." }, { status: 403 });
    if (!validOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if ((!cloud || !apiKey || !apiSecret) && !devLocalUploadEnabled()) {
      return NextResponse.json({ error: "Product image storage is not configured yet. Please contact JEEVA." }, { status: 503 });
    }

    const data = await request.formData();
    const file = data.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    if (!ALLOWED.includes(file.type)) return NextResponse.json({ error: "Only JPG, PNG and WebP images are allowed." }, { status: 400 });
    if (file.size < 1 || file.size > MAX_BYTES) return NextResponse.json({ error: "Each image must be smaller than 10 MB." }, { status: 400 });
    // Image quality: very small photos look blurry on product pages.
    const size = imageDimensions(Buffer.from(await file.slice(0, 256 * 1024).arrayBuffer()));
    if (size && Math.min(size.width, size.height) < MIN_IMAGE_SIDE) {
      return NextResponse.json({ error: `This photo is ${size.width}×${size.height} px. Use a clearer photo at least ${MIN_IMAGE_SIDE} px on each side.` }, { status: 400 });
    }

    // Development only: no Cloudinary keys, so store the photo under public/uploads (never in production).
    if (!cloud || !apiKey || !apiSecret) {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const dir = path.join(process.cwd(), "public", "uploads", "seller-products", seller.id);
      await mkdir(dir, { recursive: true });
      const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
      await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
      return NextResponse.json({ url: `/uploads/seller-products/${seller.id}/${name}` });
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = `jeeva/seller-products/${seller.id}`;
    const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}` + apiSecret).digest("hex");
    const upload = new FormData();
    upload.append("file", file, file.name);
    upload.append("api_key", apiKey);
    upload.append("timestamp", timestamp);
    upload.append("folder", folder);
    upload.append("signature", signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, { method: "POST", body: upload, cache: "no-store" });
    const result = await response.json() as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !result.secure_url) {
      console.error("Seller image upload failed:", result.error?.message || response.status);
      return NextResponse.json({ error: "Image upload failed. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ url: result.secure_url });
  } catch (error) {
    console.error("Seller image upload error:", error);
    return NextResponse.json({ error: "Unable to upload image." }, { status: 500 });
  }
}
