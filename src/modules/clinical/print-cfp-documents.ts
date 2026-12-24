import type { CfpDocumentDoc } from "@/lib/firebase/types";
import {
  escapePrintHtml,
  PRINT_BASE_CSS,
  PRINT_BRAND_EMBLEM_SVG,
} from "@/lib/print-brand";
import { printHtmlDocument } from "@/lib/print-html";
import { formatDateKeyBr } from "@/modules/finance/validators";
import { CFP_DOCUMENT_TYPE_META } from "./cfp-documents";

function formatParagraphsHtml(text: string): string {
  return text
    .split(/\r?\n\r?\n+/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p>${escapePrintHtml(block).replace(/\r?\n/g, "<br />")}</p>`,
    )
    .join("");
}

export function renderCfpDocumentPrintHtml(doc: CfpDocumentDoc): string {
  const meta = CFP_DOCUMENT_TYPE_META[doc.type];
  const issueDateBr = formatDateKeyBr(doc.issueDate);
  const patientDisplay = doc.patientSocialNameSnapshot
    ? `${doc.patientSocialNameSnapshot} (${doc.patientNameSnapshot})`
    : doc.patientNameSnapshot;

  const isDraft = doc.status !== "FINALIZED";
  const finalizedBr = doc.finalizedAt
    ? new Date(doc.finalizedAt).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : null;

  const bodySectionHtml =
    doc.type === "PSYCHOLOGICAL_CERTIFICATE"
      ? `
      <section class="doc-section">
        <h2>2. Atestado / Registro Técnico</h2>
        <div class="prose-box">
          ${
            doc.certificateStatement
              ? formatParagraphsHtml(doc.certificateStatement)
              : "<p><em>(Texto técnico pendente de preenchimento)</em></p>"
          }
          ${
            doc.leaveDays
              ? `<p class="highlight-line"><strong>Período recomendado de afastamento / repouso:</strong> <span class="mono">${doc.leaveDays}</span> ${doc.leaveDays === 1 ? "dia" : "dias"} a contar de <span class="mono">${escapePrintHtml(issueDateBr)}</span>.</p>`
              : ""
          }
          ${
            doc.cidCode
              ? `<p class="cid-line"><strong>Classificação diagnóstica (CID):</strong> <span class="mono">${escapePrintHtml(doc.cidCode)}</span> — registrado mediante estrita necessidade e autorização expressa da pessoa atendida (Res. CFP nº 06/2019, Art. 10 §2º).</p>`
              : ""
          }
          ${
            doc.validityNote
              ? `<p class="note-line"><strong>Validade / Observação:</strong> ${escapePrintHtml(doc.validityNote)}</p>`
              : ""
          }
        </div>
      </section>
    `
      : doc.type === "PSYCHOLOGICAL_OPINION"
        ? `
      <section class="doc-section">
        <h2>2. Descrição da Demanda / Questão Focal</h2>
        <div class="prose">
          ${
            doc.reportDemandDescription
              ? formatParagraphsHtml(doc.reportDemandDescription)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      <section class="doc-section">
        <h2>3. Análise</h2>
        <div class="prose">
          ${
            doc.reportAnalysis
              ? formatParagraphsHtml(doc.reportAnalysis)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      <section class="doc-section">
        <h2>4. Conclusão</h2>
        <div class="prose">
          ${
            doc.reportConclusion
              ? formatParagraphsHtml(doc.reportConclusion)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      <section class="doc-section">
        <h2>5. Referências</h2>
        <div class="prose">
          ${
            doc.reportReferences
              ? formatParagraphsHtml(doc.reportReferences)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>
    `
        : `
      <section class="doc-section">
        <h2>2. Descrição da Demanda</h2>
        <div class="prose">
          ${
            doc.reportDemandDescription
              ? formatParagraphsHtml(doc.reportDemandDescription)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      <section class="doc-section">
        <h2>3. Procedimento</h2>
        <div class="prose">
          ${
            doc.reportProcedure
              ? formatParagraphsHtml(doc.reportProcedure)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      <section class="doc-section">
        <h2>4. Análise</h2>
        <div class="prose">
          ${
            doc.reportAnalysis
              ? formatParagraphsHtml(doc.reportAnalysis)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      <section class="doc-section">
        <h2>5. Conclusão</h2>
        <div class="prose">
          ${
            doc.reportConclusion
              ? formatParagraphsHtml(doc.reportConclusion)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>

      ${
        doc.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT" || doc.reportReferences
          ? `<section class="doc-section">
        <h2>6. Referências</h2>
        <div class="prose">
          ${
            doc.reportReferences
              ? formatParagraphsHtml(doc.reportReferences)
              : "<p><em>(Pendente)</em></p>"
          }
        </div>
      </section>`
          : ""
      }
    `;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapePrintHtml(meta.label)} ${escapePrintHtml(doc.documentCode)} — ${escapePrintHtml(doc.patientNameSnapshot)}</title>
  <style>
    ${PRINT_BASE_CSS}
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: var(--ink);
      background: #ffffff;
      margin: 0;
      padding: 30px 36px;
      line-height: 1.7;
      font-size: 13.5px;
    }
    .sheet {
      max-width: 740px;
      margin: 0 auto;
      border: 1px solid var(--border);
      border-top: 4px solid var(--eucalyptus);
      border-radius: 14px;
      padding: 32px 36px;
      background: #ffffff;
    }
    .draft-banner {
      margin-bottom: 16px;
      padding: 9px 14px;
      border: 1px dashed #c78b5e;
      border-radius: 8px;
      background: #fbf4ef;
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
      padding-bottom: 16px;
      margin-bottom: 22px;
      gap: 16px;
      position: relative;
    }
    header::after {
      content: "";
      position: absolute;
      left: 0;
      bottom: -1.5px;
      width: 70px;
      height: 2px;
      background: var(--terracotta);
    }
    h1 {
      margin: 0;
      font-size: 21px;
      color: var(--eucalyptus-deep);
      line-height: 1.2;
      letter-spacing: -0.015em;
    }
    .sub {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 3px;
    }
    .code-pill {
      background: var(--eucalyptus-soft);
      border: 1px solid #bfd7cc;
      color: var(--eucalyptus-deep);
      border-radius: 10px;
      padding: 8px 13px;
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
      font-size: 13px;
      font-weight: 700;
    }
    .ident-box {
      background: var(--linen);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 18px;
      margin-bottom: 22px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12px;
      line-height: 1.75;
    }
    .ident-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 13.5px;
      font-weight: 700;
      color: var(--eucalyptus-deep);
      margin: 0 0 8px;
      padding-bottom: 5px;
      border-bottom: 1px solid var(--border);
    }
    .ident-box strong { color: var(--eucalyptus-deep); }
    .doc-section {
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .doc-section h2 {
      font-size: 14px;
      color: var(--eucalyptus-deep);
      margin: 0 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid var(--border);
    }
    .prose p {
      margin: 0 0 10px;
      text-align: justify;
    }
    .prose-box {
      background: #fdfcfa;
      border: 1px solid #e6e1d6;
      border-radius: 10px;
      padding: 16px 20px;
    }
    .prose-box p {
      margin: 0 0 10px;
      text-align: justify;
    }
    .prose-box p:last-child { margin-bottom: 0; }
    .highlight-line {
      margin-top: 12px !important;
      padding: 9px 12px;
      background: var(--eucalyptus-soft);
      border-radius: 8px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12px;
      color: var(--eucalyptus-deep);
    }
    .cid-line, .note-line {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11.5px;
      color: var(--muted);
    }
    .date-line {
      text-align: right;
      margin: 24px 0 38px;
      font-size: 13px;
      color: var(--muted);
    }
    .signature {
      text-align: center;
      page-break-inside: avoid;
    }
    .sig-line {
      width: 280px;
      margin: 0 auto 8px;
      border-top: 1px solid #6b726e;
    }
    .seal {
      margin-top: 24px;
      padding: 10px 14px;
      border: 1px solid #bfd7cc;
      border-left: 3px solid var(--eucalyptus);
      border-radius: 0 8px 8px 0;
      background: var(--eucalyptus-soft);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10.5px;
      color: var(--eucalyptus-deep);
      line-height: 1.55;
      page-break-inside: avoid;
    }
    .ethics-note {
      margin-top: 12px;
      padding: 9px 13px;
      border: 1px solid #e7ccb8;
      border-left: 3px solid var(--terracotta);
      border-radius: 0 8px 8px 0;
      background: var(--terracotta-soft);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10.5px;
      color: #7c4427;
      line-height: 1.5;
    }
    footer {
      margin-top: 16px;
      text-align: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10px;
      color: var(--muted);
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 1px solid var(--border); padding: 22px 26px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${
      isDraft
        ? `<div class="draft-banner">Pré-visualização de Rascunho — Documento ainda não finalizado (sem validade oficial)</div>`
        : ""
    }

    <header>
      <div class="brand-lockup">
        ${PRINT_BRAND_EMBLEM_SVG}
        <div>
          <div class="brand-text-eyebrow">${escapePrintHtml(meta.articleRef)}</div>
          <h1>${escapePrintHtml(doc.title || meta.label)}</h1>
          <div class="sub">${escapePrintHtml(doc.organizationNameSnapshot)}</div>
        </div>
      </div>
      <div class="code-pill">
        <span class="code-label">Código CFP</span>
        <span class="code-val mono">${escapePrintHtml(doc.documentCode)}</span>
      </div>
    </header>

    <div class="ident-box">
      <div class="ident-title">1. Identificação</div>
      <div><strong>Pessoa atendida:</strong> ${escapePrintHtml(patientDisplay)}</div>
      <div><strong>Solicitante:</strong> ${escapePrintHtml(doc.requester || "Não informado")}</div>
      <div><strong>Finalidade:</strong> ${escapePrintHtml(doc.purpose || "Não informada")}</div>
      <div><strong>Psicólogo(a) responsável:</strong> ${escapePrintHtml(doc.authorNameSnapshot)} · <span class="mono">CRP ${escapePrintHtml(doc.authorCrpSnapshot)}</span></div>
      <div><strong>Data de emissão:</strong> <span class="mono">${escapePrintHtml(issueDateBr)}</span></div>
    </div>

    ${bodySectionHtml}

    <div class="date-line">Emitido em <span class="mono">${escapePrintHtml(issueDateBr)}</span>.</div>

    <div class="signature">
      <div class="sig-line"></div>
      <div><strong>${escapePrintHtml(doc.authorNameSnapshot)}</strong></div>
      <div class="sub">Psicólogo(a) · <span class="mono">CRP ${escapePrintHtml(doc.authorCrpSnapshot)}</span></div>
    </div>

    ${
      doc.status === "FINALIZED" && doc.contentSha256
        ? `<div class="seal">
            <strong>Registro Oficial Travado (Imutável · Guarda Mínima 5 anos):</strong> Finalizado em <span class="mono">${escapePrintHtml(finalizedBr ?? issueDateBr)}</span> por ${escapePrintHtml(doc.authorNameSnapshot)} (<span class="mono">CRP ${escapePrintHtml(doc.authorCrpSnapshot)}</span>).<br />
            <strong>Integridade SHA-256:</strong> <span class="mono">${escapePrintHtml(doc.contentSha256)}</span>
          </div>`
        : ""
    }

    <div class="ethics-note">
      <strong>Sigilo Profissional (Resolução CFP nº 06/2019 e Código de Ética):</strong> Este documento é de natureza sigilosa e restrito à finalidade declarada acima, sendo vedada sua reprodução ou utilização para fins diversos sem consentimento expresso da pessoa atendida e respaldo legal.
    </div>

    <footer>Mentalisty v1.2 · Psicologia Clínica · ${escapePrintHtml(meta.articleRef)}</footer>
  </div>
</body>
</html>`;
}

export function openCfpDocumentPrintWindow(doc: CfpDocumentDoc): boolean {
  return printHtmlDocument(renderCfpDocumentPrintHtml(doc));
}
