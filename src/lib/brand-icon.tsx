import { ImageResponse } from "next/og";

/**
 * The JEEVA infinity mark as a PNG, drawn exactly like src/app/icon.svg (silver ribbon on onyx: a bold
 * front sweep and a fine back sweep). Used for /favicon.ico (what Google shows in search), the iPhone
 * home-screen icon and the Android app icons.
 * `maskable` keeps the mark inside the safe zone Android uses for round and squircle icons;
 * `rounded` adds the corner radius of the SVG (Apple rounds its icons itself, so it is off there).
 */
function markSvg({ maskable, rounded }: { maskable: boolean; rounded: boolean }) {
  // The ribbon is 48 x 24 units; maskable icons shrink it toward the centre.
  const scale = maskable ? 0.72 : 1;
  const tx = 32 - 24 * scale;
  const ty = 32 - 12 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="8" y1="20" x2="56" y2="44" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#BDBDBD"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient></defs><rect width="64" height="64" rx="${rounded ? 14 : 0}" fill="#0A0A0A"/><g transform="translate(${tx} ${ty}) scale(${scale})" fill="none" stroke-linecap="round"><path d="M24 12C20 6.5 15 4 11 4C7 4 4 7.5 4 12M24 12C28 17.5 33 20 37 20C41 20 44 16.5 44 12" stroke="rgba(255,255,255,.5)" stroke-width="2"/><path d="M4 12C4 16.5 7 20 11 20C15 20 20 17.5 24 12C28 6.5 33 4 37 4C41 4 44 7.5 44 12" stroke="url(#g)" stroke-width="4.6"/></g></svg>`;
}

export function brandIcon(size: number, { maskable = false, rounded = false }: { maskable?: boolean; rounded?: boolean } = {}) {
  const src = `data:image/svg+xml;base64,${Buffer.from(markSvg({ maskable, rounded })).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "transparent" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={src} width={size} height={size} />
      </div>
    ),
    { width: size, height: size },
  );
}
