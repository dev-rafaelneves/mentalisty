import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import type { AuditLogDoc, PublicIntakeDoc } from "@/lib/firebase/types";
import {
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_MS,
} from "@/components/session-security-guard";
import { exportWorkspaceBackup } from "@/modules/organizations/backup";
import {
  decryptWorkspaceBackup,
  encryptWorkspaceBackup,
} from "@/modules/organizations/backup-crypto";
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
  isMinorFromBirthDate,
  publicIntakeSubmissionSchema,
} from "@/modules/patients/validators";

const ROOT = process.cwd();

describe("v1.5 Fase 2 — Timeout de Inatividade, Verificação de E-mail, Minimização PII, Menores & Backup AES-256-GCM", () => {
  it("configures 30-min inactivity timeout (28-min warning) and email-verification gates across Backup and all 3 public link generators", () => {
    expect(INACTIVITY_TIMEOUT_MS).toBe(30 * 60 * 1000);
    expect(INACTIVITY_WARNING_MS).toBe(28 * 60 * 1000);

    const shell = readFileSync(
      resolve(ROOT, "src/components/dashboard-shell.tsx"),
      "utf-8",
    );
    expect(shell).toContain("SessionSecurityGuard");

    const signIn = readFileSync(
      resolve(ROOT, "src/app/(auth)/entrar/page.tsx"),
      "utf-8",
    );
    expect(signIn).toContain("inatividade");

    for (const rel of [
      "src/components/backup-panel.tsx",
      "src/components/patient-detail-tabs.tsx",
      "src/components/contracts/patient-contracts-section.tsx",
      "src/components/assessments/patient-assessments-panel.tsx",
    ]) {
      const src = readFileSync(resolve(ROOT, rel), "utf-8");
      expect(src, `${rel} should enforce emailVerified`).toContain(
        "emailVerified",
      );
    }
  });

  it("minimizes PII in public_intakes/{token} (LGPD Art. 6º III) and preserves existing fields on merge", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v15-p2-min";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Helena Castro",
        userEmail: "helena@mentalisty.test",
        emailVerified: true,
      },
      store,
    );

    const { id: patientId } = await createPatient(
      { userId, organizationId },
      {
        fullName: "Beatriz Ferreira Lima",
        socialName: "Bia",
        birthDate: "1994-06-15",
        cpf: "52998224725",
        email: "bia.privado@example.com",
        phoneWhatsapp: "11988887777",
        emergencyContactName: "Carlos Ferreira",
        emergencyContactPhone: "11977776666",
        emergencyContactRelation: "Irmão",
        payerIsPatient: false,
        payerName: "Roberto Lima",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "180,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    const { rawToken } = await createPatientIntakeToken(
      { userId, organizationId },
      patientId,
      {},
      store,
    );

    const pubDoc = await store.getDoc<PublicIntakeDoc>(
      `public_intakes/${rawToken}`,
    );
    expect(pubDoc).toBeTruthy();
    expect(pubDoc?.patientPrefill.displayFirstName).toBe("Bia");
    // Must NEVER leak existing PII in unauthenticated document
    expect(pubDoc?.patientPrefill.fullName).toBe("");
    expect(pubDoc?.patientPrefill.email).toBe("");
    expect(pubDoc?.patientPrefill.phoneWhatsapp).toBe("");
    expect(pubDoc?.patientPrefill.birthDate).toBe("");
    expect(pubDoc?.patientPrefill.emergencyContactName).toBe("");
    expect(pubDoc?.patientPrefill.emergencyContactPhone).toBe("");
    expect(pubDoc?.patientPrefill.payerName).toBe("");

    // Submit with optional fields empty -> existing saved email/emergency contact preserved
    const parsed = publicIntakeSubmissionSchema.parse({
      fullName: "Beatriz Ferreira Lima",
      socialName: "",
      birthDate: "1994-06-15",
      cpf: "",
      email: "",
      phoneWhatsapp: "11988887777",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      payerIsPatient: false,
      payerName: "Roberto Lima",
      payerCpf: "",
      answers: {
        main_complaint: "Ansiedade no trabalho.",
        q_historico: "Não.",
        q_medicacao: "Nenhuma.",
        q_expectativas: "Desenvolver estratégias de regulação emocional.",
      },
      lgpdConsentAccepted: true,
    });

    await submitPublicIntake(rawToken, parsed, store);
    const detail = await getPatientById(
      { userId, organizationId },
      patientId,
      {},
      store,
    );
    expect(detail.email).toBe("bia.privado@example.com");
    expect(detail.emergencyContactName).toBe("Carlos Ferreira");
    expect(detail.hasCpf).toBe(true);
  });

  it("enforces mandatory Legal Guardian consent for minors < 18 years old (LGPD Art. 14 & CFP Art. 8º)", async () => {
    const refDate = new Date("2026-12-28T12:00:00Z");
    expect(isMinorFromBirthDate("2009-01-01", refDate)).toBe(true);
    expect(isMinorFromBirthDate("2008-12-29", refDate)).toBe(true);
    expect(isMinorFromBirthDate("2008-12-28", refDate)).toBe(false);
    expect(isMinorFromBirthDate("1990-05-10", refDate)).toBe(false);
    expect(isMinorFromBirthDate("", refDate)).toBe(false);

    // Rejects minor without legal guardian fields + consent
    const rejectedMinor = publicIntakeSubmissionSchema.safeParse({
      fullName: "Lucas Menor",
      birthDate: "2012-03-10",
      phoneWhatsapp: "11999990000",
      payerIsPatient: true,
      answers: { main_complaint: "Dificuldades escolares" },
      lgpdConsentAccepted: true,
    });
    expect(rejectedMinor.success).toBe(false);

    // Accepts minor with complete legal guardian consent and persists securely
    const store = new MemoryDocumentStore();
    const userId = "uid-v15-p2-minor";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Sofia Mendes",
        userEmail: "sofia@mentalisty.test",
        emailVerified: true,
      },
      store,
    );

    const { id: patientId } = await createPatient(
      { userId, organizationId },
      {
        fullName: "Lucas Menor",
        phoneWhatsapp: "11999990000",
        payerIsPatient: false,
        payerName: "Mariana Mãe",
        billingMode: "PER_SESSION",
        defaultModality: "IN_PERSON",
      },
      store,
    );

    const { rawToken } = await createPatientIntakeToken(
      { userId, organizationId },
      patientId,
      {},
      store,
    );

    const validMinor = publicIntakeSubmissionSchema.parse({
      fullName: "Lucas Menor",
      birthDate: "2012-03-10",
      phoneWhatsapp: "11999990000",
      payerIsPatient: false,
      payerName: "Mariana Mãe",
      legalGuardianName: "Mariana Silva Souza",
      legalGuardianRelation: "Mãe",
      legalGuardianCpf: "52998224725",
      legalGuardianConsentAccepted: true,
      answers: {
        main_complaint: "Apoio emocional na adolescência.",
        q_historico: "Não.",
        q_medicacao: "Não.",
        q_expectativas: "Melhorar autoestima.",
      },
      lgpdConsentAccepted: true,
    });

    await submitPublicIntake(rawToken, validMinor, store);
    await getPatientById({ userId, organizationId }, patientId, {}, store);

    const savedPatient = await store.getDoc<{
      legalGuardian?: {
        fullName: string;
        relation: string;
        cpfDigits: string | null;
        consentAccepted: boolean;
      } | null;
    }>(`organizations/${organizationId}/patients/${patientId}`);

    expect(savedPatient?.legalGuardian?.fullName).toBe("Mariana Silva Souza");
    expect(savedPatient?.legalGuardian?.relation).toBe("Mãe");
    expect(savedPatient?.legalGuardian?.consentAccepted).toBe(true);

    // Ensure audit log recorded consent flag without leaking guardian CPF
    const logs = await store.listCollection<AuditLogDoc>(
      `organizations/${organizationId}/audit_logs`,
    );
    const intakeLog = logs.find((l) => l.action === "INTAKE_SUBMITTED");
    expect(intakeLog?.metadata?.hasLegalGuardianConsent).toBe(true);
    expect(JSON.stringify(intakeLog)).not.toContain("52998224725");
  });

  it("encrypts and decrypts workspace backup using native Web Crypto AES-256-GCM + PBKDF2-SHA256 and detects tampering", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v15-p2-crypto";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dr. Rafael Neves",
        userEmail: "rafael@mentalisty.test",
        emailVerified: true,
      },
      store,
    );

    await saveOnboardingAndSettings(
      { userId, organizationId },
      {
        organizationName: "Consultório Sigiloso",
        crpNumber: "06/987654",
        cpf: "52998224725",
        cnpj: "",
        phoneWhatsapp: "11987654321",
        specialtyApproach: "TCC",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "200,00",
        defaultTelehealthUrl: "https://meet.google.com/sigilo-abc",
        cancellationPolicyNote: "24h",
        pixKey: "rafael@mentalisty.test",
        pixRecipientName: "Rafael Neves",
        whatsappReminderTemplate: "Olá {paciente}, lembrete de sessão.",
        whatsappBillingTemplate: "Olá {paciente}, cobrança via Pix.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    await createPatient(
      { userId, organizationId },
      {
        fullName: "Paciente Ultra Confidencial",
        cpf: "11144477735",
        phoneWhatsapp: "11912345678",
        payerIsPatient: true,
        billingMode: "PER_SESSION",
        defaultModality: "ONLINE",
      },
      store,
    );

    const envelope = await exportWorkspaceBackup(
      { userId, organizationId },
      { includePrivateNotes: true },
      store,
    );

    // Reject weak passphrase (< 10 chars)
    await expect(
      encryptWorkspaceBackup(envelope, "curta123"),
    ).rejects.toThrow(/10 caracteres/);

    const passphrase = "FraseSecreta#Clinica2027!";
    const encrypted = await encryptWorkspaceBackup(envelope, passphrase);

    expect(encrypted.format).toBe("mentalisty-backup-encrypted-v1");
    expect(encrypted.algorithm).toBe("AES-256-GCM");
    expect(encrypted.kdf).toBe("PBKDF2-SHA256");
    expect(encrypted.iterations).toBe(250_000);

    // Ciphertext envelope must NEVER leak patient name or CPF in plaintext
    const serializedEncrypted = JSON.stringify(encrypted);
    expect(serializedEncrypted).not.toContain("Paciente Ultra Confidencial");
    expect(serializedEncrypted).not.toContain("11144477735");

    // Decrypt succeeds with correct passphrase & validates SHA-256 integrity
    const decrypted = await decryptWorkspaceBackup(encrypted, passphrase);
    expect(decrypted.integrityValid).toBe(true);
    expect(decrypted.envelope.payload.data.patients[0]?.fullName).toBe(
      "Paciente Ultra Confidencial",
    );

    // Rejects wrong passphrase
    await expect(
      decryptWorkspaceBackup(encrypted, "SenhaErrada#2027!"),
    ).rejects.toThrow(/Senha incorreta/);

    // Rejects tampered ciphertext (GCM auth tag failure)
    const tampered = {
      ...encrypted,
      ciphertextBase64:
        encrypted.ciphertextBase64.slice(0, -4) +
        (encrypted.ciphertextBase64.endsWith("AAAA") ? "BBBB" : "AAAA"),
    };
    await expect(
      decryptWorkspaceBackup(tampered, passphrase),
    ).rejects.toThrow(/corrompido|incorreta/);
  });
});
