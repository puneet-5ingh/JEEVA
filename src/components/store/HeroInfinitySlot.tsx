"use client";

import { useEffect, useState } from "react";
import HeroInfinity from "@/components/store/HeroInfinity";

/**
 * Puts the hero infinity in one of two places: under the heading on phones and tablets, or in the right
 * column on a computer. Only the slot that matches the screen mounts, so the 3D piece runs once.
 */
export default function HeroInfinitySlot({ where, dark }: { where: "phone" | "desktop"; dark: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const update = () => setShow(where === "desktop" ? wide.matches : !wide.matches);
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, [where]);
  if (!show) return where === "phone" ? <div className="lg:hidden" aria-hidden="true" /> : null;
  return <HeroInfinity dark={dark} />;
}
