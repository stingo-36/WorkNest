/**
 * What the workspace sets on <html> before first paint: dark mode and a closed sidebar,
 * so neither flashes. Its own module, not in theme.tsx or sidebar-toggle.tsx: a server
 * component that imports a constant from a "use client" file gets a client reference,
 * and the page then ran `function() { throw … }` instead of the script (fixed 2026-12-17).
 */
export const THEME_KEY = "wn-theme";
export const SIDEBAR_KEY = "wn-sidebar";

/** A saved choice wins, else the device setting (same rule as `wantsDark` in theme.tsx). */
const theme = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
const sidebar = `try{if(localStorage.getItem("${SIDEBAR_KEY}")==="closed")document.documentElement.dataset.side="closed"}catch(e){}`;

export const BOOT_SCRIPT = theme + sidebar;
