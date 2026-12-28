import {
  escapePrintHtml,
  PRINT_BASE_CSS,
  PRINT_BRAND_EMBLEM_SVG,
} from "@/lib/print-brand";
import { printHtmlDocument } from "@/lib/print-html";
import type { ProntuarioExportDocument } from "./service";
import { CLINICAL_RECORD_TYPE_META, formatEvolutionDateBr } from "./validators";

function formatPlainTextToHtml(raw: string): string {
  const lines = raw.split(/\r?\n/);
  const htmlParts: string[] = [];
  let inList = false;

  const formatInline = (line: string) => {
    const escaped = escapePrintHtml(line);
    return escaped
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (!inList) {
        htmlParts.push("<ul>");
        inList = true;
      }
      htmlParts.push(`<li>${formatInline(trimmed.slice(2))}</li>`);
      continue;
    }

    if (inList) {
      htmlParts.push("</ul>");
      inList = false;
    }

    if (trimmed.startsWith("## ")) {
      htmlParts.push(`<h4>${formatInline(trimmed.slice(3))}</h4>`);
    } else if (trimmed === "") {
      htmlParts.push('<div class="spacer"></div>');
    } else {
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }

  if (inList) {
    htmlParts.push("</ul>");
  }

  return htmlParts.join("\n");
}

