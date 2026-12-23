import { ImageResponse } from "next/og";

/**
 * The JEEVA "J" mark as a PNG, drawn the same as src/app/icon.svg (gold J on onyx).
 * `maskable` keeps the letter inside the safe zone Android uses for round and squircle icons;
 * `rounded` adds the corner radius of the SVG (Apple rounds its icons itself, so it is off there).
 */
export function brandIcon(size: number, { maskable = false, rounded = false }: { maskable?: boolean; rounded?: boolean } = {}) {
  const letter = Math.round(size * (maskable ? 0.46 : 0.66));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#090909",
          borderRadius: rounded ? Math.round(size * 0.16) : 0,
          color: "#D4AF72",
          fontSize: letter,
          fontFamily: "serif",
          lineHeight: 1,
          paddingBottom: Math.round(size * 0.04),
        }}
      >
        J
      </div>
    ),
    { width: size, height: size },
  );
}
