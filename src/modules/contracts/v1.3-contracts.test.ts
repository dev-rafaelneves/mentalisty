import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import { exportWorkspaceBackup } from "@/modules/organizations/backup";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import {
  createPatient,
  createPatientIntakeToken,
  getPatientById,
  validatePublicIntakeToken,
} from "@/modules/patients/service";
import { renderContractPrintHtml } from "./print-contract";
import {
  auditContractExport,
  ContractLockedError,
  ContractTokenError,
  createTherapeuticContractForPatient,
  listPatientContracts,
  revokePendingContract,
  saveTherapeuticContractTemplate,
  submitPublicContractSignature,
  validatePublicContractToken,
  verifyContractIntegrity,
} from "./service";

describe("v1.3 Fase 1 — Contrato Terapêutico Digital (LGPD + Aceite + SHA-256 + PDF M + Ψ)", () => {
  it("supports custom template, public single-use signing, SHA-256 integrity, auto-reconciliation, chained intake, PDF, backup and clean audit", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v13-contract";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dra. Camila Duarte",
        userEmail: "camila@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    await saveOnboardingAndSettings(
      ctx,
      {
        organizationName: "Consultório Dra. Camila Duarte",
        crpNumber: "06/554433",
        cpf: "",
        cnpj: "",
        phoneWhatsapp: "(11) 98888-0000",
        specialtyApproach: "TCC",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "220,00",
        defaultTelehealthUrl: "https://meet.google.com/camila",
        cancellationPolicyNote: "Aviso mínimo de 24h para remarcação sem custo.",
        pixKey: "camila@consultorio.com",
        pixRecipientName: "Camila Duarte",
        whatsappReminderTemplate: "Olá {paciente}, sessão {data} às {hora}.",
        whatsappBillingTemplate: "Olá {paciente}, valor {valor}.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    // 1. Save custom therapeutic contract template with placeholders
    const customTemplate = `CONTRATO TERAPÊUTICO PERSONALIZADO

Paciente: {paciente}
Profissional: {psicologo} (CRP {crp}) — {consultorio}

CLÁUSULA 1ª — HONORÁRIOS
Valor combinado de {valor_sessao} por sessão de {duracao} ({modalidade}).

CLÁUSULA 2ª — CANCELAMENTO
{politica_cancelamento}

CLÁUSULA 3ª — SIGILO E LGPD
Sigilo profissional garantido pelo Código de Ética do CFP e Lei 13.709/2018.`;

    await saveTherapeuticContractTemplate(ctx, customTemplate, store);

    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Rafael Oliveira",
        socialName: "",
        birthDate: "1991-03-15",
        cpf: "",
        email: "rafael@paciente.test",
        phoneWhatsapp: "(11) 97777-4444",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "240,00",
        defaultModality: "ONLINE",
        telehealthUrl: "",
      },
      store,
    );

    // 2. Generate contract and chain it with an Anamnesis intake link
    const { contract: pendingContract, rawToken } =
      await createTherapeuticContractForPatient(ctx, patientId, undefined, store);

    expect(pendingContract.status).toBe("PENDING_SIGNATURE");
    expect(pendingContract.contractCode).toMatch(/^CTR-/);
    expect(pendingContract.renderedBody).toContain("Rafael Oliveira");
    expect(pendingContract.renderedBody).toContain("CRP 06/554433");
    expect(pendingContract.renderedBody).toMatch(/R\$\s*240,00/);
    expect(pendingContract.renderedBody).toContain("50 minutos");
    expect(pendingContract.renderedBody).toContain("Aviso mínimo de 24h");

    const intake = await createPatientIntakeToken(
      ctx,
      patientId,
      { linkedContractToken: rawToken },
      store,
    );
    const intakeValidation = await validatePublicIntakeToken(
      intake.rawToken,
      store,
    );
    expect(intakeValidation.state).toBe("valid");
    if (intakeValidation.state === "valid") {
      expect(intakeValidation.linkedContractToken).toBe(rawToken);
    }

    // 3. Validate public contract token & sign once (reject invalid CPF first)
    const publicVal = await validatePublicContractToken(rawToken, store);
    expect(publicVal.state).toBe("valid");

    await expect(
      submitPublicContractSignature(
        rawToken,
        {
          signerFullName: "Rafael Oliveira",
          signerCpf: "111.111.111-11",
          acceptedTerms: true,
        },
        store,
      ),
    ).rejects.toThrow();

    const { signedContractSnapshot } = await submitPublicContractSignature(
      rawToken,
      {
        signerFullName: "Rafael Oliveira",
        signerCpf: "529.982.247-25",
        acceptedTerms: true,
      },
      store,
    );
    expect(signedContractSnapshot.status).toBe("SIGNED");
    expect(signedContractSnapshot.contentSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(await verifyContractIntegrity(signedContractSnapshot)).toBe(true);

    // Second submission on the same single-use token must fail
    await expect(
      submitPublicContractSignature(
        rawToken,
        {
          signerFullName: "Rafael Oliveira",
          signerCpf: "529.982.247-25",
          acceptedTerms: true,
        },
        store,
      ),
    ).rejects.toThrow(ContractTokenError);

    // 4. Listing contracts auto-reconciles signed public doc into private tenant collection
    const reconciledList = await listPatientContracts(ctx, patientId, store);
    expect(reconciledList).toHaveLength(1);
    const signedContract = reconciledList[0];
    expect(signedContract.status).toBe("SIGNED");
    expect(signedContract.signerFullName).toBe("Rafael Oliveira");
    expect(signedContract.signerCpfDigits).toBe("52998224725");
    expect(signedContract.publicToken).toBeNull();
    expect(await verifyContractIntegrity(signedContract)).toBe(true);

    // Tampering with renderedBody must fail SHA-256 verification
    expect(
      await verifyContractIntegrity({
        ...signedContract,
        renderedBody: `${signedContract.renderedBody}\nCláusula adulterada`,
      }),
    ).toBe(false);

    // Patient doc was enriched with CPF and LGPD consent timestamp
    const patientDetail = await getPatientById(ctx, patientId, undefined, store);
    expect(patientDetail.hasCpf).toBe(true);
    expect(patientDetail.lgpdConsentAt).not.toBeNull();

    // Cannot revoke an already-SIGNED contract
    await expect(
      revokePendingContract(ctx, signedContract.id, store),
    ).rejects.toThrow(ContractLockedError);

    // 5. Create a second pending contract and revoke it cleanly
    const second = await createTherapeuticContractForPatient(
      ctx,
      patientId,
      undefined,
      store,
    );
    await revokePendingContract(ctx, second.contract.id, store);
    expect((await validatePublicContractToken(second.rawToken, store)).state).toBe(
      "invalid",
    );

    // 6. Editorial M + Ψ PDF HTML contains signature seal, CRP & SHA-256
    const pdfHtml = renderContractPrintHtml(signedContract);
    expect(pdfHtml).toContain("Contrato Terapêutico Digital");
    expect(pdfHtml).toContain("529.982.247-25");
    expect(pdfHtml).toContain(signedContract.contentSha256!);
    expect(pdfHtml).toContain("CRP 06/554433");

    await auditContractExport(ctx, signedContract, store);

    // 7. Backup JSON includes therapeuticContracts and audit logs never leak CPF or body
    const backup = await exportWorkspaceBackup(ctx, undefined, store);
    expect(backup.payload.counts.therapeuticContracts).toBe(2);

    const logs = await listRecentAuditLogs(organizationId, 50, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("CONTRACT_TEMPLATE_UPDATED");
    expect(actions).toContain("CONTRACT_CREATED");
    expect(actions).toContain("CONTRACT_SIGNED");
    expect(actions).toContain("CONTRACT_REVOKED");
    expect(actions).toContain("CONTRACT_EXPORTED");
    expect(JSON.stringify(logs)).not.toContain("52998224725");
    expect(JSON.stringify(logs)).not.toContain("CONTRATO TERAPÊUTICO PERSONALIZADO");
  });
});
