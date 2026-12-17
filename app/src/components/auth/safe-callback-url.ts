/**
 * Only same-origin, path-relative redirect targets are accepted. Anything else
 * (absolute URL, protocol-relative `//evil.com`, backslash trickery) falls back —
 * otherwise `?callbackUrl=` is an open redirect. Browsers drop tabs and line breaks
 * from an address, so `/<tab>/evil.com` is `//evil.com` too (2026-12-17). The login
 * page and the `login` action both use this one check.
 */
export function safeCallbackUrl(raw: string | undefined, fallback = "/dashboard"): string {
  if (!raw) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (/[\u0000-\u001f\\]/.test(raw)) return fallback;
  return raw;
}
