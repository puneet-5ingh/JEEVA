import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/owner-auth";
import { InvalidImageError, localMediaEnabled, saveLocalFile, saveLocalImage } from "@/lib/media-storage";

export const runtime = "nodejs";

function validOrigin(request: NextRequest) {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");
  if (!appUrl || !origin) return false;
  try { return new URL(origin).origin === new URL(appUrl).origin; } catch { return false; }
}

export async function POST(request: NextRequest) {
  try {
    const owner = await getOwnerSession();
    if (!owner) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    if (!validOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const data = await request.formData();
    const file = data.get("file");
    const mediaType = data.get("mediaType") === "VIDEO" ? "VIDEO" : "IMAGE";
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a media file." }, { status: 400 });
    const allowedTypes = mediaType === "VIDEO"
      ? ["video/mp4", "video/webm", "video/quicktime"]
      : ["image/jpeg", "image/png", "image/webp"];
    const maxBytes = mediaType === "VIDEO" ? 100 * 1024 * 1024 : 10 * 1024 * 1024;
    if (!allowedTypes.includes(file.type)) return NextResponse.json({ error: mediaType === "VIDEO" ? "Only MP4, WebM and MOV videos are allowed." : "Only JPG, PNG and WebP images are allowed." }, { status: 400 });
    if (file.size < 1 || file.size > maxBytes) return NextResponse.json({ error: mediaType === "VIDEO" ? "Video must be smaller than 100 MB." : "Image must be smaller than 10 MB." }, { status: 400 });

    // No Cloudinary keys: keep the file on our own server (photos shrunk to WebP with a card-size copy).
    if (localMediaEnabled() || !cloud || !apiKey || !apiSecret) {
      const buffer = Buffer.from(await file.arrayBuffer());
      try {
        if (mediaType === "VIDEO") {
          const extension = file.type === "video/webm" ? "webm" : file.type === "video/quicktime" ? "mov" : "mp4";
          const saved = await saveLocalFile(buffer, "admin", "videos", extension);
          return NextResponse.json({ url: saved.url, type: mediaType });
        }
        const saved = await saveLocalImage(buffer, "admin", "images");
        return NextResponse.json({ url: saved.url, type: mediaType });
      } catch (error) {
        if (error instanceof InvalidImageError) return NextResponse.json({ error: "This file is not a readable image. Try another photo." }, { status: 400 });
        throw error;
      }
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = "jeeva/products";
    const signatureBase = `folder=${folder}&timestamp=${timestamp}`;
    const signature = createHash("sha1").update(signatureBase + apiSecret).digest("hex");
    const upload = new FormData();
    upload.append("file", file, file.name);
    upload.append("api_key", apiKey);
    upload.append("timestamp", timestamp);
    upload.append("folder", folder);
    upload.append("signature", signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/${mediaType === "VIDEO" ? "video" : "image"}/upload`, { method: "POST", body: upload, cache: "no-store" });
    const result = await response.json() as { secure_url?: string; public_id?: string; error?: { message?: string } };
    if (!response.ok || !result.secure_url) {
      console.error("Cloudinary upload failed:", result.error?.message || response.status);
      return NextResponse.json({ error: "Cloud image upload failed. Check Cloudinary configuration and try again." }, { status: 502 });
    }
    return NextResponse.json({ url: result.secure_url, publicId: result.public_id, type: mediaType });
  } catch (error) {
    console.error("Admin image upload failed:", error);
    return NextResponse.json({ error: "Unable to upload image." }, { status: 500 });
  }
}
