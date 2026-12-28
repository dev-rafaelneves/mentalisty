import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import type { AuditLogDoc, UserDoc } from "@/lib/firebase/types";
import {
  getLegalOperatorInfo,
  LEGAL_DOCUMENTS_VERSION,
} from "./legal-operator";
import {
  formatCnpj,
  isValidCnpj,
  maskCnpjInput,
  onboardingSchema,
} from "./validators";
import {
  ensurePersonalOrganizationForUser,
  getWorkspaceProfileData,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import { renderReceiptPrintHtml } from "@/modules/finance/print-documents";

const ROOT = process.cwd();

describe("v1.5 Fase 3 — Governança Legal 2026/2027, DPA no Cadastro, CNPJ Alfanumérico (IN RFB 2.229/2024) & CNPJ Técnico / PFAE (LC 214/2025)", () => {
  it("validates, formats, and masks both legacy numeric CNPJs and 2026 Alphanumeric CNPJs (IN RFB nº 2.229/2024)", () => {
    // Official Receita Federal alphanumeric CNPJ reference example
    expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true);
    expect(isValidCnpj("12abc34501de35")).toBe(true);
    expect(isValidCnpj("12.ABC.345/01DE-36")).toBe(false); // wrong DV

    // Legacy numeric CNPJ (Receita Federal valid test number)
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
    expect(isValidCnpj("11.111.111/1111-11")).toBe(false);

    // Format & input mask
    expect(formatCnpj("12abc34501de35")).toBe("12.ABC.345/01DE-35");
    expect(maskCnpjInput("12abc34501de35")).toBe("12.ABC.345/01DE-35");
    // Last 2 check-digit positions strip letters automatically
    expect(maskCnpjInput("12ABC34501DEAB")).toBe("12.ABC.345/01DE");

    // Onboarding Zod schema accepts valid alphanumeric CNPJ + PF_PFAE and rejects invalid CNPJ
    const ok = onboardingSchema.safeParse({
      organizationName: "Consultório 2027",
      crpNumber: "06/123456",
      taxRegime: "PF_PFAE",
      cpf: "52998224725",
      cnpj: "12.ABC.345/01DE-35",
      phoneWhatsapp: "11999998888",
      defaultSessionDurationMin: 50,
      defaultSessionPriceBrl: "200,00",
      defaultTelehealthUrl: "https://meet.google.com/abc-defg-hij",
      whatsappReminderTemplate: "Olá {paciente}, lembrete de sessão.",
      whatsappBillingTemplate: "Olá {paciente}, cobrança Pix.",
    });
    expect(ok.success).toBe(true);

    const bad = onboardingSchema.safeParse({
      organizationName: "Consultório 2027",
      crpNumber: "06/123456",
      taxRegime: "PJ",
      cnpj: "12.ABC.345/01DE-99",
      phoneWhatsapp: "11999998888",
      defaultSessionDurationMin: 50,
      defaultSessionPriceBrl: "200,00",
      whatsappReminderTemplate: "Olá {paciente}, lembrete de sessão.",
      whatsappBillingTemplate: "Olá {paciente}, cobrança Pix.",
    });
    expect(bad.success).toBe(false);
  });

  it("persists explicit Terms, Privacy, and DPA acceptance at signup and supports PF_PFAE + Alphanumeric CNPJ in profile & fiscal PDFs", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v15-p3-legal";
    const acceptedAt = "2026-12-28T15:00:00.000Z";

    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Camila Duarte",
        userEmail: "camila@mentalisty.test",
        emailVerified: true,
        legalConsent: {
          acceptedAt,
          termsVersion: LEGAL_DOCUMENTS_VERSION.terms,
          privacyVersion: LEGAL_DOCUMENTS_VERSION.privacy,
          dpaVersion: LEGAL_DOCUMENTS_VERSION.dpa,
        },
      },
      store,
    );

    const userDoc = await store.getDoc<UserDoc>(`users/${userId}`);
    expect(userDoc?.termsAcceptedAt).toBe(acceptedAt);
    expect(userDoc?.termsVersion).toBe(LEGAL_DOCUMENTS_VERSION.terms);
    expect(userDoc?.privacyVersion).toBe(LEGAL_DOCUMENTS_VERSION.privacy);
    expect(userDoc?.dpaVersion).toBe(LEGAL_DOCUMENTS_VERSION.dpa);

    const logs = await store.listCollection<AuditLogDoc>(
      `organizations/${organizationId}/audit_logs`,
    );
    const provisionLog = logs.find((l) => l.action === "WORKSPACE_PROVISIONED");
    expect(provisionLog?.metadata?.legalDpaVersion).toBe(
      LEGAL_DOCUMENTS_VERSION.dpa,
    );

    await saveOnboardingAndSettings(
      { userId, organizationId },
      {
        organizationName: "Consultório Dra. Camila Duarte",
        crpNumber: "06/554433",
        taxRegime: "PF_PFAE",
        cpf: "52998224725",
        cnpj: "12abc34501de35",
        phoneWhatsapp: "11988887777",
        specialtyApproach: "TCC",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "220,00",
        defaultTelehealthUrl: "https://meet.google.com/camila-2027",
        cancellationPolicyNote: "24h",
        pixKey: "camila@mentalisty.test",
        pixRecipientName: "Camila Duarte",
        whatsappReminderTemplate: "Olá {paciente}, lembrete de sessão.",
        whatsappBillingTemplate: "Olá {paciente}, cobrança Pix.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    const workspace = await getWorkspaceProfileData(
      { userId, organizationId },
      store,
    );
    expect(workspace.profile?.taxRegime).toBe("PF_PFAE");
    expect(workspace.profile?.cnpj).toBe("12.ABC.345/01DE-35");

    // Receipt PDF displays both CPF and CNPJ Técnico (PFAE) + LC 214/2025 note
    const receiptHtml = renderReceiptPrintHtml({
      receiptCode: "REC-20270001",
      issuedAt: "2027-03-05T12:00:00.000Z",
      organizationName: "Consultório Dra. Camila Duarte",
      psychologistName: "Dra. Camila Duarte",
      psychologistCrp: "06/554433",
      psychologistTaxRegime: "PF_PFAE",
      psychologistCpfFormatted: "529.982.247-25",
      psychologistCnpj: "12.ABC.345/01DE-35",
      payerName: "Paciente Exemplo",
      payerCpfFormatted: "111.444.777-35",
      beneficiaryName: "Paciente Exemplo",
      beneficiaryCpfFormatted: "111.444.777-35",
      payerDiffersFromBeneficiary: false,
      description: "Sessão de psicoterapia",
      amountCents: 22000,
      paidDate: "2027-03-05",
      paymentMethodLabel: "Pix",
    });

    expect(receiptHtml).toContain("529.982.247-25");
    expect(receiptHtml).toContain("CNPJ Técnico (PFAE)");
    expect(receiptHtml).toContain("12.ABC.345/01DE-35");
    expect(receiptHtml).toContain("413-8");
  });

  it("exposes configurable legal operator/DPO metadata and full 2026–2027 disclosures in /privacidade, /termos, and /cadastro", () => {
    const op = getLegalOperatorInfo();
    expect(op.anpdIncidentNotificationBusinessDays).toBe(3);
    expect(op.dataSubjectResponseDays).toBe(15);
    expect(op.dpoEmail).toContain("@");
    expect(op.supportEmail).toContain("@");

    const privacy = readFileSync(
      resolve(ROOT, "src/app/(public)/privacidade/page.tsx"),
      "utf-8",
    ).replace(/\s+/g, " ");
    const terms = readFileSync(
      resolve(ROOT, "src/app/(public)/termos/page.tsx"),
      "utf-8",
    ).replace(/\s+/g, " ");
    const signup = readFileSync(
      resolve(ROOT, "src/app/(auth)/cadastro/page.tsx"),
      "utf-8",
    ).replace(/\s+/g, " ");

    // LGPD Art. 41 DPO, ANPD 15/2024 (3 business days), ANPD 18/2024, DPA, CFP 09/2024, Art. 14 minors, Marco Civil
    expect(privacy).toContain("Resolução CD/ANPD nº 18/2024");
    expect(privacy).toContain("Res. CD/ANPD nº 15/2024");
    expect(privacy).toContain("Acordo de Processamento de Dados");
    expect(privacy).toContain("nº 09/2024");
    expect(privacy).toContain("Art. 14 LGPD");
    expect(privacy).toContain("não utiliza cookies de publicidade");
    expect(privacy).toContain("AES-256-GCM");
    expect(privacy).toContain("LC nº 214/2025");

    expect(terms).toContain("Resolução CFP nº 09/2024");
    expect(terms).toContain("CNPJ Alfanumérico");
    expect(terms).toContain("CNPJ Técnico / PFAE");
    expect(terms).toContain("Marco Civil da Internet");
    expect(terms).toContain("Decreto nº 7.962/2013");

    expect(signup).toContain('id="legalAccepted"');
    expect(signup).toContain("Acordo de Processamento de Dados — DPA");
    expect(signup).toContain("legalConsent");
  });
});
