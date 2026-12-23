import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import { buildProntuarioExport } from "@/modules/clinical/service";
import {
  ensurePersonalOrganizationForUser,
  getWorkspaceProfileData,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import {
  createPatient,
  createPatientIntakeToken,
  getPatientById,
  submitPublicIntake,
  validatePublicIntakeToken,
} from "@/modules/patients/service";
import {
  resetAnamnesisTemplatesToDefaults,
  resetEvolutionTemplatesToDefaults,
  saveAnamnesisTemplates,
  saveEvolutionTemplates,
} from "./service";

describe("v1.1 Fase 1 — Clinical Templates & CFP Historical Snapshot Integration", () => {
  it("persists custom templates, snapshots patient anamnesis for CFP integrity, and preserves templates across settings updates", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v11-psych";

    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Beatriz Costa",
        userEmail: "beatriz@consultorio.com",
        emailVerified: true,
      },
      store,
    );

    const ctx = { userId, organizationId };

    // 1. Default templates are seeded on workspace provisioning
    const initialWorkspace = await getWorkspaceProfileData(ctx, store);
    expect(initialWorkspace.settings.anamnesisTemplates).toHaveLength(3);
    expect(initialWorkspace.settings.evolutionTemplates).toHaveLength(6);

    // 2. Create patient & generate public intake link using Child/Teen template
    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Lucas Mendes",
        socialName: "",
        birthDate: "2014-08-12",
        cpf: "",
        email: "",
        phoneWhatsapp: "(11) 99988-7766",
        emergencyContactName: "Carla Mendes",
        emergencyContactPhone: "(11) 99988-7766",
        emergencyContactRelation: "Mãe",
        payerIsPatient: false,
        payerName: "Carla Mendes",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "200,00",
        defaultModality: "IN_PERSON",
        telehealthUrl: "",
      },
      store,
    );

    const intakeLink = await createPatientIntakeToken(
      ctx,
      patientId,
      { expiresInDays: 7, templateId: "tpl_child_teen" },
      store,
    );

    expect(intakeLink.templateId).toBe("tpl_child_teen");
    expect(intakeLink.templateName).toBe("Anamnese Infantil / Adolescente");

    const validated = await validatePublicIntakeToken(intakeLink.rawToken, store);
    expect(validated.state).toBe("valid");
    if (validated.state === "valid") {
      expect(validated.templateName).toBe("Anamnese Infantil / Adolescente");
      expect(
        validated.anamnesisQuestions.some((q) => q.id === "guardian_relation"),
      ).toBe(true);
    }

    // 3. Guardian submits public intake with LGPD consent
    await submitPublicIntake(
      intakeLink.rawToken,
      {
        fullName: "Lucas Mendes",
        socialName: "",
        birthDate: "2014-08-12",
        cpf: "",
        email: "",
        phoneWhatsapp: "(11) 99988-7766",
        emergencyContactName: "Carla Mendes",
        emergencyContactPhone: "(11) 99988-7766",
        emergencyContactRelation: "Mãe",
        payerIsPatient: false,
        payerName: "Carla Mendes",
        payerCpf: "",
        answers: {
          guardian_relation: "Mãe (Carla)",
          child_main_complaint: "Dificuldade de concentração e ansiedade escolar.",
          development_health: "Não",
        },
        lgpdConsentAccepted: true,
      },
      store,
    );

    // Import into private patient record
    const importedDetail = await getPatientById(ctx, patientId, undefined, store);
    expect(importedDetail.anamnesis?.templateId).toBe("tpl_child_teen");
    expect(importedDetail.anamnesis?.templateName).toBe(
      "Anamnese Infantil / Adolescente",
    );
    expect(importedDetail.anamnesis?.questionsSnapshot?.length).toBeGreaterThan(0);

    // 4. Psychologist completely replaces org anamnesis templates (removing tpl_child_teen!)
    await saveAnamnesisTemplates(
      ctx,
      [
        {
          id: "tpl_custom_only",
          name: "Anamnese Expressa",
          audience: "CUSTOM",
          description: "Modelo curto",
          isDefault: true,
          questions: [
            {
              id: "q_express",
              label: "Qual o objetivo principal?",
              type: "short_text",
              required: true,
            },
          ],
        },
      ],
      store,
    );

    // 5. CFP Historical Integrity: past patient's detail AND exported Prontuário PDF STILL preserve original questionsSnapshot!
    const afterTemplateChange = await getPatientById(
      ctx,
      patientId,
      undefined,
      store,
    );
    expect(
      afterTemplateChange.anamnesisQuestions.some(
        (q) => q.id === "guardian_relation",
      ),
    ).toBe(true);

    const exportedPdfDoc = await buildProntuarioExport(
      ctx,
      patientId,
      { includeAnamnesis: true },
      store,
    );
    expect(exportedPdfDoc.anamnesis).toEqual([
      {
        question: "Quem está preenchendo este formulário e qual o parentesco?",
        answer: "Mãe (Carla)",
      },
      {
        question:
          "Quais comportamentos, sentimentos ou dificuldades motivaram a busca por atendimento?",
        answer: "Dificuldade de concentração e ansiedade escolar.",
      },
      {
        question:
          "Há histórico de acompanhamentos (fonoaudiologia, neuropediatria, psiquiatria) ou uso de medicação?",
        answer: "Não",
      },
    ]);

    // 6. Save custom evolution templates and ensure general settings update preserves BOTH template lists
    await saveEvolutionTemplates(
      ctx,
      [
        {
          id: "evo_custom_1",
          name: "Meu Modelo Clínico",
          approach: "CUSTOM",
          description: "Personalizado",
          defaultRecordType: "SESSION_EVOLUTION",
          defaultProcedures: "Escuta ativa",
          contentTemplate: "## Síntese\n- Evolução observada na sessão:",
          isFavorite: true,
        },
      ],
      store,
    );

    await saveOnboardingAndSettings(
      ctx,
      {
        organizationName: "Consultório Beatriz Costa",
        crpNumber: "06/987654",
        cpf: "",
        cnpj: "",
        phoneWhatsapp: "(11) 99988-7766",
        specialtyApproach: "TCC",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "200,00",
        defaultTelehealthUrl: "",
        cancellationPolicyNote: "",
        pixKey: "beatriz@consultorio.com",
        pixRecipientName: "Beatriz Costa",
        whatsappReminderTemplate:
          "Olá {paciente}, sessão em {data} às {hora}. {link}",
        whatsappBillingTemplate:
          "Olá {paciente}, valor {valor}. Pix: {pix} ({titular}).",
      },
      { markOnboardingCompleted: true },
      store,
    );

    const updatedWorkspace = await getWorkspaceProfileData(ctx, store);
    expect(updatedWorkspace.settings.anamnesisTemplates).toHaveLength(1);
    expect(updatedWorkspace.settings.anamnesisTemplates[0].id).toBe(
      "tpl_custom_only",
    );
    expect(updatedWorkspace.settings.evolutionTemplates).toHaveLength(1);
    expect(updatedWorkspace.settings.evolutionTemplates[0].id).toBe(
      "evo_custom_1",
    );

    // 7. Reset helpers restore defaults cleanly
    const restoredAnamnesis = await resetAnamnesisTemplatesToDefaults(ctx, store);
    const restoredEvolutions = await resetEvolutionTemplatesToDefaults(ctx, store);
    expect(restoredAnamnesis).toHaveLength(3);
    expect(restoredEvolutions).toHaveLength(6);

    // 8. Audit trail recorded both template update actions
    const logs = await listRecentAuditLogs(organizationId, 50, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("ANAMNESIS_TEMPLATES_UPDATED");
    expect(actions).toContain("EVOLUTION_TEMPLATES_UPDATED");
  });
});
