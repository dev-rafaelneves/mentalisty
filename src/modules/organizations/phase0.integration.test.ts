import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { DecryptionError, decryptString } from "@/lib/crypto";
import { seedPlans } from "@/lib/firebase/seed";
import { LocalDocumentStore } from "@/lib/firebase/store";
import type {
  OrganizationSubscriptionDoc,
  PlanDoc,
  PsychologistProfileDoc,
} from "@/lib/firebase/types";
import { ForbiddenTenantError, resolveTenantMembership } from "@/lib/session";
import {
  ensurePersonalOrganizationForUser,
  getWorkspaceProfileData,
  saveOnboardingAndSettings,
} from "./service";

describe("Phase 0 Firebase/Firestore integration: plans, auto-org, onboarding, AES-256-GCM CPF & tenant isolation", () => {
  const testMasterKey = crypto.randomBytes(32).toString("hex");
  let store: LocalDocumentStore;

  beforeAll(async () => {
    process.env.MENTALISTY_BACKEND_MODE = "local";
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    process.env.ENCRYPTION_MASTER_KEY_V1 = testMasterKey;

    store = new LocalDocumentStore(null);
    await seedPlans(store);
  });

  it("seeds default SaaS plans idempotently (beta_free, solo_pro, clinic)", async () => {
    await seedPlans(store);
    const allPlans = await store.listCollection<PlanDoc>("plans");
    const slugs = allPlans.map((p) => p.slug).sort();
    expect(slugs).toEqual(["beta_free", "clinic", "solo_pro"]);
  });

  it("auto-provisions personal organization + beta_free subscription, completes onboarding with encrypted CPF, and enforces strict multi-tenant isolation", async () => {
    const userAId = crypto.randomUUID();
    const provisionedA = await ensurePersonalOrganizationForUser(
      {
        userId: userAId,
        userName: "Dra. Helena Vasconcelos",
        userEmail: "helena@mentalisty.test",
      },
      store,
    );
    expect(provisionedA.created).toBe(true);

    // Idempotent second call returns same org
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
      {
        userId: userAId,
        organizationId: provisionedA.organizationId,
        ipAddress: "127.0.0.1",
        userAgent: "vitest-agent",
      },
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

    // Stored CPF is ciphertext in Firestore and decrypts only with Tenant A AAD
    const rawProfile = await store.getDoc<PsychologistProfileDoc>(
      `psychologist_profiles/${userAId}`,
    );
    expect(rawProfile?.cpfEnc?.startsWith("v1:")).toBe(true);
    expect(rawProfile?.cpfEnc).not.toContain("52998224725");

    const decryptedByA = decryptString(rawProfile!.cpfEnc!, {
      organizationId: provisionedA.organizationId,
      entityType: "psychologist_profile_cpf",
      entityId: rawProfile!.id,
    });
    expect(decryptedByA).toBe("52998224725");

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

    // Tenant B isolation checks
    const userBId = crypto.randomUUID();
    const provisionedB = await ensurePersonalOrganizationForUser(
      {
        userId: userBId,
        userName: "Dr. Carlos Mendes",
        userEmail: "carlos@mentalisty.test",
      },
      store,
    );
    expect(provisionedB.organizationId).not.toBe(provisionedA.organizationId);

    // Tenant B cannot decrypt Tenant A's CPF
    expect(() =>
      decryptString(rawProfile!.cpfEnc!, {
        organizationId: provisionedB.organizationId,
        entityType: "psychologist_profile_cpf",
        entityId: rawProfile!.id,
      }),
    ).toThrow(DecryptionError);

    // Tenant B cannot resolve membership for Tenant A's organization
    await expect(
      resolveTenantMembership(
        {
          userId: userBId,
          userName: "Dr. Carlos Mendes",
          activeOrganizationId: provisionedA.organizationId,
        },
        store,
      ),
    ).rejects.toThrow(ForbiddenTenantError);

    // Tenant B cannot overwrite Tenant A's settings
    await expect(
      saveOnboardingAndSettings(
        {
          userId: userBId,
          organizationId: provisionedA.organizationId,
        },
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
