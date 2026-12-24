import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import { exportWorkspaceBackup } from "@/modules/organizations/backup";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import { createPatient } from "@/modules/patients/service";
import {
  archiveClinicExpense,
  createClinicExpense,
  createClinicExpenseSchema,
  exportAnnualFinanceCsv,
  getAnnualFinanceReport,
  listClinicExpensesForMonth,
  repeatFixedExpensesFromPreviousMonth,
  updateClinicExpense,
} from "./expenses";
import { renderAnnualReportPrintHtml } from "./print-documents";
import {
  createManualFinancialEntry,
  markFinancialEntryPaid,
  toggleReceitaSaudeLaunched,
} from "./service";

describe("v1.2 Fase 2 — Livro-Caixa & Relatório Anual (IRPF)", () => {
  it("validates clinic expense schema and rejects malformed dates or short descriptions", () => {
    expect(
      createClinicExpenseSchema.safeParse({
        paidDate: "2026-01-15",
        category: "RENT_SUBLEASE",
        description: "A",
        amountBrl: "800,00",
        deductible: true,
        isRecurringFixed: true,
      }).success,
    ).toBe(false);

    expect(
      createClinicExpenseSchema.safeParse({
        paidDate: "15/01/2026",
        category: "CRP_COUNCIL",
        description: "Anuidade CRP",
        amountBrl: "540,00",
        deductible: true,
        isRecurringFixed: false,
      }).success,
    ).toBe(false);

    expect(
      createClinicExpenseSchema.safeParse({
        paidDate: "2026-01-31",
        category: "RENT_SUBLEASE",
        description: "Aluguel da sala clínica",
        amountBrl: "1.200,00",
        deductible: true,
        isRecurringFixed: true,
      }).success,
    ).toBe(true);
  });

  it("supports expense CRUD, soft-archive, 1-click fixed repetition with day clamp & dedupe, annual IRPF report, CSV, M+Ψ PDF, backup and audit", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v12-fin";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Helena Castro",
        userEmail: "helena@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    // Create a patient and 2 paid entries (Jan & Feb 2026)
    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Lucas Ferreira",
        socialName: "",
        birthDate: "1990-05-10",
        cpf: "",
        email: "lucas@paciente.test",
        phoneWhatsapp: "(11) 98888-2222",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "250,00",
        defaultModality: "IN_PERSON",
        telehealthUrl: "",
      },
      store,
    );

    const janEntry = await createManualFinancialEntry(
      ctx,
      {
        patientId,
        description: "Sessões de Janeiro",
        dueDate: "2026-01-20",
        amountBrl: "2.000,00",
      },
      store,
    );
    await markFinancialEntryPaid(
      ctx,
      janEntry.entryId,
      { paidDate: "2026-01-20", paymentMethod: "PIX" },
      store,
    );
    await toggleReceitaSaudeLaunched(ctx, janEntry.entryId, true, store);

    const febEntry = await createManualFinancialEntry(
      ctx,
      {
        patientId,
        description: "Sessões de Fevereiro",
        dueDate: "2026-02-15",
        amountBrl: "1.000,00",
      },
      store,
    );
    await markFinancialEntryPaid(
      ctx,
      febEntry.entryId,
      { paidDate: "2026-02-15", paymentMethod: "TRANSFER" },
      store,
    );

    // 1. Register Jan expenses: 2 recurring fixed (one on Jan 31 to test Feb 28 clamp), 1 non-deductible, 1 to archive
    const rent = await createClinicExpense(
      ctx,
      {
        paidDate: "2026-01-31",
        category: "RENT_SUBLEASE",
        description: "Aluguel da sala clínica",
        amountBrl: "900,00",
        deductible: true,
        isRecurringFixed: true,
        supplierName: "Imobiliária Central",
        receiptRef: "REC-01",
        notes: "",
      },
      store,
    );

    await createClinicExpense(
      ctx,
      {
        paidDate: "2026-01-10",
        category: "UTILITIES_INTERNET",
        description: "Internet fibra consultório",
        amountBrl: "150,00",
        deductible: true,
        isRecurringFixed: true,
        supplierName: "Vivo",
        receiptRef: "",
        notes: "",
      },
      store,
    );

    await createClinicExpense(
      ctx,
      {
        paidDate: "2026-01-12",
        category: "MARKETING",
        description: "Anúncios Google Ads",
        amountBrl: "200,00",
        deductible: false,
        isRecurringFixed: false,
        supplierName: "Google",
        receiptRef: "",
        notes: "",
      },
      store,
    );

    const toArchive = await createClinicExpense(
      ctx,
      {
        paidDate: "2026-01-14",
        category: "OTHER",
        description: "Lançamento duplicado por engano",
        amountBrl: "500,00",
        deductible: false,
        isRecurringFixed: false,
        supplierName: "",
        receiptRef: "",
        notes: "",
      },
      store,
    );

    // Update rent amount from 900 to 950 and soft-archive the mistaken entry
    await updateClinicExpense(
      ctx,
      rent.id,
      {
        paidDate: "2026-01-31",
        category: "RENT_SUBLEASE",
        description: "Aluguel da sala clínica",
        amountBrl: "950,00",
        deductible: true,
        isRecurringFixed: true,
        supplierName: "Imobiliária Central",
        receiptRef: "REC-01",
        notes: "Reajuste anual",
      },
      store,
    );
    await archiveClinicExpense(ctx, toArchive.id, true, store);

    const janList = await listClinicExpensesForMonth(
      organizationId,
      "2026-01",
      { includeArchived: false },
      store,
    );
    expect(janList.expenses).toHaveLength(3);
    expect(janList.summary.archivedCount).toBe(1);
    expect(janList.summary.deductibleExpensesCents).toBe(110_000); // 950 + 150
    expect(janList.summary.nonDeductibleExpensesCents).toBe(20_000); // 200
    expect(janList.summary.totalExpensesCents).toBe(130_000);

    // 2. Repeat fixed expenses from 2026-01 into 2026-02
    const repeat1 = await repeatFixedExpensesFromPreviousMonth(
      ctx,
      "2026-02",
      store,
    );
    expect(repeat1.createdCount).toBe(2);
    expect(repeat1.skippedCount).toBe(0);
    const febRent = repeat1.createdExpenses.find(
      (e) => e.category === "RENT_SUBLEASE",
    );
    expect(febRent?.paidDate).toBe("2026-02-28"); // Clamped from Jan 31!

    // Clicking again must skip both and create zero duplicates
    const repeat2 = await repeatFixedExpensesFromPreviousMonth(
      ctx,
      "2026-02",
      store,
    );
    expect(repeat2.createdCount).toBe(0);
    expect(repeat2.skippedCount).toBe(2);

    // 3. Annual IRPF consolidation across 12 months
    const annual = await getAnnualFinanceReport(ctx, 2026, store);
    expect(annual.months).toHaveLength(12);
    // Jan: 2000 gross, 1100 deductible -> 900 taxable base, 1300 total -> 700 net
    expect(annual.months[0].grossReceivedCents).toBe(200_000);
    expect(annual.months[0].deductibleExpensesCents).toBe(110_000);
    expect(annual.months[0].taxableBaseCents).toBe(90_000);
    expect(annual.months[0].netResultCents).toBe(70_000);
    expect(annual.months[0].receitaSaudeLaunchedCount).toBe(1);

    // Feb: 1000 gross, 1100 deductible -> 0 taxable base (floored at 0!), -100 net
    expect(annual.months[1].grossReceivedCents).toBe(100_000);
    expect(annual.months[1].deductibleExpensesCents).toBe(110_000);
    expect(annual.months[1].taxableBaseCents).toBe(0);
    expect(annual.months[1].netResultCents).toBe(-10_000);

    // Annual totals: 3000 gross, 2200 deductible, 200 non-deductible, 900 taxable base, 600 net
    expect(annual.totals.grossReceivedCents).toBe(300_000);
    expect(annual.totals.deductibleExpensesCents).toBe(220_000);
    expect(annual.totals.nonDeductibleExpensesCents).toBe(20_000);
    expect(annual.totals.taxableBaseCents).toBe(90_000);
    expect(annual.totals.netResultCents).toBe(60_000);
    expect(annual.byCategory.map((c) => c.category)).toEqual([
      "RENT_SUBLEASE",
      "UTILITIES_INTERNET",
      "MARKETING",
    ]);

    // 4. Annual CSV and Editorial M + Ψ PDF HTML
    const csv = await exportAnnualFinanceCsv(ctx, 2026, store);
    expect(csv.csvContent).toContain("Relatório Anual Livro-Caixa & IRPF 2026");
    expect(csv.csvContent).toContain("TOTAL 2026");
    expect(csv.csvContent).toContain("Aluguel / Sublocação de Sala");

    const pdfHtml = renderAnnualReportPrintHtml(annual);
    expect(pdfHtml).toContain("Relatório Anual Consolidado");
    expect(pdfHtml).toContain("Dra. Helena Castro");
    expect(pdfHtml).toContain("Aluguel / Sublocação de Sala");
    expect(pdfHtml).toContain("TOTAL 2026");

    // 5. Backup JSON includes all clinicExpenses (including soft-archived for fiscal audit)
    const backup = await exportWorkspaceBackup(ctx, undefined, store);
    expect(backup.payload.counts.clinicExpenses).toBe(6); // 4 in Jan + 2 repeated in Feb

    // 6. Audit logs captured full lifecycle
    const logs = await listRecentAuditLogs(organizationId, 50, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("EXPENSE_CREATED");
    expect(actions).toContain("EXPENSE_UPDATED");
    expect(actions).toContain("EXPENSE_ARCHIVED");
    expect(actions).toContain("EXPENSE_FIXED_REPEATED");
    expect(actions).toContain("ANNUAL_REPORT_EXPORTED");
  });
});
