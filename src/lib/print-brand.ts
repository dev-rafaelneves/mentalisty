/**
 * Shared brand emblem (M + Ψ) and editorial print styles for official Mentalisty
 * v1.0 documents (Prontuário Psicológico CFP, Recibo de Pagamento, Declaração CFP).
 */

export function escapePrintHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Mentalisty v1.0 Authorial Emblem (M + Ψ + terracotta-gold clarity dot)
 * rendered as a self-contained inline SVG safe for offline printing/PDF export.
 */
export const PRINT_BRAND_EMBLEM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="34" height="34" aria-hidden="true" style="display:block;flex-shrink:0;">
  <defs>
    <linearGradient id="m-euc" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#23584b" />
      <stop offset="100%" stop-color="#14352c" />
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#m-euc)" />
  <path d="M24 94V49C24 41.5 32.8 37.6 38.4 42.6C46.8 50.1 54.6 62.5 64 62.5C73.4 62.5 81.2 50.1 89.6 42.6C95.2 37.6 104 41.5 104 49V94" stroke="#f6f9f7" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
  <path d="M64 40V96" stroke="#f6f9f7" stroke-width="9.5" stroke-linecap="round" fill="none" />
  <circle cx="64" cy="24" r="7.5" fill="#DF9C6E" />
</svg>`;

export const PRINT_BASE_CSS = `
  @page {
    size: A4;
    margin: 14mm 16mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  :root {
    --ink: #1c211e;
    --muted: #525d57;
    --eucalyptus: #1f4e42;
    --eucalyptus-deep: #14352c;
    --eucalyptus-soft: #ecf4f0;
    --terracotta: #b86f49;
    --terracotta-soft: #fbf4ef;
    --linen: #f7f4ee;
    --border: #ddd8ce;
  }
  .brand-lockup {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }
  .brand-text-eyebrow {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--terracotta);
    margin-bottom: 2px;
  }
  .mono {
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-variant-numeric: tabular-nums;
  }
`;
