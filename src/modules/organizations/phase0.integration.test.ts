import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import type { OrganizationSubscriptionDoc } from "@/lib/firebase/types";
import { createUuid } from "@/lib/id";
import {
  ensurePersonalOrganizationForUser,
  getWorkspaceProfileData,
  saveOnboardingAndSettings,
} from "./service";

describe("Phase 0 Firebase Spark integration: auto-org, onboarding, masked CPF & multi-tenant isolation", () => {
  it("auto-provisions personal organization + beta_free plan, completes onboarding, and blocks cross-tenant writes", async () => {
    const store = new MemoryDocumentStore();
    const userAId = createUuid();

    const provisionedA = await ensurePersonalOrganizationForUser(
      {
        userId: userAId,
        userName: "Dra. Helena Vasconcelos",
        userEmail: "helena@mentalisty.test",
      },
      store,
    );
    expect(provisionedA.created).toBe(true);

    // Idempotent second call
    const ensuredAgain = await ensurePersonalOrganizationForUser(
      { userId: userAId, userName: "Dra. Helena Vasconcelos" },
      store,
    );
    expect(ensuredAgain.created).toBe(false);
    expect(ensuredAgain.organizationId).toBe(provisionedA.organizationId);

    const subA = await store.getDoc<OrganizationSubscriptionDoc>(
      `organizations/${provisionedA.organizationId}/subscription/current`,
    );
    expect(subA?.status).toBe("BETA_FREE");

    await saveOnboardingAndSettings(
      { userId: userAId, organizationId: provisionedA.organizationId },
      {
        organizationName: "Consultório Helena Vasconcelos",
        crpNumber: "06/123456",
        cpf: "529.982.247-25",
        cnpj: "",
        phoneWhatsapp: "(11) 99999-8888",
        specialtyApproach: "TCC",
        defaultSessionDurationMin: 50,
        defaultSessionPriceBrl: "220,00",
        defaultTelehealthUrl: "https://meet.google.com/abc-defg-hij",
        cancellationPolicyNote: "Aviso com 24h de antecedência.",
        pixKey: "helena@consultorio.com.br",
        pixRecipientName: "Helena Vasconcelos",
        whatsappReminderTemplate: "Olá {paciente}, sessão dia {data} às {hora}.",
        whatsappBillingTemplate: "Olá {paciente}, valor {valor}, Pix {pix}.",
      },
      { markOnboardingCompleted: true },
      store,
    );

    const overviewA = await getWorkspaceProfileData(
      { userId: userAId, organizationId: provisionedA.organizationId },
      store,
    );
    expect(overviewA.profile?.crpNumber).toBe("06/123456");
    expect(overviewA.profile?.cpfMasked).toBe("529.***.***-25");
    expect(overviewA.settings.defaultSessionPriceCents).toBe(22000);
    expect(overviewA.settings.onboardingCompletedAt).toBeInstanceOf(Date);

    const logsA = await listRecentAuditLogs(provisionedA.organizationId, 10, store);
    const actionsA = logsA.map((l) => l.action);
    expect(actionsA).toContain("WORKSPACE_PROVISIONED");
    expect(actionsA).toContain("ONBOARDING_COMPLETED");

    // Tenant B cannot overwrite Tenant A's workspace settings
    const userBId = createUuid();
    const provisionedB = await ensurePersonalOrganizationForUser(
      {
        userId: userBId,
        userName: "Dr. Carlos Mendes",
        userEmail: "carlos@mentalisty.test",
      },
      store,
    );
    expect(provisionedB.organizationId).not.toBe(provisionedA.organizationId);

    await expect(
      saveOnboardingAndSettings(
        { userId: userBId, organizationId: provisionedA.organizationId },
        {
          organizationName: "Tentativa Invasão",
          crpNumber: "06/999999",
          cpf: "",
          cnpj: "",
          phoneWhatsapp: "11988887777",
          specialtyApproach: "",
          defaultSessionDurationMin: 50,
          defaultSessionPriceBrl: "100,00",
          defaultTelehealthUrl: "",
          cancellationPolicyNote: "",
          pixKey: "",
          pixRecipientName: "",
          whatsappReminderTemplate: "Olá {paciente}, lembrete.",
          whatsappBillingTemplate: "Olá {paciente}, cobrança.",
        },
        undefined,
        store,
      ),
    ).rejects.toThrow("Acesso negado");

    const logsB = await listRecentAuditLogs(provisionedB.organizationId, 10, store);
    expect(logsB.every((l) => l.action !== "ONBOARDING_COMPLETED")).toBe(true);
  });
});
