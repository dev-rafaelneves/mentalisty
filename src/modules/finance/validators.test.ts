import { describe, expect, it } from "vitest";
import {
  renderAttendanceDeclarationPrintHtml,
  renderReceiptPrintHtml,
} from "./print-documents";
import {
  createBillingPackageSchema,
  createManualFinancialEntrySchema,
  formatMonthLabelPtBr,
  markEntryPaidSchema,
  resolveDisplayStatus,
  shiftMonthKey,
} from "./validators";

describe("Phase 4 — Finance validators & PDF print sanitizers", () => {
  it("validates package, manual entry, and payment schemas", () => {
    const patientId = "11111111-1111-4111-8111-111111111111";

    expect(
      createBillingPackageSchema.safeParse({
        patientId,
        type: "SESSION_PACKAGE",
        title: "Pacote 4 sessões",
        totalSessions: 4,
        totalPriceBrl: "600,00",
        dueDate: "2026-07-10",
      }).success,
    ).toBe(true);

    expect(
      createManualFinancialEntrySchema.safeParse({
        patientId,
        description: "Avaliação psicológica",
        dueDate: "2026-07-15",
        amountBrl: "350,00",
      }).success,
    ).toBe(true);

    expect(
      markEntryPaidSchema.safeParse({
        paidDate: "2026-07-10",
        paymentMethod: "PIX",
      }).success,
    ).toBe(true);
  });

  it("computes OVERDUE display status dynamically and shifts month keys across years", () => {
    expect(resolveDisplayStatus("PENDING", "2026-07-05", "2026-07-10")).toBe(
      "OVERDUE",
    );
    expect(resolveDisplayStatus("PENDING", "2026-07-10", "2026-07-10")).toBe(
      "PENDING",
    );
    expect(resolveDisplayStatus("PAID", "2026-07-01", "2026-07-10")).toBe(
      "PAID",
    );
    expect(resolveDisplayStatus("WAIVED", "2026-07-01", "2026-07-10")).toBe(
      "WAIVED",
    );

    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(formatMonthLabelPtBr("2026-07")).toContain("2026");
  });

  it("renders Receipt and CFP Attendance Declaration HTML safely without XSS", () => {
    const receiptHtml = renderReceiptPrintHtml({
      receiptCode: "REC-12345678",
      issuedAt: "2026-07-10T12:00:00.000Z",
      organizationName: "Consultório <script>alert(1)</script>",
      psychologistName: "Dra. Helena",
      psychologistCrp: "06/123456",
      psychologistCpfFormatted: "529.982.247-25",
      psychologistCnpj: null,
      payerName: "João <img src=x onerror=alert(1)>",
      payerCpfFormatted: "111.444.777-35",
      beneficiaryName: "Maria Silva",
      beneficiaryCpfFormatted: "529.982.247-25",
      payerDiffersFromBeneficiary: true,
      description: "Pacote 4 sessões",
      amountCents: 60000,
      paidDate: "2026-07-10",
      paymentMethodLabel: "Pix",
    });

    expect(receiptHtml).not.toContain("<script>");
    expect(receiptHtml).not.toContain("<img src=x");
    expect(receiptHtml).toContain("Receita Saúde");
    expect(receiptHtml).toContain("111.444.777-35");
    expect(receiptHtml).toContain("529.982.247-25");

    const declHtml = renderAttendanceDeclarationPrintHtml({
      issuedAt: "2026-07-10T15:00:00.000Z",
      organizationName: "Consultório Helena",
      psychologistName: "Dra. Helena",
      psychologistCrp: "06/123456",
      patientName: "Maria <script>x</script>",
      patientSocialName: null,
      sessionDateKey: "2026-07-10",
      startTime: "14:00",
      endTime: "14:50",
      modality: "ONLINE",
    });

    expect(declHtml).not.toContain("<script>");
    expect(declHtml).toContain("Resolução CFP nº 06/2019");
    expect(declHtml).toContain("10/07/2026");
    expect(declHtml).toContain("14:00");
    expect(declHtml).toContain("14:50");
  });
});
