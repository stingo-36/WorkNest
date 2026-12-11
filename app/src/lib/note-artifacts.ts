/**
 * Artifacts in Notes: whole HTML pages (Claude's Export → HTML) kept inside a
 * notebook page. Shared by client and server, so no `server-only` and no DOM.
 * Storage is `lib/note-artifact-store.ts`.
 */

/** The TipTap node that places an artifact in a page (components/notes/editor-extensions.ts). */
export const ARTIFACT_NODE = "artifact";

export const ARTIFACT_PATH = "/api/note-artifacts/";
export const artifactUrl = (id: string) => `${ARTIFACT_PATH}${encodeURIComponent(id)}`;
/** The same, for someone reading through a notebook's public link. */
export const sharedArtifactUrl = (token: string) => (id: string) => `/api/shared-notes/${encodeURIComponent(token)}/${encodeURIComponent(id)}`;

/** Vercel functions accept ~4.5 MB per request. */
export const MAX_ARTIFACT_BYTES = 4 * 1024 * 1024;

/**
 * What a saved page may do. `allow-same-origin` is left out on purpose: without
 * it the page gets an origin of its own, so its scripts run but can't read
 * WorkNest's page, cookies, storage or API. Links open outside the sandbox,
 * or sites like YouTube would load broken.
 */
export const ARTIFACT_SANDBOX = "allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox";

export const looksLikeHtml = (text: string) => /<(?:!doctype\s+html|html|head|body|main|section|div|svg|style|script)\b/i.test(text);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** The page's own `<title>`, or the file name without its extension. */
export function artifactTitle(html: string, fileName = "") {
  const raw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const title = raw.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, name: string) => ENTITIES[name]!).replace(/\s+/g, " ").trim();
  return (title || fileName.replace(/\.html?$/i, "").trim() || "Artifact").slice(0, 200);
}

/** Uses the features only claude.ai provides (asking Claude, connected apps, shared data). */
export const needsClaude = (html: string) => /\bwindow\.claude\b/.test(html);

export const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/**
 * Runs before the page's own scripts:
 * - `#topic` links scroll by hand (an embedded page can't be relied on to follow
 *   them), and links to other sites open a new tab instead of replacing the page;
 * - a page with no origin throws when it touches localStorage, which would stop
 *   its scripts, so it gets one that lasts until it is closed.
 */
const HELPER = `<script>(()=>{
for(const name of ["localStorage","sessionStorage"]){try{window[name]}catch{const m=new Map();Object.defineProperty(window,name,{value:{getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:k=>{m.delete(String(k))},clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}})}}
document.addEventListener("click",e=>{
const a=e.target instanceof Element?e.target.closest("a[href]"):null;if(!a||e.defaultPrevented)return;
const href=a.getAttribute("href");
if(href.startsWith("#")){e.preventDefault();let id=href.slice(1);try{id=decodeURIComponent(id)}catch{}
const t=id?document.getElementById(id)||document.getElementsByName(id)[0]:document.documentElement;if(t)t.scrollIntoView()}
else if(/^(https?:)?\\/\\//i.test(href)){a.target="_blank";a.rel="noopener noreferrer"}
})})()</script>`;

/**
 * The stored page, ready to show: the helper above goes in first, and the page is
 * told to use its light theme (Claude's artifacts follow `data-theme`), since
 * WorkNest is light only. The stored HTML itself is never changed.
 */
export function prepareArtifact(html: string) {
  const open = /<html(?=[\s>])[^>]*>/i.exec(html);
  if (!open) return `<!doctype html><html data-theme="light">${HELPER}${html.replace(/^\s*<!doctype[^>]*>/i, "")}`;
  const tag = /\sdata-theme\s*=/i.test(open[0]) ? open[0] : open[0].replace(/^<html/i, '<html data-theme="light"');
  const rest = html.slice(open.index + open[0].length);
  const head = /^(?:\s|<!--[\s\S]*?-->)*<head(?:\s[^>]*)?>/i.exec(rest)?.[0] ?? "";
  return html.slice(0, open.index) + tag + head + HELPER + rest.slice(head.length);
}

/**
 * The one way WorkNest serves saved HTML as a page. The `sandbox` policy is sent
 * with the file itself: even opened directly in a tab, not just in our iframe,
 * its scripts can't act as WorkNest.
 */
export const artifactResponse = (html: string) =>
  new Response(prepareArtifact(html), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `sandbox ${ARTIFACT_SANDBOX}; frame-ancestors 'self'`,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
      "Cache-Control": "private, no-cache",
    },
  });
