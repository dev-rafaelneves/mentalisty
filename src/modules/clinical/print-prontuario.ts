import type { ProntuarioExportDocument } from "./service";
import { CLINICAL_RECORD_TYPE_META, formatEvolutionDateBr } from "./validators";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPlainTextToHtml(raw: string): string {
  const lines = raw.split(/\r?\n/);
  const htmlParts: string[] = [];
  let inList = false;

  const formatInline = (line: string) => {
    const escaped = escapeHtml(line);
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
            <div class="q">${escapeHtml(item.question)}</div>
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
                  <div class="addendums-title">Adendos / Retificações</div>
                  ${evo.addendums
                    .map((ad) => {
                      const adDate = new Date(ad.createdAt).toLocaleString(
                        "pt-BR",
                        { dateStyle: "short", timeStyle: "short" },
                      );
                      return `
                        <div class="addendum">
                          <div class="addendum-meta">
                            Adendo em ${escapeHtml(adDate)} · ${escapeHtml(ad.authorNameSnapshot)} (CRP ${escapeHtml(ad.authorCrpSnapshot)}) · SHA-256: ${escapeHtml(ad.contentSha256.slice(0, 12))}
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
                  <div>
                    <span class="evo-date">${escapeHtml(formatEvolutionDateBr(evo.evolutionDate))}</span>
                    <span class="evo-type">${escapeHtml(typeLabel)}</span>
                  </div>
                  <div class="evo-title">${escapeHtml(evo.title)}</div>
                </div>
                ${
                  evo.procedures
                    ? `<div class="procedures"><strong>Procedimentos técnicos:</strong> ${escapeHtml(evo.procedures)}</div>`
                    : ""
                }
                <div class="evo-content">${formatPlainTextToHtml(evo.content)}</div>
                <div class="evo-stamp">
                  Finalizada em ${escapeHtml(finalizedBr)} · ${escapeHtml(evo.authorNameSnapshot)} (CRP ${escapeHtml(evo.authorCrpSnapshot ?? "não informado")}) · Integridade SHA-256: ${escapeHtml((evo.contentSha256 ?? "").slice(0, 16))}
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
  <title>Prontuário Psicológico — ${escapeHtml(doc.patient.fullName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: #1f2421;
      background: #ffffff;
      margin: 0;
      padding: 28px 36px;
      line-height: 1.55;
      font-size: 13px;
    }
    header {
      border-bottom: 2px solid #2f5d50;
      padding-bottom: 14px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    h1 { margin: 0 0 4px; font-size: 20px; color: #1b3a32; }
    h2 { font-size: 15px; color: #1b3a32; border-bottom: 1px solid #d9dfd9; padding-bottom: 4px; margin: 20px 0 12px; }
    h4 { font-size: 13px; margin: 8px 0 4px; color: #1f2421; }
    p { margin: 0 0 6px; }
    ul { margin: 4px 0 8px 18px; padding: 0; }
    .spacer { height: 6px; }
    .meta { font-family: system-ui, sans-serif; font-size: 11px; color: #4b5563; }
    .patient-box {
      background: #f6f8f6;
      border: 1px solid #d9dfd9;
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 18px;
      font-family: system-ui, sans-serif;
      font-size: 12px;
    }
    .notice {
      font-family: system-ui, sans-serif;
      font-size: 11px;
      color: #374151;
      background: #f9fafb;
      border-left: 3px solid #2f5d50;
      padding: 8px 12px;
      margin-bottom: 18px;
    }
    .qa { margin-bottom: 10px; }
    .q { font-family: system-ui, sans-serif; font-weight: 600; font-size: 12px; margin-bottom: 2px; }
    .evolution {
      border: 1px solid #d9dfd9;
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 14px;
      page-break-inside: avoid;
    }
    .evo-header { margin-bottom: 8px; }
    .evo-date { font-family: monospace; font-weight: 700; font-size: 12px; margin-right: 8px; }
    .evo-type {
      font-family: system-ui, sans-serif;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: #e9f2ee;
      color: #1b3a32;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .evo-title { font-size: 14px; font-weight: 700; margin-top: 4px; }
    .procedures {
      font-family: system-ui, sans-serif;
      font-size: 11.5px;
      background: #f9fafb;
      padding: 6px 8px;
      border-radius: 4px;
      margin-bottom: 8px;
    }
    .evo-stamp {
      margin-top: 10px;
      padding-top: 6px;
      border-top: 1px dashed #d1d5db;
      font-family: system-ui, sans-serif;
      font-size: 10.5px;
      color: #4b5563;
    }
    .addendums {
      margin-top: 10px;
      padding: 8px 10px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 4px;
    }
    .addendums-title {
      font-family: system-ui, sans-serif;
      font-size: 11px;
      font-weight: 700;
      color: #92400e;
      margin-bottom: 6px;
      text-transform: uppercase;
    }
    .addendum { margin-bottom: 8px; }
    .addendum:last-child { margin-bottom: 0; }
    .addendum-meta {
      font-family: system-ui, sans-serif;
      font-size: 10.5px;
      color: #78350f;
      margin-bottom: 3px;
    }
    footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid #d1d5db;
      font-family: system-ui, sans-serif;
      font-size: 10.5px;
      color: #6b7280;
      text-align: center;
    }
    @media print {
      body { padding: 12px 16px; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Prontuário Psicológico</h1>
      <div class="meta">${escapeHtml(doc.organizationName)} · Resolução CFP nº 01/2009</div>
    </div>
    <div class="meta" style="text-align: right;">
      <div><strong>${escapeHtml(doc.psychologistName)}</strong></div>
      <div>CRP: ${escapeHtml(doc.psychologistCrp)}</div>
      <div>Emitido em: ${escapeHtml(exportedBr)}</div>
    </div>
  </header>

  <div class="patient-box">
    <div><strong>Paciente:</strong> ${escapeHtml(patientDisplay)}</div>
    ${doc.patient.birthDate ? `<div><strong>Data de nascimento:</strong> ${escapeHtml(formatEvolutionDateBr(doc.patient.birthDate))}</div>` : ""}
    <div><strong>Consentimento LGPD:</strong> ${
      doc.patient.lgpdConsentAt
        ? `Registrado em ${escapeHtml(new Date(doc.patient.lgpdConsentAt).toLocaleDateString("pt-BR"))} (v${escapeHtml(doc.patient.lgpdConsentVersion ?? "1.0")})`
        : "Não registrado via link público"
    }</div>
  </div>

  <div class="notice">
    ${escapeHtml(doc.privateNotesExcludedNotice)}
  </div>

  ${anamnesisSection}

  <section class="section">
    <h2>Evoluções Clínicas Finalizadas (${doc.evolutions.length})</h2>
    ${evolutionsSection}
  </section>

  <footer>
    Documento confidencial de sigilo profissional (Código de Ética Profissional do Psicólogo e LGPD).
  </footer>
</body>
</html>`;
}

export function openProntuarioPrintWindow(doc: ProntuarioExportDocument): boolean {
  if (typeof window === "undefined") return false;
  const popup = window.open("", "_blank", "noopener,noreferrer");
  if (!popup) return false;
  popup.document.open();
  popup.document.write(renderProntuarioPrintHtml(doc));
  popup.document.close();
  popup.focus();
  setTimeout(() => {
    try {
      popup.print();
    } catch {
      // User can trigger Ctrl+P manually in the opened tab
    }
  }, 250);
  return true;
}
