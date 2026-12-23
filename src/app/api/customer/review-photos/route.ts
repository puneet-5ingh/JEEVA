import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { InvalidImageError, localMediaEnabled, saveLocalImage } from "@/lib/media-storage";
import { imageDimensions } from "@/lib/listing-checks";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];
const MIN_SIDE = 300;

// Signed-in customers upload photos for their own reviews (images only). Same storage as product photos.
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to add photos." }, { status: 401 });
  const limited = rateLimit(`review-photo:${customer.id}`, 20, 60 * 60 * 1000);
  if (!limited.ok) return NextResponse.json({ error: "Too many uploads. Please try again later." }, { status: 429 });

  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  try {
    const data = await request.formData();
    const file = data.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
    if (!ALLOWED.includes(file.type)) return NextResponse.json({ error: "Only JPG, PNG and WebP photos are allowed." }, { status: 400 });
    if (file.size < 1 || file.size > MAX_BYTES) return NextResponse.json({ error: "Each photo must be smaller than 8 MB." }, { status: 400 });
    const size = imageDimensions(Buffer.from(await file.slice(0, 256 * 1024).arrayBuffer()));
    if (size && Math.min(size.width, size.height) < MIN_SIDE) return NextResponse.json({ error: `This photo is too small (${size.width}×${size.height}). Use one at least ${MIN_SIDE} px on each side.` }, { status: 400 });
    const folderId = customer.id.replace(/[^a-z0-9]/gi, "");

    // No Cloudinary keys: keep the photo on our own server (shrunk to WebP, with a card-size copy).
    if (localMediaEnabled() || !cloud || !apiKey || !apiSecret) {
      try {
        const saved = await saveLocalImage(Buffer.from(await file.arrayBuffer()), "reviews", folderId);
        return NextResponse.json({ url: saved.url });
      } catch (error) {
        if (error instanceof InvalidImageError) return NextResponse.json({ error: "This file is not a readable image. Try another photo." }, { status: 400 });
        throw error;
      }
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = `jeeva/reviews/${folderId}`;
    const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}` + apiSecret).digest("hex");
    const upload = new FormData();
    upload.append("file", file, file.name);
    upload.append("api_key", apiKey);
    upload.append("timestamp", timestamp);
    upload.append("folder", folder);
    upload.append("signature", signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, { method: "POST", body: upload, cache: "no-store" });
    const result = (await response.json()) as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !result.secure_url) {
      console.error("Review photo upload failed:", result.error?.message || response.status);
      return NextResponse.json({ error: "Photo upload failed. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ url: result.secure_url });
  } catch (error) {
    console.error("Review photo upload error:", error);
    return NextResponse.json({ error: "Unable to upload the photo." }, { status: 500 });
  }
}
