import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import { exportWorkspaceBackup } from "@/modules/organizations/backup";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import { createPatient } from "@/modules/patients/service";
import { CLINICAL_SCALES_CATALOG, scoreClinicalScale } from "./catalog";
import {
  AssessmentTokenError,
  createInSessionAssessment,
  createPublicAssessmentLink,
  listPatientAssessments,
  submitPublicAssessment,
  validatePublicAssessmentToken,
} from "./service";

function makeUniformAnswers(count: number, value: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 1; i <= count; i++) {
    out[`q${i}`] = value;
  }
  return out;
}

describe("v1.3 Fase 2 — Escalas Clínicas (PHQ-9, GAD-7, DASS-21)", () => {
  it("scores PHQ-9, GAD-7 and DASS-21 (x2 subscales) accurately and flags PHQ-9 item 9 risk", () => {
    // PHQ-9: 10 points (Moderada), q9 = 0 -> no risk alert
    const phqMod = scoreClinicalScale("PHQ9", {
      q1: 2,
      q2: 2,
      q3: 1,
      q4: 2,
      q5: 1,
      q6: 1,
      q7: 1,
      q8: 0,
      q9: 0,
    });
    expect(phqMod.totalScore).toBe(10);
    expect(phqMod.severityLabel).toBe("Moderada");
    expect(phqMod.riskAlertTriggered).toBe(false);

    // PHQ-9 with q9 = 2 -> triggers clinical risk alert
    const phqRisk = scoreClinicalScale("PHQ9", {
      ...makeUniformAnswers(9, 1),
      q9: 2,
    });
    expect(phqRisk.totalScore).toBe(10);
    expect(phqRisk.riskAlertTriggered).toBe(true);
    expect(phqRisk.riskAlertNote).toContain("Item 9 do PHQ-9 = 2/3");

    // GAD-7: 16 points -> Grave
    const gadSevere = scoreClinicalScale("GAD7", {
      q1: 3,
      q2: 3,
      q3: 2,
      q4: 2,
      q5: 2,
      q6: 2,
      q7: 2,
    });
    expect(gadSevere.totalScore).toBe(16);
    expect(gadSevere.severityLabel).toBe("Grave");
    expect(gadSevere.severityTone).toBe("danger");

    // DASS-21: all 2s -> 7 items * 2 * 2 = 28 per subscale
    const dass = scoreClinicalScale("DASS21", makeUniformAnswers(21, 2));
    expect(dass.subscales).toHaveLength(3);
    expect(dass.subscales.find((s) => s.key === "depression")?.score).toBe(28);
    expect(dass.subscales.find((s) => s.key === "depression")?.severityLabel).toBe(
      "Extremamente Severa",
    );
    expect(dass.subscales.find((s) => s.key === "anxiety")?.score).toBe(28);
    expect(dass.subscales.find((s) => s.key === "stress")?.score).toBe(28);
    expect(dass.subscales.find((s) => s.key === "stress")?.severityLabel).toBe(
      "Severo",
    );
    expect(dass.totalScore).toBe(84);

    // Missing answer rejects
    expect(() => scoreClinicalScale("GAD7", { q1: 1 })).toThrow(/item 2/);
    expect(CLINICAL_SCALES_CATALOG.PHQ9.questions).toHaveLength(9);
    expect(CLINICAL_SCALES_CATALOG.GAD7.questions).toHaveLength(7);
    expect(CLINICAL_SCALES_CATALOG.DASS21.questions).toHaveLength(21);
  });

  it("supports in-session application, single-use public link with CVV support flag, auto-reconciliation, backup and audit", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v13-scale";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dr. Bruno Almeida",
        userEmail: "bruno@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Juliana Costa",
        socialName: "",
        birthDate: "1995-11-02",
        cpf: "",
        email: "juliana@paciente.test",
        phoneWhatsapp: "(11) 96666-1234",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "190,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    // 1. In-session GAD-7
    const inSessionGad = await createInSessionAssessment(
      ctx,
      {
        patientId,
        scaleCode: "GAD7",
        appliedDate: "2026-12-10",
        answers: makeUniformAnswers(7, 1),
      },
      store,
    );
    expect(inSessionGad.status).toBe("COMPLETED");
    expect(inSessionGad.totalScore).toBe(7);
    expect(inSessionGad.severityLabel).toBe("Leve");

    // 2. Public single-use PHQ-9 link
    const { rawToken } = await createPublicAssessmentLink(
      ctx,
      { patientId, scaleCode: "PHQ9", expiresInDays: 7 },
      store,
    );
    const val = await validatePublicAssessmentToken(rawToken, store);
    expect(val.state).toBe("valid");

    // Patient submits PHQ-9 with item 9 = 1 -> showSupportBanner = true
    const subRes = await submitPublicAssessment(
      rawToken,
      { ...makeUniformAnswers(9, 1), q9: 1 },
      store,
    );
    expect(subRes.showSupportBanner).toBe(true);

    // Second submission on the same token must fail
    await expect(
      submitPublicAssessment(rawToken, makeUniformAnswers(9, 0), store),
    ).rejects.toThrow(AssessmentTokenError);

    // 3. Listing assessments auto-reconciles the submitted public PHQ-9 into private collection
    const list = await listPatientAssessments(ctx, patientId, store);
    expect(list).toHaveLength(2);
    const phq = list.find((a) => a.scaleCode === "PHQ9");
    expect(phq?.status).toBe("COMPLETED");
    expect(phq?.publicToken).toBeNull();
    expect(phq?.totalScore).toBe(9);
    expect(phq?.riskAlertTriggered).toBe(true);

    // Public token doc was cleaned up after reconciliation
    expect((await validatePublicAssessmentToken(rawToken, store)).state).toBe(
      "invalid",
    );

    // 4. Backup JSON includes clinicalAssessments and audit logs record all 3 actions
    const backup = await exportWorkspaceBackup(ctx, undefined, store);
    expect(backup.payload.counts.clinicalAssessments).toBe(2);

    const logs = await listRecentAuditLogs(organizationId, 50, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("ASSESSMENT_CREATED");
    expect(actions).toContain("ASSESSMENT_LINK_CREATED");
    expect(actions).toContain("ASSESSMENT_SUBMITTED");
  });
});
