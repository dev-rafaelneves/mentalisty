const DEFAULT_SITE_URL = "https://mentalisty.web.app";

const LOCAL_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

/**
 * Resolves the canonical public HTTPS origin for metadata, Open Graph, robots.txt, and sitemap.xml.
 * Supports custom Firebase Hosting domains via NEXT_PUBLIC_APP_URL without code changes,
 * while ignoring local development origins (e.g. http://localhost:3000 in .env.local)
 * so static production exports never leak localhost into SEO artifacts.
 */
export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;

  try {
    const parsed = new URL(raw);
    const hostname = parsed.hostname.toLowerCase();
    if (
      parsed.protocol !== "https:" ||
      LOCAL_HOSTNAMES.has(hostname) ||
      hostname.endsWith(".local")
    ) {
      return DEFAULT_SITE_URL;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return DEFAULT_SITE_URL;
  }
}
