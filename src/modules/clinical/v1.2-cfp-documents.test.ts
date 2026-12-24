import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import { exportWorkspaceBackup } from "@/modules/organizations/backup";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import { createPatient } from "@/modules/patients/service";
import {
  auditCfpDocumentExport,
  CfpDocumentLockedError,
  createCfpDocumentDraft,
  finalizeCfpDocument,
  listPatientCfpDocuments,
  updateCfpDocumentDraft,
  verifyCfpDocumentIntegrity,
} from "./cfp-documents";
import { renderCfpDocumentPrintHtml } from "./print-cfp-documents";
import { InvalidClinicalOperationError } from "./service";

describe("v1.2 Fase 3 — Documentos CFP (Res. nº 06/2019): Atestado & Relatório Psicológico", () => {
  it("enforces CRP & Res. 06/2019 Art. 10/11 required sections, locks FINALIZED docs with SHA-256, detects tampering, renders M+Ψ PDF, and includes in backup & audit", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v12-cfp";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Sofia Mendes",
        userEmail: "sofia@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Ana Paula Ribeiro",
        socialName: "",
        birthDate: "1992-08-21",
        cpf: "",
        email: "ana@paciente.test",
        phoneWhatsapp: "(11) 97777-3333",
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

    // 1. Create Atestado Psicológico (Art. 10) draft before CRP is set -> finalize must fail
    const certDraft = await createCfpDocumentDraft(
      ctx,
      {
        patientId,
        type: "PSYCHOLOGICAL_CERTIFICATE",
        issueDate: "2026-12-24",
        title: "Atestado Psicológico — Afastamento",
        requester: "Ana Paula Ribeiro",
        purpose: "Justificativa de afastamento laboral temporário",
        certificateStatement:
          "Atesto que a paciente encontra-se em acompanhamento psicológico clínico e apresenta quadro compatível com necessidade de afastamento temporário das atividades laborais.",
        leaveDays: 10,
        cidCode: "F41.1",
        validityNote: "Válido exclusivamente para a finalidade declarada.",
      },
      store,
    );
    expect(certDraft.status).toBe("DRAFT");
    expect(certDraft.documentCode).toMatch(/^ATE-/);

    await expect(
      finalizeCfpDocument(ctx, certDraft.id, store),
    ).rejects.toThrow(InvalidClinicalOperationError);

    // Complete onboarding with valid CRP
    await saveOnboardingAndSettings(
      { userId, organizationId },
      {
        organizationName: "Consultório Dra. Sofia Mendes",
        crpNumber: "06/987654",
        cpf: "",
        cnpj: "",
        phoneWhatsapp: "(11) 96666-0000",
        specialtyApproach: "Psicologia Clínica",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "200,00",
        defaultTelehealthUrl: "",
        cancellationPolicyNote: "",
        pixKey: "",
        pixRecipientName: "Sofia Mendes",
        whatsappReminderTemplate: "Olá {paciente}, sessão {data} às {hora}.",
        whatsappBillingTemplate: "Olá {paciente}, valor {valor}.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    // Update draft and finalize
    await updateCfpDocumentDraft(
      ctx,
      certDraft.id,
      {
        patientId,
        type: "PSYCHOLOGICAL_CERTIFICATE",
        issueDate: "2026-12-24",
        title: "Atestado Psicológico — Afastamento",
        requester: "Ana Paula Ribeiro",
        purpose: "Justificativa de afastamento laboral temporário",
        certificateStatement:
          "Atesto, para os devidos fins, que a pessoa atendida encontra-se sob acompanhamento psicológico regular e, mediante avaliação psicológica, necessita de afastamento temporário das atividades laborais.",
        leaveDays: 15,
        cidCode: "F41.1",
        validityNote: "Válido exclusivamente para a finalidade declarada.",
      },
      store,
    );

    const certFinal = await finalizeCfpDocument(ctx, certDraft.id, store);
    expect(certFinal.status).toBe("FINALIZED");
    expect(certFinal.authorCrpSnapshot).toBe("06/987654");
    expect(certFinal.contentSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(await verifyCfpDocumentIntegrity(certFinal)).toBe(true);

    // Tamper detection must fail if any substantive field changes
    expect(
      await verifyCfpDocumentIntegrity({
        ...certFinal,
        leaveDays: 30,
      }),
    ).toBe(false);

    // Post-finalization edits or re-finalization must throw CfpDocumentLockedError
    await expect(
      updateCfpDocumentDraft(
        ctx,
        certFinal.id,
        {
          patientId,
          type: "PSYCHOLOGICAL_CERTIFICATE",
          issueDate: "2026-12-24",
          title: "Tentativa de alteração",
          requester: "Ana",
          purpose: "Alteração indevida",
          certificateStatement: "Texto adulterado após finalização oficial.",
        },
        store,
      ),
    ).rejects.toThrow(CfpDocumentLockedError);

    await expect(
      finalizeCfpDocument(ctx, certFinal.id, store),
    ).rejects.toThrow(CfpDocumentLockedError);

    // 2. Relatório Psicológico (Art. 11) requires all 5 sections before finalizing
    const reportDraft = await createCfpDocumentDraft(
      ctx,
      {
        patientId,
        type: "PSYCHOLOGICAL_REPORT",
        issueDate: "2026-12-24",
        title: "Relatório Psicológico — Acompanhamento Multidisciplinar",
        requester: "Médico Psiquiatra Assistente",
        purpose: "Subsidiar acompanhamento clínico multidisciplinar",
        reportDemandDescription:
          "A paciente procurou atendimento psicológico relatando sobrecarga emocional e sintomas ansiosos persistentes.",
        reportProcedure: "", // intentionally missing
        reportAnalysis: "",
        reportConclusion: "",
      },
      store,
    );
    expect(reportDraft.documentCode).toMatch(/^REL-/);

    await expect(
      finalizeCfpDocument(ctx, reportDraft.id, store),
    ).rejects.toThrow(/3\. Procedimento/);

    await updateCfpDocumentDraft(
      ctx,
      reportDraft.id,
      {
        patientId,
        type: "PSYCHOLOGICAL_REPORT",
        issueDate: "2026-12-24",
        title: "Relatório Psicológico — Acompanhamento Multidisciplinar",
        requester: "Médico Psiquiatra Assistente",
        purpose: "Subsidiar acompanhamento clínico multidisciplinar",
        reportDemandDescription:
          "A paciente procurou atendimento psicológico relatando sobrecarga emocional e sintomas ansiosos persistentes.",
        reportProcedure:
          "Foram realizadas 8 sessões individuais de psicoterapia com entrevistas clínicas estruturadas e acompanhamento evolutivo.",
        reportAnalysis:
          "Observa-se evolução consistente na identificação de gatilhos ansiosos e ampliação de estratégias de regulação emocional, mantendo-se preservação da autonomia.",
        reportConclusion:
          "Recomenda-se continuidade do acompanhamento psicoterápico semanal em articulação com o seguimento médico assistente.",
      },
      store,
    );

    const reportFinal = await finalizeCfpDocument(ctx, reportDraft.id, store);
    expect(reportFinal.status).toBe("FINALIZED");
    expect(await verifyCfpDocumentIntegrity(reportFinal)).toBe(true);

    // 3. List documents & verify editorial M+Ψ PDF HTML rendering for both types
    const listed = await listPatientCfpDocuments(
      organizationId,
      patientId,
      store,
    );
    expect(listed).toHaveLength(2);

    const certHtml = renderCfpDocumentPrintHtml(certFinal);
    expect(certHtml).toContain("Res. CFP nº 06/2019 · Art. 10");
    expect(certHtml).toContain("CRP 06/987654");
    expect(certHtml).toContain(certFinal.contentSha256!);
    expect(certHtml).toContain("15");

    const reportHtml = renderCfpDocumentPrintHtml(reportFinal);
    expect(reportHtml).toContain("Res. CFP nº 06/2019 · Art. 11");
    expect(reportHtml).toContain("2. Descrição da Demanda");
    expect(reportHtml).toContain("3. Procedimento");
    expect(reportHtml).toContain("4. Análise");
    expect(reportHtml).toContain("5. Conclusão");
    expect(reportHtml).toContain(reportFinal.contentSha256!);

    await auditCfpDocumentExport(ctx, reportFinal, store);

    // 4. Backup JSON includes cfpDocuments
    const backup = await exportWorkspaceBackup(ctx, undefined, store);
    expect(backup.payload.counts.cfpDocuments).toBe(2);

    // 5. Audit logs captured lifecycle without leaking clinical text
    const logs = await listRecentAuditLogs(organizationId, 50, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("CFP_DOCUMENT_CREATED");
    expect(actions).toContain("CFP_DOCUMENT_UPDATED");
    expect(actions).toContain("CFP_DOCUMENT_FINALIZED");
    expect(actions).toContain("CFP_DOCUMENT_EXPORTED");
    expect(JSON.stringify(logs)).not.toContain("sobrecarga emocional");
    expect(JSON.stringify(logs)).not.toContain("F41.1");
  });
});
