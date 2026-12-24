import type { TherapeuticContractDoc } from "@/lib/firebase/types";
import {
  escapePrintHtml,
  PRINT_BASE_CSS,
  PRINT_BRAND_EMBLEM_SVG,
} from "@/lib/print-brand";
import { printHtmlDocument } from "@/lib/print-html";
import { formatCpf } from "@/lib/validators";

function renderContractParagraphs(body: string): string {
  return body
    .split(/\r?\n\r?\n+/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const isHeading =
        /^CL[ÁA]USULA\s+/i.test(block) ||
        /^CONTRATO\s+DE\s+/i.test(block);
      if (isHeading && !block.includes("\n")) {
        return `<h2 class="clause-heading">${escapePrintHtml(block)}</h2>`;
      }
      const lines = block.split(/\r?\n/);
      if (lines.length > 1 && /^CL[ÁA]USULA\s+/i.test(lines[0])) {
        const heading = lines[0];
        const rest = lines.slice(1).join("\n");
        return `<div class="clause-block">
          <h2 class="clause-heading">${escapePrintHtml(heading)}</h2>
          <p>${escapePrintHtml(rest).replace(/\r?\n/g, "<br />")}</p>
        </div>`;
      }
      return `<p>${escapePrintHtml(block).replace(/\r?\n/g, "<br />")}</p>`;
    })
    .join("");
}

