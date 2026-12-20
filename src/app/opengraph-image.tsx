import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";

// Default share image for every page that has no image of its own (1200 x 630, the standard social size).
export const alt = `${brand.name} · ${brand.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "70px 80px",
          background: "linear-gradient(135deg, #0b0a09 0%, #17140f 55%, #0b0a09 100%)",
          color: "#f5f0e7",
          fontFamily: "sans-serif",
          border: "1px solid rgba(212,175,114,0.35)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 90, height: 1, background: "#d4af72" }} />
          <div style={{ fontSize: 22, letterSpacing: 8, textTransform: "uppercase", color: "#d4af72" }}>Considered style</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 150, letterSpacing: 26, color: "#f5f0e7", lineHeight: 1 }}>{brand.name}</div>
          <div style={{ marginTop: 28, fontSize: 40, color: "#e7dcc8", letterSpacing: 2 }}>{brand.tagline}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 20, letterSpacing: 5, textTransform: "uppercase", color: "#a7a198" }}>
          <div style={{ display: "flex" }}>Fashion · Lifestyle · India</div>
          <div style={{ display: "flex", color: "#d4af72" }}>Free shipping across India</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
