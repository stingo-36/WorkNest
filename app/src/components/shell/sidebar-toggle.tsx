"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useLayoutEffect, useSyncExternalStore } from "react";

import { SIDEBAR_KEY as KEY } from "@/components/shell/boot-script";

const EVENT = "wn-sidebar-change";

/**
 * Open or closed sidebar (2026-12-17). Closed is a narrow strip of icons, drawn by CSS
 * from `data-side="closed"` on <html>. Like the theme, the choice is remembered on this
 * device and set before first paint (boot-script.ts), so a closed sidebar never flashes open.
 */

function apply(closed: boolean) {
  if (closed) document.documentElement.dataset.side = "closed";
  else delete document.documentElement.dataset.side;
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (notify: () => void) => {
  window.addEventListener(EVENT, notify);
  return () => window.removeEventListener(EVENT, notify);
};

export function useSidebarClosed() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.side === "closed", () => false);
}

export function SidebarToggle() {
  const closed = useSidebarClosed();
  // The script doesn't run when the workspace is entered without a page load (signing in).
  useLayoutEffect(() => {
    try {
      apply(localStorage.getItem(KEY) === "closed");
    } catch {
      // Storage blocked: stays open.
    }
  }, []);
  const Icon = closed ? PanelLeftOpen : PanelLeftClose;
  const label = closed ? "Open sidebar" : "Close sidebar";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={!closed}
      aria-controls="app-dock"
      className="app-side-toggle"
      onClick={() => {
        try {
          localStorage.setItem(KEY, closed ? "open" : "closed");
        } catch {
          // Still switches for this visit.
        }
        apply(!closed);
      }}
    >
      <Icon aria-hidden="true" />
    </button>
  );
}
