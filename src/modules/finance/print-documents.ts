import { formatCentsToBrl } from "@/lib/validators";
import type {
  AttendanceDeclarationDocument,
  PaymentReceiptDocument,
} from "./service";
import { formatDateKeyBr } from "./validators";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderReceiptPrintHtml(doc: PaymentReceiptDocument): string {
  const issuedBr = new Date(doc.issuedAt).toLocaleDateString("pt-BR");
  const amountFormatted = formatCentsToBrl(doc.amountCents);
  const paidDateBr = formatDateKeyBr(doc.paidDate);

  const profTaxId = doc.psychologistCnpj
    ? `CNPJ: ${escapeHtml(doc.psychologistCnpj)}`
    : doc.psychologistCpfFormatted
      ? `CPF: ${escapeHtml(doc.psychologistCpfFormatted)}`
      : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Recibo ${escapeHtml(doc.receiptCode)} — ${escapeHtml(doc.beneficiaryName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: #1f2421;
      background: #ffffff;
      margin: 0;
      padding: 36px 42px;
      line-height: 1.6;
      font-size: 14px;
    }
    .sheet {
      max-width: 720px;
      margin: 0 auto;
      border: 1px solid #d9dfd9;
      border-radius: 10px;
      padding: 32px 36px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #2f5d50;
      padding-bottom: 14px;
      margin-bottom: 24px;
      gap: 16px;
    }
    h1 { margin: 0; font-size: 21px; color: #1b3a32; }
    .meta { font-family: system-ui, sans-serif; font-size: 11.5px; color: #4b5563; }
    .amount-pill {
      font-family: system-ui, sans-serif;
      font-size: 18px;
      font-weight: 700;
      color: #1b3a32;
      background: #edf5f1;
      border: 1px solid #b9d7ca;
      border-radius: 8px;
      padding: 8px 16px;
      white-space: nowrap;
    }
    .statement { margin: 18px 0 22px; font-size: 15px; }
    .details {
      background: #f8faf9;
      border: 1px solid #e2e8e4;
      border-radius: 8px;
      padding: 14px 18px;
      font-family: system-ui, sans-serif;
      font-size: 12.5px;
      line-height: 1.7;
    }
    .signature {
      margin-top: 44px;
      text-align: center;
    }
    .sig-line {
      width: 280px;
      margin: 0 auto 8px;
      border-top: 1px solid #4b5563;
    }
    .pf-notice {
      margin-top: 28px;
      padding: 10px 14px;
      border-left: 3px solid #d97706;
      background: #fffbeb;
      font-family: system-ui, sans-serif;
      font-size: 11px;
      color: #78350f;
    }
    @media print {
      body { padding: 12px; }
      .sheet { border: none; padding: 12px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <div>
        <h1>Recibo de Pagamento</h1>
        <div class="meta">${escapeHtml(doc.organizationName)} · Código ${escapeHtml(doc.receiptCode)}</div>
      </div>
      <div class="amount-pill">${escapeHtml(amountFormatted)}</div>
    </header>

    <p class="statement">
      Recebi de <strong>${escapeHtml(doc.payerName)}</strong>${
        doc.payerCpfFormatted
          ? `, inscrito(a) no CPF sob o nº <strong>${escapeHtml(doc.payerCpfFormatted)}</strong>`
          : ""
      }, a importância de <strong>${escapeHtml(amountFormatted)}</strong>, referente a
      <strong>${escapeHtml(doc.description)}</strong>${
        doc.payerDiffersFromBeneficiary
          ? ` (serviços psicológicos prestados ao beneficiário <strong>${escapeHtml(doc.beneficiaryName)}</strong>${
              doc.beneficiaryCpfFormatted
                ? `, CPF ${escapeHtml(doc.beneficiaryCpfFormatted)}`
                : ""
            })`
          : ""
      }.
    </p>

    <div class="details">
      <div><strong>Data do recebimento:</strong> ${escapeHtml(paidDateBr)}</div>
      <div><strong>Forma de pagamento:</strong> ${escapeHtml(doc.paymentMethodLabel)}</div>
      <div><strong>Profissional:</strong> ${escapeHtml(doc.psychologistName)} · CRP ${escapeHtml(doc.psychologistCrp)}${profTaxId ? ` · ${profTaxId}` : ""}</div>
      <div><strong>Emitido em:</strong> ${escapeHtml(issuedBr)}</div>
    </div>

    <div class="signature">
      <div class="sig-line"></div>
      <div><strong>${escapeHtml(doc.psychologistName)}</strong></div>
      <div class="meta">Psicólogo(a) · CRP ${escapeHtml(doc.psychologistCrp)}</div>
    </div>

    <div class="pf-notice">
      <strong>Nota informativa (Receita Saúde):</strong> Este recibo tem finalidade de controle interno e comprovação simples de pagamento. Para atendimentos prestados como Pessoa Física com dedução no IRPF, a emissão oficial do recibo deve ser registrada no aplicativo <strong>Receita Saúde</strong> (IN RFB nº 2.240/2024).
    </div>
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
  <title>Declaração de Comparecimento — ${escapeHtml(doc.patientName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: #1f2421;
      background: #ffffff;
      margin: 0;
      padding: 40px 44px;
      line-height: 1.75;
      font-size: 14.5px;
    }
    .sheet {
      max-width: 700px;
      margin: 0 auto;
      border: 1px solid #d9dfd9;
      border-radius: 10px;
      padding: 40px 42px;
    }
    header {
      text-align: center;
      border-bottom: 2px solid #2f5d50;
      padding-bottom: 16px;
      margin-bottom: 30px;
    }
    h1 {
      margin: 0 0 4px;
      font-size: 20px;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: #1b3a32;
    }
    .sub { font-family: system-ui, sans-serif; font-size: 12px; color: #4b5563; }
    .body-text {
      text-align: justify;
      margin: 24px 0 36px;
      font-size: 15px;
    }
    .date-line {
      text-align: right;
      margin-bottom: 48px;
      font-size: 14px;
    }
    .signature { text-align: center; }
    .sig-line {
      width: 280px;
      margin: 0 auto 8px;
      border-top: 1px solid #4b5563;
    }
    footer {
      margin-top: 34px;
      padding-top: 12px;
      border-top: 1px dashed #d1d5db;
      font-family: system-ui, sans-serif;
      font-size: 10.5px;
      color: #6b7280;
      text-align: center;
    }
    @media print {
      body { padding: 12px; }
      .sheet { border: none; padding: 16px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <h1>Declaração de Comparecimento</h1>
      <div class="sub">${escapeHtml(doc.organizationName)} · Resolução CFP nº 06/2019</div>
    </header>

    <p class="body-text">
      Declaro, para os devidos fins, que <strong>${escapeHtml(patientDisplay)}</strong> compareceu a
      ${escapeHtml(modalityLabel)} sob minha responsabilidade profissional no dia
      <strong>${escapeHtml(sessionDateBr)}</strong>, no período das
      <strong>${escapeHtml(doc.startTime)}</strong> às <strong>${escapeHtml(doc.endTime)}</strong>.
    </p>

    <div class="date-line">Emitida em ${escapeHtml(issuedBr)}.</div>

    <div class="signature">
      <div class="sig-line"></div>
      <div><strong>${escapeHtml(doc.psychologistName)}</strong></div>
      <div class="sub">Psicólogo(a) · CRP ${escapeHtml(doc.psychologistCrp)}</div>
    </div>

    <footer>
      Documento emitido em conformidade com a Resolução CFP nº 06/2019 (sem registro de sintomas, diagnóstico ou CID).
    </footer>
  </div>
</body>
</html>`;
}

function openPrintPopup(html: string): boolean {
  if (typeof window === "undefined") return false;
  const popup = window.open("", "_blank", "noopener,noreferrer");
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  setTimeout(() => {
    try {
      popup.print();
    } catch {
      // User can print manually via Ctrl+P
    }
  }, 250);
  return true;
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
