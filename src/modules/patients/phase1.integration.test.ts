import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { createAuthInstance } from "@/lib/auth";
import { DecryptionError, decryptJson, decryptString, sha256Hex } from "@/lib/crypto";
import { closeDb, createDbBundle, getDb } from "@/lib/db";
import { runMigrations } from "@/lib/db/migrate";
import {
  patientAnamneses,
  patientIntakeTokens,
  patients,
} from "@/lib/db/schema";
import { seedPlans } from "@/lib/db/seed";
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

describe("Phase 1 PostgreSQL (PGlite) integration: Patients CRUD, encrypted CPFs, public LGPD anamnesis & tenant isolation", () => {
  const testMasterKey = crypto.randomBytes(32).toString("hex");
  let tenantA: { userId: string; organizationId: string };
  let tenantB: { userId: string; organizationId: string };

  beforeAll(async () => {
    process.env.DATABASE_URL = "memory://";
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    process.env.ENCRYPTION_MASTER_KEY_V1 = testMasterKey;
    process.env.BETTER_AUTH_SECRET = "test-secret-with-at-least-32-characters-long";
    process.env.BETTER_AUTH_URL = "http://localhost:3000";

    const bundle = createDbBundle("memory://");
    globalThis.__mentalistyDbBundle = bundle;
    await runMigrations(bundle);
    await seedPlans(bundle.db);

    const auth = createAuthInstance();
    const db = getDb();

    const signUpA = await auth.api.signUpEmail({
      body: {
        name: "Dra. Sofia Lima",
        email: "sofia@phase1.test",
        password: "SenhaForte#2026",
      },
    });
    const orgA = await ensurePersonalOrganizationForUser(
      { userId: signUpA.user.id, userName: signUpA.user.name },
      db,
    );
    tenantA = { userId: signUpA.user.id, organizationId: orgA.organizationId };

    const signUpB = await auth.api.signUpEmail({
      body: {
        name: "Dr. Rafael Torres",
        email: "rafael@phase1.test",
        password: "OutraSenha#2026",
      },
    });
    const orgB = await ensurePersonalOrganizationForUser(
      { userId: signUpB.user.id, userName: signUpB.user.name },
      db,
    );
    tenantB = { userId: signUpB.user.id, organizationId: orgB.organizationId };
  });

  afterAll(async () => {
    await closeDb();
  });

  it("supports full patient CRUD, search/filter, encrypted beneficiary/payer CPFs, and CFP-compliant archiving", async () => {
    const db = getDb();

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
      db,
    );

    // Raw DB row must store encrypted CPFs (never plaintext)
    const [rawRow] = await db
      .select()
      .from(patients)
      .where(eq(patients.id, patientId));
    expect(rawRow.cpfEnc?.startsWith("v1:")).toBe(true);
    expect(rawRow.cpfEnc).not.toContain("52998224725");
    expect(rawRow.payerCpfEnc?.startsWith("v1:")).toBe(true);
    expect(rawRow.payerCpfEnc).not.toContain("11144477735");

    // Decrypts properly with Tenant A AAD
    expect(
      decryptString(rawRow.cpfEnc!, {
        organizationId: tenantA.organizationId,
        entityType: "patient_cpf",
        entityId: patientId,
      }),
    ).toBe("52998224725");

    // Search by socialName and fullName
    const bySocial = await listPatients(
      tenantA.organizationId,
      { search: "Lu", status: "ACTIVE" },
      db,
    );
    expect(bySocial.some((p) => p.id === patientId)).toBe(true);

    // Update patient without re-sending CPF preserves existing encrypted CPF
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
      db,
    );

    const detail = await getPatientById(tenantA, patientId, undefined, db);
    expect(detail.cpfMasked).toBe("529.***.***-25");
    expect(detail.payerCpfMasked).toBe("111.***.***-35");
    expect(detail.billingMode).toBe("PACKAGE_MONTHLY");
    expect(detail.defaultSessionPriceCents).toBe(72000);

    // Archive patient (CFP 5-year retention: row remains, archivedAt populated)
    await updatePatientStatus(tenantA, patientId, "ARCHIVED", db);
    const archivedDetail = await getPatientById(tenantA, patientId, undefined, db);
    expect(archivedDetail.status).toBe("ARCHIVED");
    expect(archivedDetail.archivedAt).toBeInstanceOf(Date);

    // Restore back to ACTIVE
    await updatePatientStatus(tenantA, patientId, "ACTIVE", db);
    const restoredDetail = await getPatientById(tenantA, patientId, undefined, db);
    expect(restoredDetail.status).toBe("ACTIVE");
    expect(restoredDetail.archivedAt).toBeNull();

    // Strict Multi-Tenant Isolation: Tenant B cannot access or mutate Tenant A's patient
    const listB = await listPatients(tenantB.organizationId, { status: "ALL" }, db);
    expect(listB).toHaveLength(0);

    await expect(getPatientById(tenantB, patientId, undefined, db)).rejects.toThrow(
      PatientNotFoundError,
    );
    await expect(
      getPatientById(tenantA, "not-a-valid-uuid", undefined, db),
    ).rejects.toThrow(PatientNotFoundError);
    await expect(
      updatePatientStatus(tenantB, patientId, "ARCHIVED", db),
    ).rejects.toThrow(PatientNotFoundError);
    await expect(
      createPatientIntakeToken(tenantB, patientId, undefined, db),
    ).rejects.toThrow(PatientNotFoundError);

    expect(() =>
      decryptString(rawRow.cpfEnc!, {
        organizationId: tenantB.organizationId,
        entityType: "patient_cpf",
        entityId: patientId,
      }),
    ).toThrow(DecryptionError);
  });

  it("handles public LGPD anamnesis token lifecycle: SHA-256 hash storage, single-use consumption, encrypted answers, psychologist edits & audit trail", async () => {
    const db = getDb();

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
      db,
    );

    // Generate first token, then generate second token -> first token must be expired/invalidated
    const firstToken = await createPatientIntakeToken(tenantA, patientId, undefined, db);
    const secondToken = await createPatientIntakeToken(tenantA, patientId, undefined, db);

    expect((await validatePublicIntakeToken(firstToken.rawToken, db)).state).toBe(
      "expired",
    );

    // DB stores only SHA-256 hash, never rawToken
    const [storedToken] = await db
      .select()
      .from(patientIntakeTokens)
      .where(eq(patientIntakeTokens.id, secondToken.tokenId));
    expect(storedToken.tokenHash).toBe(sha256Hex(secondToken.rawToken));
    expect(storedToken.tokenHash).not.toBe(secondToken.rawToken);

    // Validate active token
    const validated = await validatePublicIntakeToken(secondToken.rawToken, db);
    expect(validated.state).toBe("valid");
    if (validated.state === "valid") {
      expect(validated.patientPrefill.fullName).toBe("Beatriz Almeida");
      expect(validated.anamnesisQuestions.length).toBeGreaterThanOrEqual(4);
    }

    // Unknown token returns invalid
    expect((await validatePublicIntakeToken("non-existent-random-token-123456", db)).state).toBe(
      "invalid",
    );

    // Submit public intake with LGPD consent & clinical answers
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
      db,
    );

    // Single-use enforcement: reusing token must fail with USED
    expect((await validatePublicIntakeToken(secondToken.rawToken, db)).state).toBe("used");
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
        db,
      ),
    ).rejects.toThrow(IntakeTokenError);

    // Raw anamnesis row in DB is AES-256-GCM encrypted (no plaintext leak!)
    const [rawAnamnesis] = await db
      .select()
      .from(patientAnamneses)
      .where(eq(patientAnamneses.patientId, patientId));
    expect(rawAnamnesis.answersEnc.startsWith("v1:")).toBe(true);
    expect(rawAnamnesis.answersEnc).not.toContain("pânico");
    expect(rawAnamnesis.filledBy).toBe("PATIENT_LINK");

    // Tenant B cannot decrypt Tenant A's anamnesis
    expect(() =>
      decryptJson(rawAnamnesis.answersEnc, {
        organizationId: tenantB.organizationId,
        entityType: "patient_anamnesis",
        entityId: patientId,
      }),
    ).toThrow(DecryptionError);

    // Tenant A reads patient detail with decrypted anamnesis and LGPD consent metadata
    const detail = await getPatientById(
      tenantA,
      patientId,
      { auditAnamnesisRead: true },
      db,
    );
    expect(detail.lgpdConsentAt).toBeInstanceOf(Date);
    expect(detail.lgpdConsentVersion).toBe("1.0");
    expect(detail.anamnesis?.answers.main_complaint).toBe(sensitiveText);
    expect(detail.anamnesis?.filledBy).toBe("PATIENT_LINK");

    // Psychologist complements anamnesis directly
    await savePatientAnamnesisByPsychologist(
      tenantA,
      patientId,
      {
        ...detail.anamnesis!.answers,
        psychologist_note: "Encaminhada por clínica geral; boa aliança inicial.",
      },
      db,
    );

    const updated = await getPatientById(tenantA, patientId, undefined, db);
    expect(updated.anamnesis?.answers.psychologist_note).toContain("boa aliança");

    // Metrics reflect patient + anamnesis + LGPD consent
    const metrics = await getPatientMetrics(tenantA.organizationId, db);
    expect(metrics.withAnamnesis).toBeGreaterThanOrEqual(1);
    expect(metrics.withLgpdConsent).toBeGreaterThanOrEqual(1);

    // Audit trail recorded all events with zero clinical plaintext in metadata
    const logs = await listRecentAuditLogs(tenantA.organizationId, 30, db);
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
