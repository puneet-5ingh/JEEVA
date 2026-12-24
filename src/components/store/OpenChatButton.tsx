"use client";

import type { ReactNode } from "react";

/** Opens the JEEVA chat box from anywhere on the page. */
export default function OpenChatButton({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event("jeeva:open-chat"))}>
      {children}
    </button>
  );
}
