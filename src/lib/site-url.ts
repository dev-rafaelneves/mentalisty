const DEFAULT_SITE_URL = "https://mentalisty.web.app";

/**
 * Resolves the canonical public origin for metadata, Open Graph, robots.txt, and sitemap.xml.
 * Supports custom Firebase Hosting domains via NEXT_PUBLIC_APP_URL without code changes.
 */
export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, "");
}
