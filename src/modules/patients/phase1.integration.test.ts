import { beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import type { PublicIntakeDoc } from "@/lib/firebase/types";
import { createUuid } from "@/lib/id";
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

describe("Phase 1 Firebase Spark integration: Patients CRUD, CFP archiving, public LGPD intake & auto-import cleanup", () => {
  let store: MemoryDocumentStore;
  let tenantA: { userId: string; organizationId: string };
  let tenantB: { userId: string; organizationId: string };

  beforeAll(async () => {
    store = new MemoryDocumentStore();

    const userAId = createUuid();
    const orgA = await ensurePersonalOrganizationForUser(
      { userId: userAId, userName: "Dra. Sofia Lima", userEmail: "sofia@phase1.test" },
      store,
    );
    tenantA = { userId: userAId, organizationId: orgA.organizationId };

    const userBId = createUuid();
    const orgB = await ensurePersonalOrganizationForUser(
      { userId: userBId, userName: "Dr. Rafael Torres", userEmail: "rafael@phase1.test" },
      store,
    );
    tenantB = { userId: userBId, organizationId: orgB.organizationId };
  });

  it("supports full patient CRUD, search/filter, payer vs beneficiary CPF masking, CFP archiving & tenant isolation", async () => {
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
  });

  it("handles public LGPD intake lifecycle: single-use submission, auto-import into private collections & cleanup of temporary public doc", async () => {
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

    // Generating a new token deletes the previous unused public token
    expect((await validatePublicIntakeToken(firstToken.rawToken, store)).state).toBe(
      "invalid",
    );

    const validated = await validatePublicIntakeToken(secondToken.rawToken, store);
    expect(validated.state).toBe("valid");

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
      store,
    );

    // Single-use enforcement: replay throws IntakeTokenError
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
        store,
      ),
    ).rejects.toThrow(IntakeTokenError);

    // Opening patient detail automatically imports submission into private org collections and deletes `public_intakes/{token}`!
    const detail = await getPatientById(
      tenantA,
      patientId,
      { auditAnamnesisRead: true },
      store,
    );
    expect(detail.lgpdConsentAt).toBeInstanceOf(Date);
    expect(detail.lgpdConsentVersion).toBe("1.0");
    expect(detail.cpfMasked).toBe("529.***.***-25");
    expect(detail.anamnesis?.answers.main_complaint).toBe(sensitiveText);
    expect(detail.anamnesis?.filledBy).toBe("PATIENT_LINK");

    // Verify temporary public doc was deleted after import!
    const leftoverPublicDoc = await store.getDoc<PublicIntakeDoc>(
      `public_intakes/${secondToken.rawToken}`,
    );
    expect(leftoverPublicDoc).toBeNull();

    // Psychologist complements anamnesis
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
