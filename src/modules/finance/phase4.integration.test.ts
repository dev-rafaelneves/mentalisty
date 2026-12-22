import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import { createPatient } from "@/modules/patients/service";
import {
  cancelSession,
  changeSessionStatus,
  createSessionOrSeries,
} from "@/modules/scheduling/service";
import {
  buildAttendanceDeclarationDocument,
  buildPaymentReceiptDocument,
  createBillingPackage,
  createManualFinancialEntry,
  exportReceitaSaudeReport,
  FinanceNotFoundError,
  getFinancialEntryForSession,
  getMonthlyFinanceOverview,
  getPendingBalancesByPatient,
  InvalidFinanceOperationError,
  markFinancialEntryPaid,
  toggleReceitaSaudeLaunched,
} from "./service";

describe("Phase 4 — Financeiro, Sincronização Agenda->Financeiro, Pacotes, Receita Saúde & PDFs", () => {
  it("handles per-session auto-billing, package credit consumption without duplicates, Receita Saúde export, PDFs, and tenant isolation", async () => {
    const store = new MemoryDocumentStore();

    // Provision Tenant A & Tenant B
    const orgA = await ensurePersonalOrganizationForUser(
      {
        userId: "psych-fin-a",
        userName: "Dra. Clara Nogueira",
        userEmail: "clara@mentalisty.test",
      },
      store,
    );
    await saveOnboardingAndSettings(
      { userId: "psych-fin-a", organizationId: orgA.organizationId },
      {
        organizationName: "Consultório Clara Nogueira",
        crpNumber: "06/444444",
        cpf: "529.982.247-25",
        cnpj: "",
        phoneWhatsapp: "11999990011",
        specialtyApproach: "Psicanálise",
        pixKey: "clara@pix.com.br",
        pixRecipientName: "Clara Nogueira",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "180,00",
        defaultTelehealthUrl: "https://meet.google.com/fin-test-001",
        cancellationPolicyNote: "",
        whatsappReminderTemplate: "Olá {paciente}, sessão {data} às {hora}.",
        whatsappBillingTemplate: "Olá {paciente}, {referencia}: {valor} Pix {pix}.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    const orgB = await ensurePersonalOrganizationForUser(
      {
        userId: "psych-fin-b",
        userName: "Dr. Marcos Silva",
        userEmail: "marcos@mentalisty.test",
      },
      store,
    );

    const ctxA = { userId: "psych-fin-a", organizationId: orgA.organizationId };
    const ctxB = { userId: "psych-fin-b", organizationId: orgB.organizationId };

    // Patient 1: Per-session with separate Financial Payer CPF (Receita Saúde)
    const { id: patient1Id } = await createPatient(
      ctxA,
      {
        fullName: "Lucas Ferreira",
        socialName: "",
        birthDate: "2010-05-12",
        cpf: "529.982.247-25",
        email: "lucas@example.com",
        phoneWhatsapp: "11988881111",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: false,
        payerName: "Fernanda Ferreira",
        payerCpf: "111.444.777-35",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "180,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    // Patient 2: Package client
    const { id: patient2Id } = await createPatient(
      ctxA,
      {
        fullName: "Beatriz Almeida",
        socialName: "",
        birthDate: "1990-02-20",
        cpf: "529.982.247-25",
        email: "bia@example.com",
        phoneWhatsapp: "11988882222",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PACKAGE_MONTHLY",
        defaultSessionPriceBrl: "160,00",
        defaultModality: "IN_PERSON",
        telehealthUrl: "",
      },
      store,
    );

    // 1. Per-Session Auto-Billing from Agenda
    const { sessionIds: p1Sessions } = await createSessionOrSeries(
      ctxA,
      {
        patientId: patient1Id,
        date: "2026-07-08",
        startTime: "10:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "180,00",
        recurrence: "NONE",
      },
      store,
    );
    const p1SessionId = p1Sessions[0];

    // Before COMPLETED -> projected revenue includes it, no entry yet
    const beforeOverview = await getMonthlyFinanceOverview(
      orgA.organizationId,
      "2026-07",
      { todayDateKey: "2026-07-05" },
      store,
    );
    expect(beforeOverview.summary.projectedCents).toBe(18000);
    expect(beforeOverview.entries).toHaveLength(0);

    // Mark COMPLETED -> auto-creates 1 PENDING entry
    await changeSessionStatus(ctxA, p1SessionId, "COMPLETED", store);
    // Repeat COMPLETED -> idempotent, zero duplicate
    await changeSessionStatus(ctxA, p1SessionId, "COMPLETED", store);

    const sessionBilling = await getFinancialEntryForSession(
      orgA.organizationId,
      p1SessionId,
      store,
    );
    expect(sessionBilling.entry).not.toBeNull();
    expect(sessionBilling.entry?.amountCents).toBe(18000);
    expect(sessionBilling.entry?.status).toBe("PENDING");

    // Change to NO_SHOW_WAIVED -> entry automatically WAIVED
    await changeSessionStatus(ctxA, p1SessionId, "NO_SHOW_WAIVED", store);
    const waivedCheck = await getFinancialEntryForSession(
      orgA.organizationId,
      p1SessionId,
      store,
    );
    expect(waivedCheck.entry?.status).toBe("WAIVED");

    // Change to NO_SHOW_CHARGED -> reactivates the SAME entry (no duplicate!)
    await changeSessionStatus(ctxA, p1SessionId, "NO_SHOW_CHARGED", store);
    const reactivated = await getFinancialEntryForSession(
      orgA.organizationId,
      p1SessionId,
      store,
    );
    expect(reactivated.entry?.id).toBe(sessionBilling.entry?.id);
    expect(reactivated.entry?.status).toBe("PENDING");
    expect(reactivated.entry?.description).toContain("Falta cobrada");

    // Back to COMPLETED so we can emit Attendance Declaration too
    await changeSessionStatus(ctxA, p1SessionId, "COMPLETED", store);

    // Check Patient Pending Balance (overdue when today is 2026-07-20)
    const balancesBeforePay = await getPendingBalancesByPatient(
      orgA.organizationId,
      { todayDateKey: "2026-07-20" },
      store,
    );
    expect(balancesBeforePay[patient1Id]?.overdueCents).toBe(18000);
    expect(balancesBeforePay[patient1Id]?.overdueCount).toBe(1);

    // Cannot mark Receita Saúde or print Receipt before paying
    await expect(
      toggleReceitaSaudeLaunched(ctxA, sessionBilling.entry!.id, true, store),
    ).rejects.toBeInstanceOf(InvalidFinanceOperationError);
    await expect(
      buildPaymentReceiptDocument(ctxA, sessionBilling.entry!.id, store),
    ).rejects.toBeInstanceOf(InvalidFinanceOperationError);

    // Mark entry PAID via PIX
    await markFinancialEntryPaid(
      ctxA,
      sessionBilling.entry!.id,
      { paidDate: "2026-07-09", paymentMethod: "PIX" },
      store,
    );

    // Mark Receita Saúde launched
    await toggleReceitaSaudeLaunched(ctxA, sessionBilling.entry!.id, true, store);

    // Generate Receipt PDF document (verifying separate Payer & Beneficiary CPFs!)
    const receipt = await buildPaymentReceiptDocument(
      ctxA,
      sessionBilling.entry!.id,
      store,
    );
    expect(receipt.payerName).toBe("Fernanda Ferreira");
    expect(receipt.payerCpfFormatted).toBe("111.444.777-35");
    expect(receipt.beneficiaryName).toBe("Lucas Ferreira");
    expect(receipt.beneficiaryCpfFormatted).toBe("529.982.247-25");
    expect(receipt.payerDiffersFromBeneficiary).toBe(true);
    expect(receipt.psychologistCrp).toBe("06/444444");

    // Generate CFP Attendance Declaration PDF document
    const declaration = await buildAttendanceDeclarationDocument(
      ctxA,
      p1SessionId,
      store,
    );
    expect(declaration.patientName).toBe("Lucas Ferreira");
    expect(declaration.psychologistCrp).toBe("06/444444");
    expect(declaration.startTime).toBe("10:00");
    expect(declaration.endTime).toBe("10:50");

    // 2. Package Consumption (2-session package -> zero duplicate session charges!)
    const { packageId, entryId: pkgEntryId } = await createBillingPackage(
      ctxA,
      {
        patientId: patient2Id,
        type: "SESSION_PACKAGE",
        title: "Pacote 2 sessões Julho",
        totalSessions: 2,
        totalPriceBrl: "320,00",
        dueDate: "2026-07-05",
      },
      store,
    );
    expect(packageId).toBeTruthy();
    expect(pkgEntryId).toBeTruthy();

    const { sessionIds: p2Sessions } = await createSessionOrSeries(
      ctxA,
      {
        patientId: patient2Id,
        date: "2026-07-06",
        startTime: "14:00",
        durationMin: 50,
        modality: "IN_PERSON",
        telehealthUrl: "",
        priceBrl: "160,00",
        recurrence: "WEEKLY",
        occurrencesCount: 3,
      },
      store,
    );

    // Session 1 & Session 2 consume package credits -> NO individual entries created
    await changeSessionStatus(ctxA, p2Sessions[0], "COMPLETED", store);
    await changeSessionStatus(ctxA, p2Sessions[1], "COMPLETED", store);

    const s1Billing = await getFinancialEntryForSession(
      orgA.organizationId,
      p2Sessions[0],
      store,
    );
    expect(s1Billing.entry).toBeNull();
    expect(s1Billing.coveredByPackage?.id).toBe(packageId);
    expect(s1Billing.coveredByPackage?.usedSessions).toBe(2);
    expect(s1Billing.coveredByPackage?.status).toBe("COMPLETED");

    // Session 3 exceeds the 2-session package -> creates an individual PENDING entry
    await changeSessionStatus(ctxA, p2Sessions[2], "COMPLETED", store);
    const s3Billing = await getFinancialEntryForSession(
      orgA.organizationId,
      p2Sessions[2],
      store,
    );
    expect(s3Billing.coveredByPackage).toBeNull();
    expect(s3Billing.entry?.amountCents).toBe(16000);
    expect(s3Billing.entry?.status).toBe("PENDING");

    // Canceling Session 2 returns the credit and reopens package to ACTIVE
    await cancelSession(ctxA, p2Sessions[1], "SINGLE", store);
    const s1AfterCancel = await getFinancialEntryForSession(
      orgA.organizationId,
      p2Sessions[0],
      store,
    );
    expect(s1AfterCancel.coveredByPackage?.usedSessions).toBe(1);
    expect(s1AfterCancel.coveredByPackage?.status).toBe("ACTIVE");

    // Manual entry creation
    await createManualFinancialEntry(
      ctxA,
      {
        patientId: patient1Id,
        description: "Devolutiva escolar",
        dueDate: "2026-07-25",
        amountBrl: "200,00",
        notes: "",
      },
      store,
    );

    // 3. Monthly Overview & Receita Saúde Export
    const overview = await getMonthlyFinanceOverview(
      orgA.organizationId,
      "2026-07",
      { todayDateKey: "2026-07-15" },
      store,
    );
    expect(overview.summary.receivedCents).toBe(18000);
    // Package (32000 due 07-05 -> overdue) + s3 (16000 due 07-20 -> pending) + manual (20000 due 07-25 -> pending)
    expect(overview.summary.overdueCents).toBe(32000);
    expect(overview.summary.pendingCents).toBe(36000);

    const exportReport = await exportReceitaSaudeReport(ctxA, "2026-07", store);
    expect(exportReport.rowCount).toBe(1);
    expect(exportReport.missingCpfCount).toBe(0);
    expect(exportReport.csvContent.startsWith("\uFEFF")).toBe(true);
    expect(exportReport.csvContent).toContain("111.444.777-35");
    expect(exportReport.csvContent).toContain("529.982.247-25");
    expect(exportReport.csvContent).toContain("Sim");

    // 4. Cross-Tenant Isolation (Tenant B cannot access Tenant A's finance or documents)
    await expect(
      markFinancialEntryPaid(
        ctxB,
        pkgEntryId,
        { paidDate: "2026-07-10", paymentMethod: "PIX" },
        store,
      ),
    ).rejects.toBeInstanceOf(FinanceNotFoundError);
    await expect(
      buildPaymentReceiptDocument(ctxB, sessionBilling.entry!.id, store),
    ).rejects.toBeInstanceOf(FinanceNotFoundError);
    await expect(
      buildAttendanceDeclarationDocument(ctxB, p1SessionId, store),
    ).rejects.toBeInstanceOf(FinanceNotFoundError);

    // 5. Audit trail completeness & ZERO CPF leakage in audit logs
    const logs = await listRecentAuditLogs(orgA.organizationId, 50, store);
    const actions = new Set(logs.map((l) => l.action));
    expect(actions.has("FINANCIAL_ENTRY_CREATED")).toBe(true);
    expect(actions.has("FINANCIAL_ENTRY_PAID")).toBe(true);
    expect(actions.has("PACKAGE_CREATED")).toBe(true);
    expect(actions.has("RECEITA_SAUDE_MARKED")).toBe(true);
    expect(actions.has("RECEITA_SAUDE_EXPORTED")).toBe(true);
    expect(actions.has("RECEIPT_GENERATED")).toBe(true);
    expect(actions.has("ATTENDANCE_DECLARATION_GENERATED")).toBe(true);

    const logsSerialized = JSON.stringify(logs);
    expect(logsSerialized).not.toContain("111.444.777-35");
    expect(logsSerialized).not.toContain("11144477735");
    expect(logsSerialized).not.toContain("529.982.247-25");
    expect(logsSerialized).not.toContain("52998224725");
  });
});
