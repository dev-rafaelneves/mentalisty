import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import {
  addClinicalEvolutionAddendum,
  buildProntuarioExport,
  createClinicalEvolutionDraft,
  createPrivateNote,
  EvolutionLockedError,
  finalizeClinicalEvolution,
  verifyEvolutionIntegrity,
} from "@/modules/clinical/service";
import {
  buildAttendanceDeclarationDocument,
  buildPaymentReceiptDocument,
  exportReceitaSaudeReport,
  getFinancialEntryForSession,
  markFinancialEntryPaid,
  toggleReceitaSaudeLaunched,
} from "@/modules/finance/service";
import {
  exportWorkspaceBackup,
  verifyWorkspaceBackupIntegrity,
} from "@/modules/organizations/backup";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import {
  createPatient,
  createPatientIntakeToken,
  getPatientById,
  submitPublicIntake,
} from "@/modules/patients/service";
import {
  changeSessionStatus,
  createSessionOrSeries,
} from "@/modules/scheduling/service";

describe("Phase 5 — Full Beta Fechado End-to-End Journey (Phases 0 -> 5)", () => {
  it("completes the full clinical, LGPD, scheduling, financial, PDF, and backup journey with zero leaks", async () => {
    const store = new MemoryDocumentStore();

    // PHASE 0: Provision & Onboarding
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId: "beta-psych-1",
        userName: "Dra. Marina Souza",
        userEmail: "marina@mentalisty.test",
      },
      store,
    );
    const ctx = { userId: "beta-psych-1", organizationId };

    await saveOnboardingAndSettings(
      ctx,
      {
        organizationName: "Consultório Marina Souza",
        crpNumber: "06/888888",
        cpf: "529.982.247-25",
        cnpj: "",
        phoneWhatsapp: "11999998888",
        specialtyApproach: "Terapia Cognitivo-Comportamental",
        pixKey: "marina@pix.com.br",
        pixRecipientName: "Marina Souza",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "250,00",
        defaultTelehealthUrl: "https://meet.google.com/beta-marina-01",
        cancellationPolicyNote: "Aviso com 24h de antecedência.",
        whatsappReminderTemplate: "Olá {paciente}, sessão dia {data} às {hora}.",
        whatsappBillingTemplate: "Olá {paciente}, {referencia}: {valor}. Pix: {pix}.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    // PHASE 1: Patient + Public LGPD Intake Link + Auto-Import + Ephemeral Cleanup
    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Gabriel Pereira",
        socialName: "",
        birthDate: "1991-04-18",
        cpf: "",
        email: "gabriel@example.com",
        phoneWhatsapp: "11977776666",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "250,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    const { rawToken } = await createPatientIntakeToken(ctx, patientId, undefined, store);
    await submitPublicIntake(
      rawToken,
      {
        fullName: "Gabriel Pereira",
        socialName: "",
        birthDate: "1991-04-18",
        cpf: "529.982.247-25",
        email: "gabriel@example.com",
        phoneWhatsapp: "11977776666",
        emergencyContactName: "Paula Pereira",
        emergencyContactPhone: "11966665555",
        emergencyContactRelation: "Irmã",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        answers: {
          main_complaint: "Dificuldade de foco e sobrecarga profissional.",
        },
        lgpdConsentAccepted: true,
      },
      store,
    );

    // Opening patient auto-imports intake and deletes public_intakes/{token}
    const hydratedPatient = await getPatientById(ctx, patientId, { auditAnamnesisRead: true }, store);
    expect(hydratedPatient.lgpdConsentAt).not.toBeNull();
    expect(hydratedPatient.anamnesis?.answers.main_complaint).toContain("sobrecarga");
    expect(await store.getDoc(`public_intakes/${rawToken}`)).toBeNull();

    // PHASE 2: Recurring Agenda
    const { sessionIds } = await createSessionOrSeries(
      ctx,
      {
        patientId,
        date: "2026-09-07",
        startTime: "09:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "250,00",
        recurrence: "WEEKLY",
        occurrencesCount: 2,
      },
      store,
    );
    expect(sessionIds).toHaveLength(2);
    await changeSessionStatus(ctx, sessionIds[0], "COMPLETED", store);

    // PHASE 3: Clinical Evolution (Draft -> Finalized + SHA-256 + Addendum) & Private Note
    const evo = await createClinicalEvolutionDraft(
      ctx,
      {
        patientId,
        sessionId: sessionIds[0],
        evolutionDate: "2026-09-07",
        recordType: "SESSION_EVOLUTION",
        title: "Sessão 1 — Mapeamento de rotina",
        procedures: "Psicoeducação e registro de pensamentos",
        content: "Paciente engajado na definição de limites saudáveis no trabalho.",
      },
      store,
    );
    const finalized = await finalizeClinicalEvolution(ctx, evo.id, store);
    expect(await verifyEvolutionIntegrity(finalized)).toBe(true);
    await expect(finalizeClinicalEvolution(ctx, evo.id, store)).rejects.toBeInstanceOf(
      EvolutionLockedError,
    );
    await addClinicalEvolutionAddendum(
      ctx,
      evo.id,
      { content: "Ajuste combinado: retornar em 7 dias com diário de sono." },
      store,
    );

    const PRIVATE_NOTE_TOKEN = "E2E_PRIVATE_HYPOTHESIS_NEVER_IN_PRONTUARIO";
    await createPrivateNote(
      ctx,
      {
        patientId,
        sessionId: sessionIds[0],
        noteDate: "2026-09-07",
        title: "Reflexão pessoal",
        content: PRIVATE_NOTE_TOKEN,
        tags: ["Hipótese clínica"],
      },
      store,
    );

    const prontuario = await buildProntuarioExport(ctx, patientId, { includeAnamnesis: true }, store);
    expect(prontuario.evolutions).toHaveLength(1);
    expect(prontuario.evolutions[0].addendums).toHaveLength(1);
    expect(JSON.stringify(prontuario)).not.toContain(PRIVATE_NOTE_TOKEN);

    // PHASE 4: Auto-billed Finance -> Pay -> Receipt PDF + CFP Declaration PDF + Receita Saúde CSV
    const billing = await getFinancialEntryForSession(organizationId, sessionIds[0], store);
    expect(billing.entry?.amountCents).toBe(25000);
    await markFinancialEntryPaid(
      ctx,
      billing.entry!.id,
      { paidDate: "2026-09-07", paymentMethod: "PIX" },
      store,
    );
    await toggleReceitaSaudeLaunched(ctx, billing.entry!.id, true, store);

    const receipt = await buildPaymentReceiptDocument(ctx, billing.entry!.id, store);
    expect(receipt.amountCents).toBe(25000);
    expect(receipt.psychologistCrp).toBe("06/888888");

    const declaration = await buildAttendanceDeclarationDocument(ctx, sessionIds[0], store);
    expect(declaration.startTime).toBe("09:00");
    expect(declaration.endTime).toBe("09:50");

    const receita = await exportReceitaSaudeReport(ctx, "2026-09", store);
    expect(receita.rowCount).toBe(1);
    expect(receita.missingCpfCount).toBe(0);

    // PHASE 5: Full JSON Workspace Backup + Checksum + Zero Leakage in Audit Trail
    const backup = await exportWorkspaceBackup(ctx, { includePrivateNotes: true }, store);
    expect(await verifyWorkspaceBackupIntegrity(backup)).toBe(true);
    expect(backup.payload.counts.patients).toBe(1);
    expect(backup.payload.counts.clinicalEvolutions).toBe(1);
    expect(backup.payload.counts.clinicalAddendums).toBe(1);
    expect(backup.payload.counts.privateNotes).toBe(1);
    expect(backup.payload.counts.financialEntries).toBe(1);

    const logs = await listRecentAuditLogs(organizationId, 100, store);
    const logsText = JSON.stringify(logs);
    expect(logsText).not.toContain(PRIVATE_NOTE_TOKEN);
    expect(logsText).not.toContain("52998224725");
    expect(logsText).not.toContain("529.982.247-25");
    expect(logsText).not.toContain("sobrecarga profissional");
  });
});
