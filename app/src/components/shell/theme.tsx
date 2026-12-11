"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

import { menuItemClass } from "@/components/shell/menu";

const KEY = "wn-theme";
const EVENT = "wn-theme-change";

/**
 * Runs before first paint (inline in the workspace layout) so a dark choice
 * never flashes white. Same rule as `wantsDark`: a saved choice wins, else the
 * device setting.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

function wantsDark() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved === "dark";
  } catch {
    // Storage blocked: follow the device.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function apply(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Dark mode belongs to the signed-in workspace only (the homepage and sign-in keep
 * their own light look), so the class is added on entering it and removed on leaving.
 * The inline script covers the first load; this covers client navigations.
 */
export function ThemeSync() {
  useEffect(() => {
    apply(wantsDark());
    const device = window.matchMedia("(prefers-color-scheme: dark)");
    const onDevice = () => apply(wantsDark()); // only matters while nothing is saved
    device.addEventListener("change", onDevice);
    return () => {
      device.removeEventListener("change", onDevice);
      document.documentElement.classList.remove("dark");
    };
  }, []);
  return null;
}

const subscribe = (notify: () => void) => {
  window.addEventListener(EVENT, notify);
  return () => window.removeEventListener(EVENT, notify);
};

/** Account-menu row: switches between the light and dark workspace and remembers it. */
export function ThemeMenuItem() {
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"), () => false);
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      role="menuitem"
      className={menuItemClass}
      onClick={() => {
        try {
          localStorage.setItem(KEY, dark ? "light" : "dark");
        } catch {
          // Still switches for this visit.
        }
        apply(!dark);
      }}
    >
      <Icon aria-hidden="true" />
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}
