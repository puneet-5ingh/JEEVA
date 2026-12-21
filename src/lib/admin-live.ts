"use client";

import { useEffect, useRef } from "react";

// Shared live-update plumbing for the owner admin. AdminLiveRefresh broadcasts this event every
// 30 seconds (only when the owner is not typing, has no popup open and no unsaved change), and
// list pages subscribe with useAdminLive so their data updates in place, without a page reload.
export const ADMIN_LIVE_EVENT = "admin:live-refresh";

export function useAdminLive(reload: () => unknown) {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const handler = () => {
      void latest.current();
    };
    window.addEventListener(ADMIN_LIVE_EVENT, handler);
    return () => window.removeEventListener(ADMIN_LIVE_EVENT, handler);
  }, []);
}
