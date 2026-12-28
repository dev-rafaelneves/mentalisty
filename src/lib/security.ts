/**
 * Shared defensive security helpers (v1.5 Fase 1):
 * - OWASP CSV Formula Injection neutralization for Receita Saúde & Livro-Caixa exports
 * - Strict HTTPS-only URL validation & render-time sanitization (CFP Res. nº 09/2024)
 */

const SAFE_SIGNED_DECIMAL_RE = /^-?\d+(?:[.,]\d+)?$/;
const CSV_FORMULA_PREFIX_RE = /^(?:[\t\r]|[\t\r ]*[=+\-@])/;

/**
 * Escapes a CSV cell (semicolon-delimited pt-BR format) and neutralizes
 * Excel / LibreOffice / Google Sheets formula injection payloads (`=`, `+`, `-`, `@`, tab, CR).
 * Pure signed numeric values (e.g. `-120,50`) remain valid numbers without formula risk.
 */
export function escapeCsvCell(value: string): string {
  const normalized = value ?? "";
  const neutralized =
    CSV_FORMULA_PREFIX_RE.test(normalized) &&
    !SAFE_SIGNED_DECIMAL_RE.test(normalized.trim())
      ? `'${normalized}`
      : normalized;

  const safe = neutralized.replace(/"/g, '""');
  return /[;"\r\n]/.test(safe) ? `"${safe}"` : safe;
}

/**
 * Validates that a URL strictly uses HTTPS with a valid hostname.
 * Rejects `http://`, `javascript:`, `data:`, `vbscript:`, etc.
 */
export function isValidHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Render-time sanitizer for external links (e.g., telehealth room URLs).
 * Returns a verified `https://` URL string or `null` if invalid/unsafe.
 */
export function toSafeHttpsUrl(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!isValidHttpsUrl(trimmed)) return null;
  return new URL(trimmed).toString();
}
