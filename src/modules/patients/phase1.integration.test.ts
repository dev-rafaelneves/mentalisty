import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { DecryptionError, decryptJson, decryptString, sha256Hex } from "@/lib/crypto";
import { seedPlans } from "@/lib/firebase/seed";
import { LocalDocumentStore } from "@/lib/firebase/store";
import type {
  IntakeTokenIndexDoc,
  PatientAnamnesisDoc,
  PatientDoc,
} from "@/lib/firebase/types";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import {
  createPatient,
  createPatientIntakeToken,
  getPatientById,
  getPatientMetrics,
  IntakeTokenError,
  listPatients,
  PatientNotFoundError,
  savePatientAnamnesisByPsychologist,
  submitPublicIntake,
  updatePatient,
  updatePatientStatus,
  validatePublicIntakeToken,
} from "./service";

describe("Phase 1 Firebase/Firestore integration: Patients CRUD, encrypted CPFs, public LGPD anamnesis & tenant isolation", () => {
  const testMasterKey = crypto.randomBytes(32).toString("hex");
  let store: LocalDocumentStore;
  let tenantA: { userId: string; organizationId: string };
  let tenantB: { userId: string; organizationId: string };

  beforeAll(async () => {
    process.env.MENTALISTY_BACKEND_MODE = "local";
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    process.env.ENCRYPTION_MASTER_KEY_V1 = testMasterKey;

    store = new LocalDocumentStore(null);
    await seedPlans(store);

    const userAId = crypto.randomUUID();
    const orgA = await ensurePersonalOrganizationForUser(
      { userId: userAId, userName: "Dra. Sofia Lima", userEmail: "sofia@phase1.test" },
      store,
    );
    tenantA = { userId: userAId, organizationId: orgA.organizationId };

    const userBId = crypto.randomUUID();
    const orgB = await ensurePersonalOrganizationForUser(
      { userId: userBId, userName: "Dr. Rafael Torres", userEmail: "rafael@phase1.test" },
      store,
    );
    tenantB = { userId: userBId, organizationId: orgB.organizationId };
  });

  it("supports full patient CRUD, search/filter, encrypted beneficiary/payer CPFs, and CFP-compliant archiving", async () => {
    const { id: patientId } = await createPatient(
      tenantA,
      {
        fullName: "Lucas Ferreira Mendes",
        socialName: "Lu",
        birthDate: "1996-05-12",
        cpf: "529.982.247-25",
        email: "lucas@paciente.test",
        phoneWhatsapp: "(11) 99123-4567",
        emergencyContactName: "Carla Mendes",
        emergencyContactPhone: "(11) 98888-1111",
        emergencyContactRelation: "Mãe",
        payerIsPatient: false,
        payerName: "Carla Mendes",
        payerCpf: "111.444.777-35",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "190,00",
        defaultModality: "ONLINE",
        telehealthUrl: "https://meet.google.com/lucas-sala",
      },
      store,
    );

    const rawRow = await store.getDoc<PatientDoc>(
      `organizations/${tenantA.organizationId}/patients/${patientId}`,
    );
    expect(rawRow?.cpfEnc?.startsWith("v1:")).toBe(true);
    expect(rawRow?.cpfEnc).not.toContain("52998224725");
    expect(rawRow?.payerCpfEnc?.startsWith("v1:")).toBe(true);
    expect(rawRow?.payerCpfEnc).not.toContain("11144477735");

    expect(
      decryptString(rawRow!.cpfEnc!, {
        organizationId: tenantA.organizationId,
        entityType: "patient_cpf",
        entityId: patientId,
      }),
    ).toBe("52998224725");

    const bySocial = await listPatients(
      tenantA.organizationId,
      { search: "Lu", status: "ACTIVE" },
      store,
    );
    expect(bySocial.some((p) => p.id === patientId)).toBe(true);

    await updatePatient(
      tenantA,
      patientId,
      {
        fullName: "Lucas Ferreira Mendes",
        socialName: "Lucas",
        birthDate: "1996-05-12",
        cpf: "",
        email: "lucas.novo@paciente.test",
        phoneWhatsapp: "(11) 99123-4567",
        emergencyContactName: "Carla Mendes",
        emergencyContactPhone: "(11) 98888-1111",
        emergencyContactRelation: "Mãe",
        payerIsPatient: false,
        payerName: "Carla Mendes",
        payerCpf: "",
        billingMode: "PACKAGE_MONTHLY",
        defaultSessionPriceBrl: "720,00",
        defaultModality: "ONLINE",
        telehealthUrl: "https://meet.google.com/lucas-sala",
      },
      store,
    );

    const detail = await getPatientById(tenantA, patientId, undefined, store);
    expect(detail.cpfMasked).toBe("529.***.***-25");
    expect(detail.payerCpfMasked).toBe("111.***.***-35");
    expect(detail.billingMode).toBe("PACKAGE_MONTHLY");
    expect(detail.defaultSessionPriceCents).toBe(72000);

    await updatePatientStatus(tenantA, patientId, "ARCHIVED", store);
    const archivedDetail = await getPatientById(tenantA, patientId, undefined, store);
    expect(archivedDetail.status).toBe("ARCHIVED");
    expect(archivedDetail.archivedAt).toBeInstanceOf(Date);

    await updatePatientStatus(tenantA, patientId, "ACTIVE", store);
    const restoredDetail = await getPatientById(tenantA, patientId, undefined, store);
    expect(restoredDetail.status).toBe("ACTIVE");
    expect(restoredDetail.archivedAt).toBeNull();

    // Multi-tenant isolation & malformed UUID check
    const listB = await listPatients(tenantB.organizationId, { status: "ALL" }, store);
    expect(listB).toHaveLength(0);

    await expect(getPatientById(tenantB, patientId, undefined, store)).rejects.toThrow(
      PatientNotFoundError,
    );
    await expect(
      getPatientById(tenantA, "not-a-valid-uuid", undefined, store),
    ).rejects.toThrow(PatientNotFoundError);
    await expect(
      updatePatientStatus(tenantB, patientId, "ARCHIVED", store),
    ).rejects.toThrow(PatientNotFoundError);
    await expect(
      createPatientIntakeToken(tenantB, patientId, undefined, store),
    ).rejects.toThrow(PatientNotFoundError);

    expect(() =>
      decryptString(rawRow!.cpfEnc!, {
        organizationId: tenantB.organizationId,
        entityType: "patient_cpf",
        entityId: patientId,
      }),
    ).toThrow(DecryptionError);
  });

  it("handles public LGPD anamnesis token lifecycle: SHA-256 hash storage, atomic single-use consumption, encrypted answers & audit trail", async () => {
    const { id: patientId } = await createPatient(
      tenantA,
      {
        fullName: "Beatriz Almeida",
        socialName: "",
        birthDate: "",
        cpf: "",
        email: "",
        phoneWhatsapp: "(21) 99988-7766",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    const firstToken = await createPatientIntakeToken(tenantA, patientId, undefined, store);
    const secondToken = await createPatientIntakeToken(tenantA, patientId, undefined, store);

    expect((await validatePublicIntakeToken(firstToken.rawToken, store)).state).toBe(
      "expired",
    );

    const storedToken = await store.getDoc<IntakeTokenIndexDoc>(
      `intake_token_index/${sha256Hex(secondToken.rawToken)}`,
    );
    expect(storedToken?.tokenHash).toBe(sha256Hex(secondToken.rawToken));
    expect(storedToken?.tokenHash).not.toBe(secondToken.rawToken);

    const validated = await validatePublicIntakeToken(secondToken.rawToken, store);
    expect(validated.state).toBe("valid");

    expect(
      (await validatePublicIntakeToken("non-existent-random-token-123456", store)).state,
    ).toBe("invalid");

    const sensitiveText = "Crises de pânico recorrentes nos últimos 3 meses.";
    await submitPublicIntake(
      secondToken.rawToken,
      {
        fullName: "Beatriz Almeida Rocha",
        socialName: "Bia",
        birthDate: "1992-08-20",
        cpf: "529.982.247-25",
        email: "bia@paciente.test",
        phoneWhatsapp: "(21) 99988-7766",
        emergencyContactName: "Pedro Rocha",
        emergencyContactPhone: "(21) 98877-6655",
        emergencyContactRelation: "Irmão",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        answers: {
          main_complaint: sensitiveText,
          previous_therapy: "Sim, em 2022.",
          medications: "Nenhuma",
          expectations: "Aprender a lidar com a ansiedade.",
        },
        lgpdConsentAccepted: true,
      },
      { ipAddress: "203.0.113.10", userAgent: "Mozilla/5.0 Test" },
      store,
    );

    expect((await validatePublicIntakeToken(secondToken.rawToken, store)).state).toBe(
      "used",
    );
    await expect(
      submitPublicIntake(
        secondToken.rawToken,
        {
          fullName: "Beatriz Almeida Rocha",
          phoneWhatsapp: "(21) 99988-7766",
          payerIsPatient: true,
          answers: { main_complaint: "Reenvio" },
          lgpdConsentAccepted: true,
        },
        {},
        store,
      ),
    ).rejects.toThrow(IntakeTokenError);

    const rawAnamnesis = await store.getDoc<PatientAnamnesisDoc>(
      `organizations/${tenantA.organizationId}/anamneses/${patientId}`,
    );
    expect(rawAnamnesis?.answersEnc.startsWith("v1:")).toBe(true);
    expect(rawAnamnesis?.answersEnc).not.toContain("pânico");

    expect(() =>
      decryptJson(rawAnamnesis!.answersEnc, {
        organizationId: tenantB.organizationId,
        entityType: "patient_anamnesis",
        entityId: patientId,
      }),
    ).toThrow(DecryptionError);

    const detail = await getPatientById(
      tenantA,
      patientId,
      { auditAnamnesisRead: true },
      store,
    );
    expect(detail.lgpdConsentAt).toBeInstanceOf(Date);
    expect(detail.lgpdConsentVersion).toBe("1.0");
    expect(detail.anamnesis?.answers.main_complaint).toBe(sensitiveText);

    await savePatientAnamnesisByPsychologist(
      tenantA,
      patientId,
      {
        ...detail.anamnesis!.answers,
        psychologist_note: "Encaminhada por clínica geral; boa aliança inicial.",
      },
      store,
    );

    const updated = await getPatientById(tenantA, patientId, undefined, store);
    expect(updated.anamnesis?.answers.psychologist_note).toContain("boa aliança");

    const metrics = await getPatientMetrics(tenantA.organizationId, store);
    expect(metrics.withAnamnesis).toBeGreaterThanOrEqual(1);
    expect(metrics.withLgpdConsent).toBeGreaterThanOrEqual(1);

    const logs = await listRecentAuditLogs(tenantA.organizationId, 30, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("INTAKE_TOKEN_CREATED");
    expect(actions).toContain("INTAKE_SUBMITTED");
    expect(actions).toContain("ANAMNESIS_VIEWED");
    expect(actions).toContain("ANAMNESIS_UPDATED");

    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain("pânico");
    expect(serializedLogs).not.toContain("52998224725");
  });
});