export function renderProntuarioPrintHtml(doc: ProntuarioExportDocument): string {
  const exportedBr = new Date(doc.exportedAt).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
  const patientDisplay = doc.patient.socialName
    ? `${doc.patient.socialName} (${doc.patient.fullName})`
    : doc.patient.fullName;

  const anamnesisSection =
    doc.anamnesis && doc.anamnesis.length > 0
      ? `
      <section class="section">
        <h2>Anamnese Inicial</h2>
        ${doc.anamnesis
          .map(
            (item) => `
          <div class="qa">
            <div class="q">${escapePrintHtml(item.question)}</div>
            <div class="a">${formatPlainTextToHtml(item.answer)}</div>
          </div>
        `,
          )
          .join("")}
      </section>
    `
      : "";

  const evolutionsSection =
    doc.evolutions.length === 0
      ? `<p class="empty">Nenhuma evolução finalizada registrada até a data desta emissão.</p>`
      : doc.evolutions
          .map((evo) => {
            const finalizedBr = evo.finalizedAt
              ? new Date(evo.finalizedAt).toLocaleString("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })
              : "";
            const typeLabel = CLINICAL_RECORD_TYPE_META[evo.recordType].label;
            const addendumsHtml =
              evo.addendums.length > 0
                ? `
                <div class="addendums">
                  <div class="addendums-title">Adendos / Retificações Cronológicas</div>
                  ${evo.addendums
                    .map((ad) => {
                      const adDate = new Date(ad.createdAt).toLocaleString(
                        "pt-BR",
                        { dateStyle: "short", timeStyle: "short" },
                      );
                      return `
                        <div class="addendum">
                          <div class="addendum-meta">
                            Adendo em <span class="mono">${escapePrintHtml(adDate)}</span> · ${escapePrintHtml(ad.authorNameSnapshot)} (<span class="mono">CRP ${escapePrintHtml(ad.authorCrpSnapshot)}</span>) · <span class="mono">SHA-256: ${escapePrintHtml(ad.contentSha256.slice(0, 12))}</span>
                          </div>
                          <div>${formatPlainTextToHtml(ad.content)}</div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
                : "";

            return `
              <article class="evolution">
                <div class="evo-header">
                  <div class="evo-meta-row">
                    <span class="evo-date mono">${escapePrintHtml(formatEvolutionDateBr(evo.evolutionDate))}</span>
                    <span class="evo-type">${escapePrintHtml(typeLabel)}</span>
                  </div>
                  <div class="evo-title">${escapePrintHtml(evo.title)}</div>
                </div>
                ${
                  evo.procedures
                    ? `<div class="procedures"><strong>Procedimentos técnicos:</strong> ${escapePrintHtml(evo.procedures)}</div>`
                    : ""
                }
                <div class="evo-content">${formatPlainTextToHtml(evo.content)}</div>
                <div class="evo-stamp">
                  <span>Finalizada em <span class="mono">${escapePrintHtml(finalizedBr)}</span> · <strong>${escapePrintHtml(evo.authorNameSnapshot)}</strong> (<span class="mono">CRP ${escapePrintHtml(evo.authorCrpSnapshot ?? "não informado")}</span>)</span>
                  <span class="hash-pill mono">SHA-256: ${escapePrintHtml((evo.contentSha256 ?? "").slice(0, 16))}</span>
                </div>
                ${addendumsHtml}
              </article>
            `;
          })
          .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Prontuário Psicológico — ${escapePrintHtml(doc.patient.fullName)}</title>
  <style>
    ${PRINT_BASE_CSS}
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: var(--ink);
      background: #ffffff;
      margin: 0;
      padding: 28px 34px;
      line-height: 1.62;
      font-size: 13px;
    }
    .doc-wrap {
      max-width: 780px;
      margin: 0 auto;
    }
    header {
      border-bottom: 2px solid var(--eucalyptus);
      padding-bottom: 14px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      position: relative;
    }
    header::after {
      content: "";
      position: absolute;
      left: 0;
      bottom: -2px;
      width: 68px;
      height: 2px;
      background: var(--terracotta);
    }
    h1 {
      margin: 0;
      font-size: 20px;
      letter-spacing: -0.015em;
      color: var(--eucalyptus-deep);
      line-height: 1.2;
    }
    h2 {
      font-size: 14.5px;
      color: var(--eucalyptus-deep);
      border-bottom: 1px solid var(--border);
      padding-bottom: 5px;
      margin: 22px 0 12px;
      letter-spacing: -0.01em;
    }
    h4 { font-size: 13px; margin: 8px 0 4px; color: var(--ink); }
    p { margin: 0 0 6px; }
    ul { margin: 4px 0 8px 18px; padding: 0; }
    .spacer { height: 6px; }
    .meta {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      color: var(--muted);
      line-height: 1.45;
    }
    .patient-box {
      background: var(--linen);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 13px 16px;
      margin-bottom: 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12px;
      line-height: 1.65;
    }
    .notice {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      color: var(--eucalyptus-deep);
      background: var(--eucalyptus-soft);
      border-left: 3px solid var(--eucalyptus);
      border-radius: 0 8px 8px 0;
      padding: 9px 13px;
      margin-bottom: 18px;
    }
    .qa {
      margin-bottom: 11px;
      padding: 9px 12px;
      border: 1px solid #ebe7df;
      border-radius: 8px;
      background: #fdfcfa;
      page-break-inside: avoid;
    }
    .q {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-weight: 600;
      font-size: 11.5px;
      color: var(--eucalyptus-deep);
      margin-bottom: 3px;
    }
    .evolution {
      border: 1px solid var(--border);
      border-left: 3px solid var(--eucalyptus);
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 14px;
      background: #ffffff;
      page-break-inside: avoid;
    }
    .evo-header { margin-bottom: 9px; }
    .evo-meta-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .evo-date {
      font-weight: 700;
      font-size: 11.5px;
      color: var(--eucalyptus-deep);
    }
    .evo-type {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 9.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      background: var(--eucalyptus-soft);
      color: var(--eucalyptus-deep);
      padding: 2px 7px;
      border-radius: 999px;
    }
    .evo-title { font-size: 14.5px; font-weight: 700; margin-top: 5px; color: var(--ink); }
    .procedures {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11.5px;
      background: var(--linen);
      border: 1px solid #e7e2d9;
      padding: 6px 10px;
      border-radius: 6px;
      margin-bottom: 9px;
      color: var(--ink);
    }
    .procedures strong { color: var(--eucalyptus-deep); }
    .evo-stamp {
      margin-top: 11px;
      padding-top: 7px;
      border-top: 1px dashed var(--border);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10.5px;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .hash-pill {
      font-size: 10px;
      background: var(--eucalyptus-soft);
      color: var(--eucalyptus-deep);
      padding: 2px 7px;
      border-radius: 999px;
    }
    .addendums {
      margin-top: 11px;
      padding: 10px 12px;
      background: var(--terracotta-soft);
      border: 1px solid #e7ccb8;
      border-left: 3px solid var(--terracotta);
      border-radius: 8px;
    }
    .addendums-title {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10px;
      font-weight: 700;
      color: #8c4c2d;
      margin-bottom: 7px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .addendum {
      margin-bottom: 8px;
      background: #ffffff;
      border: 1px solid #efe0d4;
      border-radius: 6px;
      padding: 8px 10px;
    }
    .addendum:last-child { margin-bottom: 0; }
    .addendum-meta {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10.5px;
      color: #7c4427;
      margin-bottom: 4px;
    }
    .empty {
      font-style: italic;
      color: var(--muted);
      padding: 12px 0;
    }
    footer {
      margin-top: 26px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10px;
      color: var(--muted);
      text-align: center;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="doc-wrap">
    <header>
      <div class="brand-lockup">
        ${PRINT_BRAND_EMBLEM_SVG}
        <div>
          <div class="brand-text-eyebrow">Mentalisty · Resolução CFP nº 01/2009</div>
          <h1>Prontuário Psicológico</h1>
          <div class="meta">${escapePrintHtml(doc.organizationName)}</div>
        </div>
      </div>
      <div class="meta" style="text-align: right;">
        <div><strong style="color: var(--ink);">${escapePrintHtml(doc.psychologistName)}</strong></div>
        <div class="mono">CRP ${escapePrintHtml(doc.psychologistCrp)}</div>
        <div>Emitido em <span class="mono">${escapePrintHtml(exportedBr)}</span></div>
      </div>
    </header>

    <div class="patient-box">
      <div><strong>Paciente:</strong> ${escapePrintHtml(patientDisplay)}</div>
      ${doc.patient.birthDate ? `<div><strong>Data de nascimento:</strong> <span class="mono">${escapePrintHtml(formatEvolutionDateBr(doc.patient.birthDate))}</span></div>` : ""}
      <div><strong>Consentimento LGPD:</strong> ${
        doc.patient.lgpdConsentAt
          ? `Registrado em <span class="mono">${escapePrintHtml(new Date(doc.patient.lgpdConsentAt).toLocaleDateString("pt-BR"))}</span> (v${escapePrintHtml(doc.patient.lgpdConsentVersion ?? "1.0")})`
          : "Não registrado via link público"
      }</div>
    </div>

    <div class="notice">
      ${escapePrintHtml(doc.privateNotesExcludedNotice)}
    </div>

    ${anamnesisSection}

    <section class="section">
      <h2>Evoluções Clínicas Finalizadas (<span class="mono">${doc.evolutions.length}</span>)</h2>
      ${evolutionsSection}
    </section>

    <footer>
      Documento confidencial de sigilo profissional (Código de Ética Profissional do Psicólogo · CFP e LGPD) · Mentalisty · Psicologia Clínica.
    </footer>
  </div>
</body>
</html>`;
}

export function openProntuarioPrintWindow(doc: ProntuarioExportDocument): boolean {
  return printHtmlDocument(renderProntuarioPrintHtml(doc));
}
