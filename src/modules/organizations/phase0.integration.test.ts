import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { DecryptionError, decryptString } from "@/lib/crypto";
import { closeDb, createDbBundle, getDb } from "@/lib/db";
import { runMigrations } from "@/lib/db/migrate";
import {
  organizationSubscriptions,
  plans,
  psychologistProfiles,
  session as authSessionTable,
  user,
} from "@/lib/db/schema";
import { seedPlans } from "@/lib/db/seed";
import { ForbiddenTenantError, resolveTenantMembership } from "@/lib/session";
import { createAuthInstance } from "@/lib/auth";
import {
  ensurePersonalOrganizationForUser,
  getWorkspaceProfileData,
  saveOnboardingAndSettings,
} from "./service";

describe("Phase 0 PostgreSQL (PGlite) integration: migrations, auth, onboarding, encryption & tenant isolation", () => {
  const testMasterKey = crypto.randomBytes(32).toString("hex");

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
  });

  afterAll(async () => {
    await closeDb();
  });

  it("seeds default SaaS plans idempotently (beta_free, solo_pro, clinic)", async () => {
    const db = getDb();
    await seedPlans(db);
    const allPlans = await db.select().from(plans);
    const slugs = allPlans.map((p) => p.slug).sort();
    expect(slugs).toEqual(["beta_free", "clinic", "solo_pro"]);
  });

  it("signs up via Better Auth, auto-provisions personal organization + beta_free subscription, completes onboarding with encrypted CPF, and enforces tenant isolation", async () => {
    const auth = createAuthInstance();
    const db = getDb();

    // 1. Sign up Psychologist A via Better Auth API
    const signUpA = await auth.api.signUpEmail({
      body: {
        name: "Dra. Helena Vasconcelos",
        email: "helena@mentalisty.test",
        password: "SenhaForte#2026",
      },
    });

    expect(signUpA.user.email).toBe("helena@mentalisty.test");

    // 2. Verify personal organization & beta_free subscription were auto-provisioned
    const ensuredA = await ensurePersonalOrganizationForUser(
      { userId: signUpA.user.id, userName: signUpA.user.name },
      db,
    );
    expect(ensuredA.created).toBe(false); // Already created by databaseHooks.user.create.after

    const [subA] = await db
      .select()
      .from(organizationSubscriptions)
      .where(eq(organizationSubscriptions.organizationId, ensuredA.organizationId));
    expect(subA?.status).toBe("BETA_FREE");

    // 3. Complete professional onboarding with CPF (encrypted at rest via AES-256-GCM)
    await saveOnboardingAndSettings(
      {
        userId: signUpA.user.id,
        organizationId: ensuredA.organizationId,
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
      db,
    );

    // 4. Verify stored CPF is ciphertext in DB and decrypts only with Tenant A AAD
    const [rawProfile] = await db
      .select()
      .from(psychologistProfiles)
      .where(eq(psychologistProfiles.userId, signUpA.user.id));

    expect(rawProfile.cpfEnc).toBeTruthy();
    expect(rawProfile.cpfEnc).not.toContain("52998224725");
    expect(rawProfile.cpfEnc?.startsWith("v1:")).toBe(true);

    const decryptedByA = decryptString(rawProfile.cpfEnc!, {
      organizationId: ensuredA.organizationId,
      entityType: "psychologist_profile_cpf",
      entityId: rawProfile.id,
    });
    expect(decryptedByA).toBe("52998224725");

    // 5. Verify workspace overview returns masked CPF & completed onboarding
    const overviewA = await getWorkspaceProfileData(
      { userId: signUpA.user.id, organizationId: ensuredA.organizationId },
      db,
    );
    expect(overviewA.profile?.crpNumber).toBe("06/123456");
    expect(overviewA.profile?.cpfMasked).toBe("529.***.***-25");
    expect(overviewA.settings.defaultSessionPriceCents).toBe(22000);
    expect(overviewA.settings.onboardingCompletedAt).toBeInstanceOf(Date);

    // 6. Verify audit logs recorded WORKSPACE_PROVISIONED & ONBOARDING_COMPLETED
    const logsA = await listRecentAuditLogs(ensuredA.organizationId, 10, db);
    const actionsA = logsA.map((l) => l.action);
    expect(actionsA).toContain("WORKSPACE_PROVISIONED");
    expect(actionsA).toContain("ONBOARDING_COMPLETED");

    // 7. Create Tenant B and prove strict multi-tenant isolation
    const signUpB = await auth.api.signUpEmail({
      body: {
        name: "Dr. Carlos Mendes",
        email: "carlos@mentalisty.test",
        password: "OutraSenha#2026",
      },
    });

    const ensuredB = await ensurePersonalOrganizationForUser(
      { userId: signUpB.user.id, userName: signUpB.user.name },
      db,
    );
    expect(ensuredB.organizationId).not.toBe(ensuredA.organizationId);

    // Tenant B cannot decrypt Tenant A's encrypted CPF
    expect(() =>
      decryptString(rawProfile.cpfEnc!, {
        organizationId: ensuredB.organizationId,
        entityType: "psychologist_profile_cpf",
        entityId: rawProfile.id,
      }),
    ).toThrow(DecryptionError);

    // Tenant B cannot resolve membership for Tenant A's organization
    const [sessionB] = await db
      .select()
      .from(authSessionTable)
      .where(eq(authSessionTable.userId, signUpB.user.id))
      .limit(1);

    await expect(
      resolveTenantMembership(
        {
          userId: signUpB.user.id,
          userName: signUpB.user.name,
          sessionId: sessionB.id,
          activeOrganizationId: ensuredA.organizationId,
        },
        db,
      ),
    ).rejects.toThrow(ForbiddenTenantError);

    // Tenant B cannot update Tenant A's settings
    await expect(
      saveOnboardingAndSettings(
        {
          userId: signUpB.user.id,
          organizationId: ensuredA.organizationId,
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
        db,
      ),
    ).rejects.toThrow("Acesso negado");

    // Tenant B's audit logs do not include Tenant A's logs
    const logsB = await listRecentAuditLogs(ensuredB.organizationId, 10, db);
    expect(logsB.every((l) => l.action !== "ONBOARDING_COMPLETED")).toBe(true);

    // Verify user rows exist properly
    const usersCount = await db.select().from(user);
    expect(usersCount.length).toBe(2);
  });
});
