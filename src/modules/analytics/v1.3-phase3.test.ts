import { describe, expect, it } from "vitest";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import {
  createCfpDocumentDraft,
  finalizeCfpDocument,
  updateCfpDocumentDraft,
  verifyCfpDocumentIntegrity,
} from "@/modules/clinical/cfp-documents";
import { renderCfpDocumentPrintHtml } from "@/modules/clinical/print-cfp-documents";
import { createClinicExpense } from "@/modules/finance/expenses";
import {
  createManualFinancialEntry,
  markFinancialEntryPaid,
} from "@/modules/finance/service";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import { createPatient } from "@/modules/patients/service";
import {
  changeSessionStatus,
  createScheduleBlock,
  createSessionOrSeries,
} from "@/modules/scheduling/service";
import { getClinicAnalyticsOverview } from "./service";

describe("v1.3 Fase 3 — Laudo (Art. 13), Parecer (Art. 14) & Indicadores Clínicos/Financeiros", () => {
  it("validates and finalizes Laudo (Art. 13, 6 items) and Parecer (Art. 14, 5 items) with SHA-256 and editorial M+Ψ PDF", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v13-p3-cfp";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dr. Marcos Vinícius",
        userEmail: "marcos@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    await saveOnboardingAndSettings(
      ctx,
      {
        organizationName: "Consultório Marcos Vinícius",
        crpNumber: "06/112233",
        cpf: "",
        cnpj: "",
        phoneWhatsapp: "(11) 98888-1111",
        specialtyApproach: "Avaliação Psicológica",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "250,00",
        defaultTelehealthUrl: "",
        cancellationPolicyNote: "",
        pixKey: "",
        pixRecipientName: "Marcos Vinícius",
        whatsappReminderTemplate: "Olá {paciente}",
        whatsappBillingTemplate: "Olá {paciente}",
      },
      { markOnboardingCompleted: true },
      store,
    );

    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Beatriz Nogueira",
        socialName: "",
        birthDate: "1989-07-15",
        cpf: "",
        email: "beatriz@paciente.test",
        phoneWhatsapp: "(11) 97777-8888",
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

    // 1. Laudo Psicológico (Art. 13) requires 6. Referências before finalizing
    const laudoDraft = await createCfpDocumentDraft(
      ctx,
      {
        patientId,
        type: "PSYCHOLOGICAL_ASSESSMENT_REPORT",
        issueDate: "2026-12-20",
        title: "Laudo Psicológico — Avaliação Neuropsicológica",
        requester: "Médico Neurologista Assistente",
        purpose: "Subsidiar investigação diagnóstica cognitiva",
        reportDemandDescription:
          "Solicitação médica de avaliação psicológica das funções atencionais e executivas.",
        reportProcedure:
          "Realizadas 5 sessões de avaliação psicológica com entrevistas clínicas e instrumentos aprovados no SATEPSI.",
        reportAnalysis:
          "Os dados obtidos indicam desempenho preservado em memória episódica e oscilação leve em atenção sustentada sob sobrecarga.",
        reportConclusion:
          "Conclui-se por funcionamento cognitivo global preservado com indicação de psicoterapia e reavaliação em 12 meses.",
        reportReferences: "", // missing on purpose
      },
      store,
    );
    expect(laudoDraft.documentCode).toMatch(/^LAU-/);

    await expect(
      finalizeCfpDocument(ctx, laudoDraft.id, store),
    ).rejects.toThrow(/6\. Referências/);

    await updateCfpDocumentDraft(
      ctx,
      laudoDraft.id,
      {
        patientId,
        type: "PSYCHOLOGICAL_ASSESSMENT_REPORT",
        issueDate: "2026-12-20",
        title: "Laudo Psicológico — Avaliação Neuropsicológica",
        requester: "Médico Neurologista Assistente",
        purpose: "Subsidiar investigação diagnóstica cognitiva",
        reportDemandDescription:
          "Solicitação médica de avaliação psicológica das funções atencionais e executivas.",
        reportProcedure:
          "Realizadas 5 sessões de avaliação psicológica com entrevistas clínicas e instrumentos aprovados no SATEPSI.",
        reportAnalysis:
          "Os dados obtidos indicam desempenho preservado em memória episódica e oscilação leve em atenção sustentada sob sobrecarga.",
        reportConclusion:
          "Conclui-se por funcionamento cognitivo global preservado com indicação de psicoterapia e reavaliação em 12 meses.",
        reportReferences:
          "CONSELHO FEDERAL DE PSICOLOGIA. Resolução CFP nº 06/2019. Brasília: CFP, 2019.",
      },
      store,
    );

    const laudoFinal = await finalizeCfpDocument(ctx, laudoDraft.id, store);
    expect(laudoFinal.status).toBe("FINALIZED");
    expect(await verifyCfpDocumentIntegrity(laudoFinal)).toBe(true);
    expect(
      await verifyCfpDocumentIntegrity({
        ...laudoFinal,
        reportReferences: "Referência adulterada",
      }),
    ).toBe(false);

    const laudoHtml = renderCfpDocumentPrintHtml(laudoFinal);
    expect(laudoHtml).toContain("Res. CFP nº 06/2019 · Art. 13");
    expect(laudoHtml).toContain("6. Referências");

    // 2. Parecer Psicológico (Art. 14) does NOT require Procedimento, requires Questão Focal + Referências
    const parecerDraft = await createCfpDocumentDraft(
      ctx,
      {
        patientId,
        type: "PSYCHOLOGICAL_OPINION",
        issueDate: "2026-12-21",
        title: "Parecer Psicológico — Análise Técnica",
        requester: "Beatriz Nogueira",
        purpose: "Esclarecimento técnico sobre questão focal apresentada",
        reportDemandDescription:
          "Questão focal acerca dos impactos psicossociais do estresse ocupacional prolongado.",
        reportAnalysis:
          "À luz da literatura científica em psicologia clínica e do trabalho, a exposição contínua a estressores ocupacionais associa-se à fadiga emocional.",
        reportConclusion:
          "Recomenda-se readequação de carga laboral associada ao acompanhamento psicoterápico regular.",
        reportReferences:
          "CONSELHO FEDERAL DE PSICOLOGIA. Resolução CFP nº 06/2019. Brasília: CFP, 2019.",
      },
      store,
    );
    expect(parecerDraft.documentCode).toMatch(/^PAR-/);

    const parecerFinal = await finalizeCfpDocument(ctx, parecerDraft.id, store);
    expect(parecerFinal.status).toBe("FINALIZED");
    expect(await verifyCfpDocumentIntegrity(parecerFinal)).toBe(true);

    const parecerHtml = renderCfpDocumentPrintHtml(parecerFinal);
    expect(parecerHtml).toContain("Res. CFP nº 06/2019 · Art. 14");
    expect(parecerHtml).toContain("2. Descrição da Demanda / Questão Focal");
    expect(parecerHtml).toContain("5. Referências");
  });

  it("computes 6/12-month revenue vs expenses, attendance vs no-shows, ticket, weekly occupancy, and inactive patient alerts", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v13-p3-analytics";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Laura Pires",
        userEmail: "laura@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    // Two active patients: one inactive (>20 days without upcoming session), one active with upcoming session
    const { id: inactivePatientId } = await createPatient(
      ctx,
      {
        fullName: "Carlos Eduardo",
        socialName: "",
        birthDate: "1985-02-10",
        cpf: "",
        email: "",
        phoneWhatsapp: "(11) 95555-1111",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "200,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    const { id: activePatientId } = await createPatient(
      ctx,
      {
        fullName: "Mariana Souza",
        socialName: "",
        birthDate: "1993-09-04",
        cpf: "",
        email: "",
        phoneWhatsapp: "(11) 95555-2222",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "200,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    // 1. Completed session for Carlos on 2026-12-01 (23 days before 2026-12-24) -> should trigger 14d alert!
    const s1 = await createSessionOrSeries(
      ctx,
      {
        patientId: inactivePatientId,
        date: "2026-12-01",
        startTime: "10:00",
        durationMin: 60,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "200,00",
        recurrence: "NONE",
      },
      store,
    );
    await changeSessionStatus(ctx, s1.sessionIds[0], "COMPLETED", store);

    // 2. No-show waived + upcoming session for Mariana in current week (2026-12-21..2026-12-27)
    const s2 = await createSessionOrSeries(
      ctx,
      {
        patientId: activePatientId,
        date: "2026-12-22",
        startTime: "14:00",
        durationMin: 60,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "200,00",
        recurrence: "NONE",
      },
      store,
    );
    await changeSessionStatus(ctx, s2.sessionIds[0], "NO_SHOW_WAIVED", store);

    const s3 = await createSessionOrSeries(
      ctx,
      {
        patientId: activePatientId,
        date: "2026-12-26",
        startTime: "15:00",
        durationMin: 60,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "200,00",
        recurrence: "NONE",
      },
      store,
    );
    expect(s3.sessionIds).toHaveLength(1);

    // 3. Add a 2-hour block in current week (2026-12-23 12:00-14:00)
    await createScheduleBlock(
      ctx,
      {
        type: "ONE_OFF",
        title: "Supervisão",
        reason: "",
        startsOn: "2026-12-23",
        endsOn: "",
        startTimeLocal: "12:00",
        endTimeLocal: "14:00",
        daysOfWeek: [],
      },
      store,
    );

    // 4. Paid entry + clinic expense in 2026-12
    const entry = await createManualFinancialEntry(
      ctx,
      {
        patientId: activePatientId,
        description: "Pacote Dezembro",
        dueDate: "2026-12-10",
        amountBrl: "800,00",
      },
      store,
    );
    await markFinancialEntryPaid(
      ctx,
      entry.entryId,
      { paidDate: "2026-12-10", paymentMethod: "PIX" },
      store,
    );

    await createClinicExpense(
      ctx,
      {
        paidDate: "2026-12-05",
        category: "RENT_SUBLEASE",
        description: "Sala clínica",
        amountBrl: "300,00",
        deductible: true,
        isRecurringFixed: true,
        supplierName: "",
        receiptRef: "",
        notes: "",
      },
      store,
    );

    const analytics = await getClinicAnalyticsOverview(
      organizationId,
      {
        todayDateKey: "2026-12-24",
        inactivityDaysThreshold: 14,
        weeklyCapacityHours: 10, // 600 min - 120 min block = 480 min available; 60 min booked -> 13%
      },
      store,
    );

    expect(analytics.monthlySeries12).toHaveLength(12);
    expect(analytics.monthlySeries6).toHaveLength(6);
    const decPoint = analytics.monthlySeries6[analytics.monthlySeries6.length - 1];
    expect(decPoint.monthKey).toBe("2026-12");
    expect(decPoint.receivedCents).toBe(80_000);
    expect(decPoint.expensesCents).toBe(30_000);
    expect(decPoint.netCents).toBe(50_000);

    // 1 completed + 1 no_show_waived -> 50% attendance, 50% no-show
    expect(analytics.attendance.completedCount).toBe(1);
    expect(analytics.attendance.noShowWaivedCount).toBe(1);
    expect(analytics.attendance.attendanceRatePct).toBe(50);
    expect(analytics.attendance.noShowRatePct).toBe(50);

    expect(analytics.averageTicketCents).toBe(80_000);
    expect(analytics.weeklyOccupancy.bookedMinutes).toBe(60);
    expect(analytics.weeklyOccupancy.blockedMinutes).toBe(120);
    expect(analytics.weeklyOccupancy.availableMinutes).toBe(480);
    expect(analytics.weeklyOccupancy.occupancyPct).toBe(13);

    // Only Carlos Eduardo appears in inactiveActivePatients (23 days >= 14d); Mariana has upcoming session on Dec 26
    expect(analytics.inactiveActivePatients).toHaveLength(1);
    expect(analytics.inactiveActivePatients[0].patientId).toBe(
      inactivePatientId,
    );
    expect(analytics.inactiveActivePatients[0].daysSinceLastActivity).toBe(23);

    // With 30-day threshold, Carlos (23 days) is no longer flagged
    const analytics30 = await getClinicAnalyticsOverview(
      organizationId,
      { todayDateKey: "2026-12-24", inactivityDaysThreshold: 30 },
      store,
    );
    expect(analytics30.inactiveActivePatients).toHaveLength(0);
  });
});