export function renderContractPrintHtml(doc: TherapeuticContractDoc): string {
  const isSigned = doc.status === "SIGNED";
  const createdBr = new Date(doc.createdAt).toLocaleDateString("pt-BR");
  const signedBr = doc.signedAt
    ? new Date(doc.signedAt).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "medium",
      })
    : null;
  const signerCpfFormatted = doc.signerCpfDigits
    ? formatCpf(doc.signerCpfDigits)
    : null;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapePrintHtml(doc.title)} ${escapePrintHtml(doc.contractCode)} — ${escapePrintHtml(doc.patientNameSnapshot)}</title>
  <style>
    ${PRINT_BASE_CSS}
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: var(--ink);
      background: #ffffff;
      margin: 0;
      padding: 28px 34px;
      line-height: 1.65;
      font-size: 13px;
    }
    .sheet {
      max-width: 740px;
      margin: 0 auto;
      border: 1px solid var(--border);
      border-top: 4px solid var(--eucalyptus);
      border-radius: 14px;
      padding: 28px 34px;
      background: #ffffff;
    }
    .pending-banner {
      margin-bottom: 16px;
      padding: 8px 14px;
      border: 1px dashed #c78b5e;
      border-radius: 8px;
      background: var(--terracotta-soft);
      color: #8c4820;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      font-weight: 700;
      text-align: center;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid var(--border);
      padding-bottom: 15px;
      margin-bottom: 20px;
      gap: 16px;
      position: relative;
    }
    header::after {
      content: "";
      position: absolute;
      left: 0;
      bottom: -1.5px;
      width: 68px;
      height: 2px;
      background: var(--terracotta);
    }
    h1 {
      margin: 0;
      font-size: 19px;
      color: var(--eucalyptus-deep);
      line-height: 1.25;
    }
    .sub {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      color: var(--muted);
      margin-top: 3px;
    }
    .code-pill {
      background: var(--eucalyptus-soft);
      border: 1px solid #bfd7cc;
      color: var(--eucalyptus-deep);
      border-radius: 10px;
      padding: 7px 13px;
      text-align: right;
      white-space: nowrap;
    }
    .code-label {
      display: block;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--terracotta);
    }
    .code-val {
      font-size: 12.5px;
      font-weight: 700;
    }
    .parties-box {
      background: var(--linen);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 18px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11.5px;
      line-height: 1.7;
    }
    .parties-box strong { color: var(--eucalyptus-deep); }
    .body-prose p {
      margin: 0 0 11px;
      text-align: justify;
    }
    .clause-block {
      page-break-inside: avoid;
      margin-bottom: 12px;
    }
    .clause-heading {
      font-size: 13px;
      font-weight: 700;
      color: var(--eucalyptus-deep);
      margin: 14px 0 5px;
      padding-bottom: 3px;
      border-bottom: 1px solid #eae5dc;
    }
    .signature-seal {
      margin-top: 22px;
      padding: 14px 16px;
      border: 1px solid #bfd7cc;
      border-left: 3.5px solid var(--eucalyptus);
      border-radius: 0 10px 10px 0;
      background: var(--eucalyptus-soft);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      color: var(--eucalyptus-deep);
      line-height: 1.65;
      page-break-inside: avoid;
    }
    .sig-grid {
      margin-top: 34px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      text-align: center;
      page-break-inside: avoid;
    }
    .sig-line {
      border-top: 1px solid #6b726e;
      margin-bottom: 6px;
      padding-top: 4px;
    }
    footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px dashed var(--border);
      text-align: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 9.5px;
      color: var(--muted);
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 1px solid var(--border); padding: 20px 24px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${
      !isSigned
        ? `<div class="pending-banner">${doc.status === "REVOKED" ? "Contrato Revogado (Sem Validade)" : "Aguardando Assinatura Eletrônica do Paciente"}</div>`
        : ""
    }

    <header>
      <div class="brand-lockup">
        ${PRINT_BRAND_EMBLEM_SVG}
        <div>
          <div class="brand-text-eyebrow">Contrato Terapêutico Digital · LGPD</div>
          <h1>${escapePrintHtml(doc.title)}</h1>
          <div class="sub">${escapePrintHtml(doc.organizationNameSnapshot)}</div>
        </div>
      </div>
      <div class="code-pill">
        <span class="code-label">Código</span>
        <span class="code-val mono">${escapePrintHtml(doc.contractCode)}</span>
      </div>
    </header>

    <div class="parties-box">
      <div><strong>Profissional:</strong> ${escapePrintHtml(doc.psychologistNameSnapshot)} · <span class="mono">CRP ${escapePrintHtml(doc.psychologistCrpSnapshot)}</span></div>
      <div><strong>Paciente:</strong> ${escapePrintHtml(doc.patientSocialNameSnapshot ? `${doc.patientSocialNameSnapshot} (${doc.patientNameSnapshot})` : doc.patientNameSnapshot)}</div>
      <div><strong>Emitido em:</strong> <span class="mono">${escapePrintHtml(createdBr)}</span> · <strong>Versão:</strong> <span class="mono">v${escapePrintHtml(doc.version)}</span></div>
    </div>

    <div class="body-prose">
      ${renderContractParagraphs(doc.renderedBody)}
    </div>

    ${
      isSigned && doc.contentSha256
        ? `<div class="signature-seal">
            <strong>Assinatura Eletrônica Registrada com Aceite LGPD (Imutável · Guarda de 5 anos)</strong><br />
            <strong>Assinado por:</strong> ${escapePrintHtml(doc.signerFullName ?? doc.patientNameSnapshot)}${signerCpfFormatted ? ` · <strong>CPF:</strong> <span class="mono">${escapePrintHtml(signerCpfFormatted)}</span>` : ""}<br />
            <strong>Data e hora do aceite:</strong> <span class="mono">${escapePrintHtml(signedBr ?? createdBr)}</span> · <strong>Termo LGPD:</strong> <span class="mono">v${escapePrintHtml(doc.acceptedLgpdVersion ?? "1.0")}</span><br />
            <strong>Hash de integridade SHA-256:</strong> <span class="mono">${escapePrintHtml(doc.contentSha256)}</span>
          </div>`
        : `<div class="sig-grid">
            <div>
              <div class="sig-line"></div>
              <div><strong>${escapePrintHtml(doc.psychologistNameSnapshot)}</strong></div>
              <div class="sub">Psicólogo(a) · <span class="mono">CRP ${escapePrintHtml(doc.psychologistCrpSnapshot)}</span></div>
            </div>
            <div>
              <div class="sig-line"></div>
              <div><strong>${escapePrintHtml(doc.patientNameSnapshot)}</strong></div>
              <div class="sub">Contratante / Paciente</div>
            </div>
          </div>`
    }

    <footer>Mentalisty v1.3 · Psicologia Clínica · Sigilo Profissional (CFP) &amp; LGPD (Lei nº 13.709/2018)</footer>
  </div>
</body>
</html>`;
}

export function openContractPrintWindow(doc: TherapeuticContractDoc): boolean {
  return printHtmlDocument(renderContractPrintHtml(doc));
}
