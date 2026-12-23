import { brandIcon } from "@/lib/brand-icon";

// Home-screen icon for iPhone and iPad (Safari ignores SVG icons).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return brandIcon(180);
}
