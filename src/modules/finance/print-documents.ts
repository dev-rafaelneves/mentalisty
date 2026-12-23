import {
  escapePrintHtml,
  PRINT_BASE_CSS,
  PRINT_BRAND_EMBLEM_SVG,
} from "@/lib/print-brand";
import { printHtmlDocument } from "@/lib/print-html";
import { formatCentsToBrl } from "@/lib/validators";
import type {
  AttendanceDeclarationDocument,
  PaymentReceiptDocument,
} from "./service";
import { formatDateKeyBr } from "./validators";

export function renderReceiptPrintHtml(doc: PaymentReceiptDocument): string {
  const issuedBr = new Date(doc.issuedAt).toLocaleDateString("pt-BR");
  const amountFormatted = formatCentsToBrl(doc.amountCents);
  const paidDateBr = formatDateKeyBr(doc.paidDate);

  const profTaxId = doc.psychologistCnpj
    ? `CNPJ: <span class="mono">${escapePrintHtml(doc.psychologistCnpj)}</span>`
    : doc.psychologistCpfFormatted
      ? `CPF: <span class="mono">${escapePrintHtml(doc.psychologistCpfFormatted)}</span>`
      : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Recibo ${escapePrintHtml(doc.receiptCode)} — ${escapePrintHtml(doc.beneficiaryName)}</title>
  <style>
    ${PRINT_BASE_CSS}
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: var(--ink);
      background: #ffffff;
      margin: 0;
      padding: 32px 38px;
      line-height: 1.65;
      font-size: 14px;
    }
    .sheet {
      max-width: 720px;
      margin: 0 auto;
      border: 1px solid var(--border);
      border-top: 4px solid var(--eucalyptus);
      border-radius: 14px;
      padding: 32px 36px;
      background: #ffffff;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid var(--border);
      padding-bottom: 16px;
      margin-bottom: 24px;
      gap: 16px;
      position: relative;
    }
    header::after {
      content: "";
      position: absolute;
      left: 0;
      bottom: -1.5px;
      width: 64px;
      height: 2px;
      background: var(--terracotta);
    }
    h1 {
      margin: 0;
      font-size: 21px;
      letter-spacing: -0.015em;
      color: var(--eucalyptus-deep);
      line-height: 1.2;
    }
    .meta {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 2px;
    }
    .amount-pill {
      font-size: 18px;
      font-weight: 700;
      color: var(--eucalyptus-deep);
      background: var(--eucalyptus-soft);
      border: 1px solid #bfd7cc;
      border-radius: 10px;
      padding: 9px 16px;
      white-space: nowrap;
      text-align: right;
    }
    .amount-label {
      display: block;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--terracotta);
      margin-bottom: 1px;
    }
    .statement {
      margin: 18px 0 22px;
      font-size: 15px;
      line-height: 1.75;
    }
    .details {
      background: var(--linen);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 15px 18px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12.5px;
      line-height: 1.75;
    }
    .details strong { color: var(--eucalyptus-deep); }
    .signature {
      margin-top: 44px;
      text-align: center;
    }
    .sig-line {
      width: 280px;
      margin: 0 auto 8px;
      border-top: 1px solid #6b726e;
    }
    .pf-notice {
      margin-top: 26px;
      padding: 11px 14px;
      border: 1px solid #e7ccb8;
      border-left: 3px solid var(--terracotta);
      border-radius: 0 8px 8px 0;
      background: var(--terracotta-soft);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      color: #7c4427;
      line-height: 1.55;
    }
    footer {
      margin-top: 18px;
      text-align: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10px;
      color: var(--muted);
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 1px solid var(--border); padding: 24px 28px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <div class="brand-lockup">
        ${PRINT_BRAND_EMBLEM_SVG}
        <div>
          <div class="brand-text-eyebrow">Comprovante · <span class="mono">${escapePrintHtml(doc.receiptCode)}</span></div>
          <h1>Recibo de Pagamento</h1>
          <div class="meta">${escapePrintHtml(doc.organizationName)}</div>
        </div>
      </div>
      <div class="amount-pill">
        <span class="amount-label">Valor recebido</span>
        <span class="mono">${escapePrintHtml(amountFormatted)}</span>
      </div>
    </header>

    <p class="statement">
      Recebi de <strong>${escapePrintHtml(doc.payerName)}</strong>${
        doc.payerCpfFormatted
          ? `, inscrito(a) no CPF sob o nº <strong class="mono">${escapePrintHtml(doc.payerCpfFormatted)}</strong>`
          : ""
      }, a importância de <strong class="mono">${escapePrintHtml(amountFormatted)}</strong>, referente a
      <strong>${escapePrintHtml(doc.description)}</strong>${
        doc.payerDiffersFromBeneficiary
          ? ` (serviços psicológicos prestados ao beneficiário <strong>${escapePrintHtml(doc.beneficiaryName)}</strong>${
              doc.beneficiaryCpfFormatted
                ? `, CPF <span class="mono">${escapePrintHtml(doc.beneficiaryCpfFormatted)}</span>`
                : ""
            })`
          : ""
      }.
    </p>

    <div class="details">
      <div><strong>Data do recebimento:</strong> <span class="mono">${escapePrintHtml(paidDateBr)}</span></div>
      <div><strong>Forma de pagamento:</strong> ${escapePrintHtml(doc.paymentMethodLabel)}</div>
      <div><strong>Profissional:</strong> ${escapePrintHtml(doc.psychologistName)} · <span class="mono">CRP ${escapePrintHtml(doc.psychologistCrp)}</span>${profTaxId ? ` · ${profTaxId}` : ""}</div>
      <div><strong>Emitido em:</strong> <span class="mono">${escapePrintHtml(issuedBr)}</span></div>
    </div>

    <div class="signature">
      <div class="sig-line"></div>
      <div><strong>${escapePrintHtml(doc.psychologistName)}</strong></div>
      <div class="meta">Psicólogo(a) · <span class="mono">CRP ${escapePrintHtml(doc.psychologistCrp)}</span></div>
    </div>

    <div class="pf-notice">
      <strong>Nota informativa (Receita Saúde):</strong> Este recibo tem finalidade de controle interno e comprovação simples de pagamento. Para atendimentos prestados como Pessoa Física com dedução no IRPF, a emissão oficial do recibo deve ser registrada no aplicativo <strong>Receita Saúde</strong> (IN RFB nº 2.240/2024).
    </div>

    <footer>Mentalisty v1.0 · Psicologia Clínica</footer>
  </div>
</body>
</html>`;
}

export function renderAttendanceDeclarationPrintHtml(
  doc: AttendanceDeclarationDocument,
): string {
  const issuedBr = new Date(doc.issuedAt).toLocaleDateString("pt-BR");
  const sessionDateBr = formatDateKeyBr(doc.sessionDateKey);
  const patientDisplay = doc.patientSocialName
    ? `${doc.patientSocialName} (${doc.patientName})`
    : doc.patientName;
  const modalityLabel =
    doc.modality === "ONLINE"
      ? "atendimento psicológico online (telepsicologia)"
      : "atendimento psicológico presencial";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Declaração de Comparecimento — ${escapePrintHtml(doc.patientName)}</title>
  <style>
    ${PRINT_BASE_CSS}
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: var(--ink);
      background: #ffffff;
      margin: 0;
      padding: 36px 40px;
      line-height: 1.8;
      font-size: 14.5px;
    }
    .sheet {
      max-width: 700px;
      margin: 0 auto;
      border: 1px solid var(--border);
      border-top: 4px solid var(--eucalyptus);
      border-radius: 14px;
      padding: 38px 42px;
      background: #ffffff;
    }
    header {
      text-align: center;
      border-bottom: 1.5px solid var(--border);
      padding-bottom: 18px;
      margin-bottom: 30px;
      position: relative;
    }
    header::after {
      content: "";
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      bottom: -1.5px;
      width: 72px;
      height: 2px;
      background: var(--terracotta);
    }
    .emblem-center {
      display: flex;
      justify-content: center;
      margin-bottom: 10px;
    }
    h1 {
      margin: 4px 0 6px;
      font-size: 20px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--eucalyptus-deep);
    }
    .sub {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 12px;
      color: var(--muted);
    }
    .body-text {
      text-align: justify;
      margin: 24px 0 34px;
      font-size: 15px;
      padding: 20px 22px;
      background: var(--linen);
      border: 1px solid #eae5dc;
      border-radius: 10px;
    }
    .date-line {
      text-align: right;
      margin-bottom: 46px;
      font-size: 13.5px;
      color: var(--muted);
    }
    .signature { text-align: center; }
    .sig-line {
      width: 280px;
      margin: 0 auto 8px;
      border-top: 1px solid #6b726e;
    }
    footer {
      margin-top: 34px;
      padding-top: 12px;
      border-top: 1px dashed var(--border);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-size: 10.5px;
      color: var(--muted);
      text-align: center;
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 1px solid var(--border); padding: 28px 32px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <div class="emblem-center">${PRINT_BRAND_EMBLEM_SVG}</div>
      <div class="brand-text-eyebrow">Resolução CFP nº 06/2019</div>
      <h1>Declaração de Comparecimento</h1>
      <div class="sub">${escapePrintHtml(doc.organizationName)}</div>
    </header>

    <p class="body-text">
      Declaro, para os devidos fins, que <strong>${escapePrintHtml(patientDisplay)}</strong> compareceu a
      ${escapePrintHtml(modalityLabel)} sob minha responsabilidade profissional no dia
      <strong class="mono">${escapePrintHtml(sessionDateBr)}</strong>, no período das
      <strong class="mono">${escapePrintHtml(doc.startTime)}</strong> às <strong class="mono">${escapePrintHtml(doc.endTime)}</strong>.
    </p>

    <div class="date-line">Emitida em <span class="mono">${escapePrintHtml(issuedBr)}</span>.</div>

    <div class="signature">
      <div class="sig-line"></div>
      <div><strong>${escapePrintHtml(doc.psychologistName)}</strong></div>
      <div class="sub">Psicólogo(a) · <span class="mono">CRP ${escapePrintHtml(doc.psychologistCrp)}</span></div>
    </div>

    <footer>
      Documento emitido em conformidade com a Resolução CFP nº 06/2019 (sem registro de sintomas, diagnóstico ou CID) · Mentalisty v1.0.
    </footer>
  </div>
</body>
</html>`;
}

function openPrintPopup(html: string): boolean {
  return printHtmlDocument(html);
}

export function openReceiptPrintWindow(doc: PaymentReceiptDocument): boolean {
  return openPrintPopup(renderReceiptPrintHtml(doc));
}

export function openAttendanceDeclarationPrintWindow(
  doc: AttendanceDeclarationDocument,
): boolean {
  return openPrintPopup(renderAttendanceDeclarationPrintHtml(doc));
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
