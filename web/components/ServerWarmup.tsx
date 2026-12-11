"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const WARM_INTERVAL = 3 * 60_000;
let lastWarm = 0;

// Wakes the API function and the Neon database before the user's next action,
// so the first click after the app has been idle does not pay the cold start.
export function ServerWarmup() {
  const path = usePathname();
  useEffect(() => {
    if (path === "/login") return;
    function warm() {
      if (document.visibilityState !== "visible" || Date.now() - lastWarm < WARM_INTERVAL) return;
      lastWarm = Date.now();
      // Read the body so the request completes instead of staying open.
      void fetch("/backend/health", { cache: "no-store" }).then(response => response.text()).catch(() => { lastWarm = 0; });
    }
    warm();
    const timer = window.setInterval(warm, WARM_INTERVAL);
    document.addEventListener("visibilitychange", warm);
    window.addEventListener("focus", warm);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", warm);
      window.removeEventListener("focus", warm);
    };
  }, [path]);
  return null;
}
