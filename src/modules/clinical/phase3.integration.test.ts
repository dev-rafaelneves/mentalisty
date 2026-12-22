import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import {
  createPatient,
  savePatientAnamnesisByPsychologist,
} from "@/modules/patients/service";
import { createSessionOrSeries } from "@/modules/scheduling/service";
import {
  addClinicalEvolutionAddendum,
  archivePrivateNote,
  buildProntuarioExport,
  ClinicalRecordNotFoundError,
  createClinicalEvolutionDraft,
  createPrivateNote,
  EvolutionLockedError,
  finalizeClinicalEvolution,
  getClinicalDashboardMetrics,
  InvalidClinicalOperationError,
  listPatientClinicalEvolutions,
  listPatientPrivateNotes,
  listPatientSessionsForClinical,
  PrivateNoteAccessError,
  updateClinicalEvolutionDraft,
  updatePrivateNote,
  verifyEvolutionIntegrity,
} from "./service";
import { renderProntuarioPrintHtml } from "./print-prontuario";

describe("Phase 3 — Prontuário Psicológico, Imutabilidade CFP, Adendos & Anotações Privadas", () => {
  it("enforces CFP draft->finalize immutability, SHA-256 verification, chronological addendums, private notes separation, and audit hygiene", async () => {
    const store = new MemoryDocumentStore();

    // Provision Tenant A (Psychologist A with CRP 06/111111)
    const orgA = await ensurePersonalOrganizationForUser(
      {
        userId: "psych-a",
        userName: "Dra. Helena Castro",
        userEmail: "helena@mentalisty.test",
      },
      store,
    );
    await saveOnboardingAndSettings(
      { userId: "psych-a", organizationId: orgA.organizationId },
      {
        organizationName: "Consultório Helena Castro",
        crpNumber: "06/111111",
        cpf: "",
        cnpj: "",
        phoneWhatsapp: "11999990001",
        specialtyApproach: "TCC",
        pixKey: "helena@pix.test",
        pixRecipientName: "Helena Castro",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "200,00",
        defaultTelehealthUrl: "https://meet.google.com/aaa-bbbb-ccc",
        cancellationPolicyNote: "",
        whatsappReminderTemplate: "Olá {paciente}",
        whatsappBillingTemplate: "Pix {valor}",
      },
      { markOnboardingCompleted: true },
      store,
    );

    // Provision Tenant B (Psychologist B)
    const orgB = await ensurePersonalOrganizationForUser(
      {
        userId: "psych-b",
        userName: "Dr. Bruno Lima",
        userEmail: "bruno@mentalisty.test",
      },
      store,
    );

    const ctxA = { userId: "psych-a", organizationId: orgA.organizationId };
    const ctxColleagueInOrgA = {
      userId: "psych-a2",
      organizationId: orgA.organizationId,
    };
    const ctxB = { userId: "psych-b", organizationId: orgB.organizationId };

    // Create Patient & Session in Org A
    const { id: patientId } = await createPatient(
      ctxA,
      {
        fullName: "Carla Mendes",
        socialName: "",
        birthDate: "1992-08-20",
        cpf: "",
        email: "carla@example.com",
        phoneWhatsapp: "11988887777",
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

    await savePatientAnamnesisByPsychologist(
      ctxA,
      patientId,
      { main_complaint: "Ansiedade no trabalho e dificuldade para dormir." },
      store,
    );

    const { sessionIds } = await createSessionOrSeries(
      ctxA,
      {
        patientId,
        date: "2026-07-06",
        startTime: "10:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "200,00",
        recurrence: "NONE",
      },
      store,
    );
    const sessionId = sessionIds[0];

    const linkedSessions = await listPatientSessionsForClinical(
      orgA.organizationId,
      patientId,
      store,
    );
    expect(linkedSessions).toHaveLength(1);
    expect(linkedSessions[0].id).toBe(sessionId);

    // 1. Create Evolution Draft linked to the session
    const draft1 = await createClinicalEvolutionDraft(
      ctxA,
      {
        patientId,
        sessionId,
        evolutionDate: "2026-07-06",
        recordType: "SESSION_EVOLUTION",
        title: "Sessão 1 — Acolhimento",
        procedures: "Escuta qualificada e mapeamento de estressores",
        content: "curto",
      },
      store,
    );
    expect(draft1.status).toBe("DRAFT");
    expect(draft1.finalizedAt).toBeNull();
    expect(draft1.contentSha256).toBeNull();

    // Cannot finalize with < 10 chars
    await expect(
      finalizeClinicalEvolution(ctxA, draft1.id, store),
    ).rejects.toBeInstanceOf(InvalidClinicalOperationError);

    // Cannot add addendum while still DRAFT
    await expect(
      addClinicalEvolutionAddendum(
        ctxA,
        draft1.id,
        { content: "Tentativa de adendo em rascunho" },
        store,
      ),
    ).rejects.toBeInstanceOf(InvalidClinicalOperationError);

    // 2. Update Draft (autosave + manual save)
    const CLINICAL_SECRET =
      "EVOLUCAO_CLINICA_SENSIVEL_Paciente apresentou redução de episódios ansiosos após treino respiratório.";
    const updatedDraft = await updateClinicalEvolutionDraft(
      ctxA,
      draft1.id,
      { content: CLINICAL_SECRET },
      { skipAudit: false },
      store,
    );
    expect(updatedDraft.content).toBe(CLINICAL_SECRET);

    // 3. Finalize Evolution -> permanently locks with CRP snapshot & SHA-256
    const finalized = await finalizeClinicalEvolution(ctxA, draft1.id, store);
    expect(finalized.status).toBe("FINALIZED");
    expect(finalized.finalizedAt).toBeTruthy();
    expect(finalized.authorCrpSnapshot).toBe("06/111111");
    expect(finalized.authorNameSnapshot).toBe("Dra. Helena Castro");
    expect(finalized.contentSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(await verifyEvolutionIntegrity(finalized)).toBe(true);

    // Tamper detection check
    expect(
      await verifyEvolutionIntegrity({
        ...finalized,
        content: `${finalized.content} (adulterado)`,
      }),
    ).toBe(false);

    // 4. Immutability enforcement: cannot edit or re-finalize once FINALIZED
    await expect(
      updateClinicalEvolutionDraft(
        ctxA,
        finalized.id,
        { content: "Tentativa de alterar evolução já finalizada" },
        undefined,
        store,
      ),
    ).rejects.toBeInstanceOf(EvolutionLockedError);

    await expect(
      finalizeClinicalEvolution(ctxA, finalized.id, store),
    ).rejects.toBeInstanceOf(EvolutionLockedError);

    // 5. Append-only chronological Addendums on FINALIZED evolution
    const ADDENDUM_TEXT =
      "ADENDO_OFICIAL_Encaminhamento sugerido para avaliação clínica do sono.";
    const ad1 = await addClinicalEvolutionAddendum(
      ctxA,
      finalized.id,
      { content: ADDENDUM_TEXT },
      store,
    );
    expect(ad1.authorCrpSnapshot).toBe("06/111111");
    expect(ad1.contentSha256).toMatch(/^[a-f0-9]{64}$/);

    // Create a second evolution left as DRAFT (must NOT appear in official export)
    const DRAFT_ONLY_TEXT = "RASCUNHO_INCOMPLETO_NAO_EXPORTAR";
    await createClinicalEvolutionDraft(
      ctxA,
      {
        patientId,
        evolutionDate: "2026-07-13",
        recordType: "SESSION_EVOLUTION",
        title: "Sessão 2 — em andamento",
        content: DRAFT_ONLY_TEXT,
      },
      store,
    );

    const listedEvos = await listPatientClinicalEvolutions(
      ctxA,
      patientId,
      { auditRead: true },
      store,
    );
    expect(listedEvos).toHaveLength(2);
    const finalizedFromList = listedEvos.find((e) => e.id === finalized.id)!;
    expect(finalizedFromList.addendums).toHaveLength(1);
    expect(finalizedFromList.addendums[0].content).toBe(ADDENDUM_TEXT);

    // 6. Private Notes (Registro Documental — physically separate & author-exclusive)
    const PRIVATE_SECRET =
      "NOTA_PRIVADA_SIGILO_ABSOLUTO_Hipotese_transferencial_exclusiva_psicologo";
    const note = await createPrivateNote(
      ctxA,
      {
        patientId,
        sessionId,
        noteDate: "2026-07-06",
        title: "Hipóteses clínicas",
        content: PRIVATE_SECRET,
        tags: ["Hipótese clínica", "Próxima sessão"],
      },
      store,
    );
    expect(note.authorUserId).toBe("psych-a");

    // Author can list, edit, archive, and restore
    const ownNotes = await listPatientPrivateNotes(
      ctxA,
      patientId,
      { auditRead: true },
      store,
    );
    expect(ownNotes).toHaveLength(1);
    expect(ownNotes[0].content).toBe(PRIVATE_SECRET);

    await updatePrivateNote(
      ctxA,
      note.id,
      { tags: ["Hipótese clínica", "Supervisão"] },
      undefined,
      store,
    );

    // Colleague inside the SAME organization CANNOT see or modify Psych A's private notes
    const colleagueNotes = await listPatientPrivateNotes(
      ctxColleagueInOrgA,
      patientId,
      undefined,
      store,
    );
    expect(colleagueNotes).toHaveLength(0);

    await expect(
      updatePrivateNote(
        ctxColleagueInOrgA,
        note.id,
        { content: "Invasão" },
        undefined,
        store,
      ),
    ).rejects.toBeInstanceOf(PrivateNoteAccessError);

    await expect(
      archivePrivateNote(ctxColleagueInOrgA, note.id, true, store),
    ).rejects.toBeInstanceOf(PrivateNoteAccessError);

    // Soft-archive & restore works without physical delete
    const archivedNote = await archivePrivateNote(ctxA, note.id, true, store);
    expect(archivedNote.archivedAt).toBeTruthy();
    expect(
      await listPatientPrivateNotes(ctxA, patientId, { includeArchived: false }, store),
    ).toHaveLength(0);
    expect(
      await listPatientPrivateNotes(ctxA, patientId, { includeArchived: true }, store),
    ).toHaveLength(1);
    await archivePrivateNote(ctxA, note.id, false, store);

    // 7. Cross-tenant isolation (Org B cannot touch Org A's clinical records)
    await expect(
      listPatientClinicalEvolutions(ctxB, patientId, undefined, store),
    ).rejects.toBeInstanceOf(ClinicalRecordNotFoundError);
    await expect(
      finalizeClinicalEvolution(ctxB, finalized.id, store),
    ).rejects.toBeInstanceOf(ClinicalRecordNotFoundError);
    await expect(
      buildProntuarioExport(ctxB, patientId, undefined, store),
    ).rejects.toBeInstanceOf(ClinicalRecordNotFoundError);

    // 8. Official Prontuário Export: ONLY FINALIZED + Addendums, NEVER Private Notes or Drafts
    const exportDoc = await buildProntuarioExport(
      ctxA,
      patientId,
      { includeAnamnesis: true },
      store,
    );
    expect(exportDoc.evolutions).toHaveLength(1);
    expect(exportDoc.evolutions[0].id).toBe(finalized.id);
    expect(exportDoc.evolutions[0].addendums).toHaveLength(1);
    expect(exportDoc.excludedDraftCount).toBe(1);
    expect(exportDoc.psychologistCrp).toBe("06/111111");
    expect(exportDoc.anamnesis?.length).toBe(1);

    const serializedExport = JSON.stringify(exportDoc);
    const renderedHtml = renderProntuarioPrintHtml(exportDoc);
    expect(serializedExport).toContain(CLINICAL_SECRET);
    expect(serializedExport).toContain(ADDENDUM_TEXT);
    expect(serializedExport).not.toContain(PRIVATE_SECRET);
    expect(serializedExport).not.toContain(DRAFT_ONLY_TEXT);
    expect(renderedHtml).not.toContain(PRIVATE_SECRET);
    expect(renderedHtml).not.toContain(DRAFT_ONLY_TEXT);

    // 9. Dashboard metrics
    const metrics = await getClinicalDashboardMetrics(ctxA, store);
    expect(metrics).toEqual({
      finalizedEvolutionsCount: 1,
      draftEvolutionsCount: 1,
      privateNotesCount: 1,
    });

    // 10. Audit trail completeness & ZERO sensitive clinical content leakage
    const logs = await listRecentAuditLogs(orgA.organizationId, 50, store);
    const actions = new Set(logs.map((l) => l.action));
    expect(actions.has("CLINICAL_RECORD_VIEWED")).toBe(true);
    expect(actions.has("EVOLUTION_CREATED")).toBe(true);
    expect(actions.has("EVOLUTION_UPDATED")).toBe(true);
    expect(actions.has("EVOLUTION_FINALIZED")).toBe(true);
    expect(actions.has("EVOLUTION_ADDENDUM_ADDED")).toBe(true);
    expect(actions.has("PRIVATE_NOTE_CREATED")).toBe(true);
    expect(actions.has("PRIVATE_NOTE_UPDATED")).toBe(true);
    expect(actions.has("PRIVATE_NOTE_ARCHIVED")).toBe(true);
    expect(actions.has("PRIVATE_NOTE_VIEWED")).toBe(true);
    expect(actions.has("PRONTUARIO_EXPORTED")).toBe(true);

    const allLogsJson = JSON.stringify(logs);
    expect(allLogsJson).not.toContain(CLINICAL_SECRET);
    expect(allLogsJson).not.toContain(ADDENDUM_TEXT);
    expect(allLogsJson).not.toContain(PRIVATE_SECRET);
    expect(allLogsJson).not.toContain(DRAFT_ONLY_TEXT);
  });
});
