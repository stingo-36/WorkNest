"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The Mac check works in the background, so show what it found when the user comes back to the tab. */
export function useRefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
}
