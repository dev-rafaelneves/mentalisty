import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import {
  addClinicalEvolutionAddendum,
  createClinicalEvolutionDraft,
  createPrivateNote,
  finalizeClinicalEvolution,
} from "@/modules/clinical/service";
import { createBillingPackage } from "@/modules/finance/service";
import { createPatient } from "@/modules/patients/service";
import {
  changeSessionStatus,
  createSessionOrSeries,
} from "@/modules/scheduling/service";
import {
  exportWorkspaceBackup,
  verifyWorkspaceBackupIntegrity,
} from "./backup";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "./service";

describe("Phase 5 — Workspace JSON Backup & LGPD Data Portability", () => {
  it("exports complete checksummed workspace backup, respects private-note toggle & tenant isolation, and keeps audit logs clean", async () => {
    const store = new MemoryDocumentStore();

    const orgA = await ensurePersonalOrganizationForUser(
      {
        userId: "psych-bkp-a",
        userName: "Dra. Sofia Martins",
        userEmail: "sofia@mentalisty.test",
      },
      store,
    );
    await saveOnboardingAndSettings(
      { userId: "psych-bkp-a", organizationId: orgA.organizationId },
      {
        organizationName: "Consultório Sofia Martins",
        crpNumber: "06/777777",
        cpf: "529.982.247-25",
        cnpj: "",
        phoneWhatsapp: "11999990077",
        specialtyApproach: "Humanista",
        pixKey: "sofia@pix.br",
        pixRecipientName: "Sofia Martins",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "200,00",
        defaultTelehealthUrl: "",
        cancellationPolicyNote: "",
        whatsappReminderTemplate: "Olá {paciente}, sessão {data}.",
        whatsappBillingTemplate: "Olá {paciente}, Pix {pix}.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    const orgB = await ensurePersonalOrganizationForUser(
      {
        userId: "psych-bkp-b",
        userName: "Dr. Intruso",
        userEmail: "intruso@mentalisty.test",
      },
      store,
    );

    const ctxA = { userId: "psych-bkp-a", organizationId: orgA.organizationId };

    const { id: patientId } = await createPatient(
      ctxA,
      {
        fullName: "Renata Oliveira",
        socialName: "",
        birthDate: "1994-11-12",
        cpf: "529.982.247-25",
        email: "renata@example.com",
        phoneWhatsapp: "11988880077",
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

    const { sessionIds } = await createSessionOrSeries(
      ctxA,
      {
        patientId,
        date: "2026-08-03",
        startTime: "15:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "200,00",
        recurrence: "NONE",
      },
      store,
    );
    await changeSessionStatus(ctxA, sessionIds[0], "COMPLETED", store);

    const draft = await createClinicalEvolutionDraft(
      ctxA,
      {
        patientId,
        sessionId: sessionIds[0],
        evolutionDate: "2026-08-03",
        recordType: "SESSION_EVOLUTION",
        title: "Sessão 1",
        content: "CONTEUDO_BACKUP_PRONTUARIO_Evolução clínica completa.",
      },
      store,
    );
    await finalizeClinicalEvolution(ctxA, draft.id, store);
    await addClinicalEvolutionAddendum(
      ctxA,
      draft.id,
      { content: "ADENDO_BACKUP_Complemento clínico." },
      store,
    );

    await createPrivateNote(
      ctxA,
      {
        patientId,
        noteDate: "2026-08-03",
        title: "Nota privada",
        content: "SEGREDO_PRIVADO_SOFIA",
        tags: ["Hipótese clínica"],
      },
      store,
    );

    await createBillingPackage(
      ctxA,
      {
        patientId,
        type: "SESSION_PACKAGE",
        title: "Pacote Agosto",
        totalSessions: 4,
        totalPriceBrl: "760,00",
        dueDate: "2026-08-05",
      },
      store,
    );

    // 1. Full backup WITH private notes
    const fullBackup = await exportWorkspaceBackup(
      ctxA,
      { includePrivateNotes: true },
      store,
    );
    expect(fullBackup.payload.schemaVersion).toBe("mentalisty-backup-v1");
    expect(fullBackup.payload.counts.patients).toBe(1);
    expect(fullBackup.payload.counts.sessions).toBe(1);
    expect(fullBackup.payload.counts.clinicalEvolutions).toBe(1);
    expect(fullBackup.payload.counts.clinicalAddendums).toBe(1);
    expect(fullBackup.payload.counts.privateNotes).toBe(1);
    expect(fullBackup.payload.counts.billingPackages).toBe(1);
    expect(fullBackup.payload.counts.financialEntries).toBe(2); // 1 session + 1 package
    expect(fullBackup.sha256Checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(await verifyWorkspaceBackupIntegrity(fullBackup)).toBe(true);

    // Tamper detection
    const tampered = structuredClone(fullBackup);
    tampered.payload.data.patients[0].fullName = "Alterado";
    expect(await verifyWorkspaceBackupIntegrity(tampered)).toBe(false);

    // 2. Backup WITHOUT private notes
    const officialOnlyBackup = await exportWorkspaceBackup(
      ctxA,
      { includePrivateNotes: false },
      store,
    );
    expect(officialOnlyBackup.payload.counts.privateNotes).toBe(0);
    expect(JSON.stringify(officialOnlyBackup)).not.toContain(
      "SEGREDO_PRIVADO_SOFIA",
    );

    // 3. Cross-tenant access blocked
    await expect(
      exportWorkspaceBackup(
        { userId: "psych-bkp-b", organizationId: orgA.organizationId },
        undefined,
        store,
      ),
    ).rejects.toThrow("Acesso negado");
    expect(orgB.organizationId).not.toBe(orgA.organizationId);

    // 4. Audit log hygiene (no sensitive content or CPFs)
    const logs = await listRecentAuditLogs(orgA.organizationId, 30, store);
    expect(logs.some((l) => l.action === "WORKSPACE_BACKUP_EXPORTED")).toBe(
      true,
    );
    const logsJson = JSON.stringify(logs);
    expect(logsJson).not.toContain("SEGREDO_PRIVADO_SOFIA");
    expect(logsJson).not.toContain("CONTEUDO_BACKUP_PRONTUARIO");
    expect(logsJson).not.toContain("52998224725");
  });
});
