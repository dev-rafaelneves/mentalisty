import crypto from "node:crypto";
import { auditLog } from "@/lib/audit";
import { decryptString, encryptString } from "@/lib/crypto";
import { seedPlans } from "@/lib/firebase/seed";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import {
  DEFAULT_ANAMNESIS_SCHEMA,
  DEFAULT_BILLING_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  type OrganizationDoc,
  type OrganizationMemberDoc,
  type OrganizationSettingsDoc,
  type OrganizationSubscriptionDoc,
  type PlanDoc,
  type PsychologistProfileDoc,
  type UserDoc,
} from "@/lib/firebase/types";
import {
  formatCpf,
  normalizeDigits,
  type OnboardingInput,
  parseBrlToCents,
} from "@/lib/validators";

function slugifyWorkspace(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "consultorio"}-${suffix}`;
}

export async function ensurePersonalOrganizationForUser(
  params: {
    userId: string;
    userName: string;
    userEmail?: string;
    emailVerified?: boolean;
  },
  store: MentalistyStore = getStore(),
): Promise<{ organizationId: string; created: boolean }> {
  const now = new Date().toISOString();
  const existingUser = await store.getDoc<UserDoc>(`users/${params.userId}`);

  if (existingUser?.activeOrganizationId) {
    const existingOrg = await store.getDoc<OrganizationDoc>(
      `organizations/${existingUser.activeOrganizationId}`,
    );
    if (existingOrg) {
      await ensureOrganizationDefaults(existingOrg.id, store);
      return { organizationId: existingOrg.id, created: false };
    }
  }

  const orgId = crypto.randomUUID();
  const workspaceName = params.userName.trim()
    ? `Consultório ${params.userName.trim()}`
    : "Meu Consultório";

  await store.setDoc<OrganizationDoc>(`organizations/${orgId}`, {
    id: orgId,
    name: workspaceName,
    slug: slugifyWorkspace(params.userName || "consultorio"),
    createdAt: now,
    updatedAt: now,
  });

  await store.setDoc<OrganizationMemberDoc>(
    `organizations/${orgId}/members/${params.userId}`,
    {
      userId: params.userId,
      organizationId: orgId,
      role: "owner",
      createdAt: now,
    },
  );

  await store.setDoc<UserDoc>(`users/${params.userId}`, {
    id: params.userId,
    name: params.userName || existingUser?.name || "Psicólogo(a)",
    email: params.userEmail || existingUser?.email || "",
    emailVerified:
      params.emailVerified ?? existingUser?.emailVerified ?? false,
    twoFactorEnabled: existingUser?.twoFactorEnabled ?? false,
    activeOrganizationId: orgId,
    localPasswordHash: existingUser?.localPasswordHash ?? null,
    createdAt: existingUser?.createdAt ?? now,
    updatedAt: now,
  });

  await ensureOrganizationDefaults(orgId, store);

  await auditLog(
    {
      organizationId: orgId,
      actorUserId: params.userId,
      action: "WORKSPACE_PROVISIONED",
      resourceType: "organization",
      resourceId: orgId,
      metadata: { planSlug: "beta_free", initialMode: "solo" },
    },
    store,
  );

  return { organizationId: orgId, created: true };
}

async function ensureOrganizationDefaults(
  organizationId: string,
  store: MentalistyStore,
): Promise<void> {
  const now = new Date().toISOString();

  const existingSettings = await store.getDoc<OrganizationSettingsDoc>(
    `organizations/${organizationId}/settings/default`,
  );
  if (!existingSettings) {
    await store.setDoc<OrganizationSettingsDoc>(
      `organizations/${organizationId}/settings/default`,
      {
        organizationId,
        timezone: "America/Sao_Paulo",
        defaultSessionDurationMin: 50,
        defaultSessionPriceCents: 15000,
        defaultTelehealthUrl: null,
        cancellationPolicyNote: null,
        pixKey: null,
        pixRecipientName: null,
        whatsappReminderTemplate: DEFAULT_REMINDER_TEMPLATE,
        whatsappBillingTemplate: DEFAULT_BILLING_TEMPLATE,
        defaultAnamnesisSchema: DEFAULT_ANAMNESIS_SCHEMA,
        onboardingCompletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    );
  }

  await seedPlans(store);

  const existingSub = await store.getDoc<OrganizationSubscriptionDoc>(
    `organizations/${organizationId}/subscription/current`,
  );
  if (!existingSub) {
    await store.setDoc<OrganizationSubscriptionDoc>(
      `organizations/${organizationId}/subscription/current`,
      {
        organizationId,
        planSlug: "beta_free",
        status: "BETA_FREE",
        trialEndsAt: null,
        currentPeriodEnd: null,
        externalCustomerId: null,
        externalSubscriptionId: null,
        createdAt: now,
        updatedAt: now,
      },
    );
  }
}

export interface WorkspaceProfileData {
  organization: {
    id: string;
    name: string;
    slug: string | null;
  };
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
  };
  profile: {
    crpNumber: string;
    cpfMasked: string | null;
    hasCpf: boolean;
    cnpj: string | null;
    phoneWhatsapp: string | null;
    specialtyApproach: string | null;
  } | null;
  settings: {
    timezone: string;
    defaultSessionDurationMin: number;
    defaultSessionPriceCents: number;
    defaultTelehealthUrl: string | null;
    cancellationPolicyNote: string | null;
    pixKey: string | null;
    pixRecipientName: string | null;
    whatsappReminderTemplate: string;
    whatsappBillingTemplate: string;
    onboardingCompletedAt: Date | null;
  };
  subscription: {
    planName: string;
    planSlug: string;
    status: string;
  };
}

export async function getWorkspaceProfileData(
  params: { userId: string; organizationId: string },
  store: MentalistyStore = getStore(),
): Promise<WorkspaceProfileData> {
  await ensureOrganizationDefaults(params.organizationId, store);

  const [orgDoc, userDoc, profileDoc, settingsDoc, subDoc] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${params.organizationId}`),
    store.getDoc<UserDoc>(`users/${params.userId}`),
    store.getDoc<PsychologistProfileDoc>(
      `psychologist_profiles/${params.userId}`,
    ),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${params.organizationId}/settings/default`,
    ),
    store.getDoc<OrganizationSubscriptionDoc>(
      `organizations/${params.organizationId}/subscription/current`,
    ),
  ]);

  if (!orgDoc) throw new Error("Organização não encontrada.");
  if (!userDoc) throw new Error("Usuário não encontrado.");
  if (!settingsDoc) throw new Error("Configurações do consultório não encontradas.");

  const planSlug = subDoc?.planSlug ?? "beta_free";
  const planDoc = await store.getDoc<PlanDoc>(`plans/${planSlug}`);

  let cpfMasked: string | null = null;
  if (profileDoc?.cpfEnc) {
    const plainCpf = decryptString(profileDoc.cpfEnc, {
      organizationId: params.organizationId,
      entityType: "psychologist_profile_cpf",
      entityId: profileDoc.id,
    });
    const formatted = formatCpf(plainCpf);
    cpfMasked = `${formatted.slice(0, 3)}.***.***-${formatted.slice(-2)}`;
  }

  return {
    organization: {
      id: orgDoc.id,
      name: orgDoc.name,
      slug: orgDoc.slug ?? null,
    },
    user: {
      id: userDoc.id,
      name: userDoc.name,
      email: userDoc.email,
      emailVerified: Boolean(userDoc.emailVerified),
      twoFactorEnabled: Boolean(userDoc.twoFactorEnabled),
    },
    profile: profileDoc
      ? {
          crpNumber: profileDoc.crpNumber,
          cpfMasked,
          hasCpf: Boolean(profileDoc.cpfEnc),
          cnpj: profileDoc.cnpj,
          phoneWhatsapp: profileDoc.phoneWhatsapp,
          specialtyApproach: profileDoc.specialtyApproach,
        }
      : null,
    settings: {
      timezone: settingsDoc.timezone,
      defaultSessionDurationMin: settingsDoc.defaultSessionDurationMin,
      defaultSessionPriceCents: settingsDoc.defaultSessionPriceCents,
      defaultTelehealthUrl: settingsDoc.defaultTelehealthUrl,
      cancellationPolicyNote: settingsDoc.cancellationPolicyNote,
      pixKey: settingsDoc.pixKey,
      pixRecipientName: settingsDoc.pixRecipientName,
      whatsappReminderTemplate: settingsDoc.whatsappReminderTemplate,
      whatsappBillingTemplate: settingsDoc.whatsappBillingTemplate,
      onboardingCompletedAt: settingsDoc.onboardingCompletedAt
        ? new Date(settingsDoc.onboardingCompletedAt)
        : null,
    },
    subscription: {
      planName: planDoc?.name ?? "Beta Fechado",
      planSlug,
      status: subDoc?.status ?? "BETA_FREE",
    },
  };
}

export async function saveOnboardingAndSettings(
  ctx: {
    userId: string;
    organizationId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  input: OnboardingInput,
  options?: { markOnboardingCompleted?: boolean },
  store: MentalistyStore = getStore(),
): Promise<void> {
  const membership = await store.getDoc<OrganizationMemberDoc>(
    `organizations/${ctx.organizationId}/members/${ctx.userId}`,
  );
  if (!membership) {
    throw new Error("Acesso negado à organização solicitada.");
  }

  const now = new Date().toISOString();
  const priceCents = parseBrlToCents(input.defaultSessionPriceBrl);

  await store.updateDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`, {
    name: input.organizationName,
    updatedAt: now,
  });

  const existingProfile = await store.getDoc<PsychologistProfileDoc>(
    `psychologist_profiles/${ctx.userId}`,
  );
  const profileId = existingProfile?.id ?? crypto.randomUUID();
  const cpfDigits = input.cpf ? normalizeDigits(input.cpf) : "";

  let cpfEnc = existingProfile?.cpfEnc ?? null;
  let cpfKeyVersion = existingProfile?.cpfKeyVersion ?? null;

  if (cpfDigits.length === 11) {
    const encrypted = encryptString(cpfDigits, {
      organizationId: ctx.organizationId,
      entityType: "psychologist_profile_cpf",
      entityId: profileId,
    });
    cpfEnc = encrypted.ciphertext;
    cpfKeyVersion = encrypted.keyVersion;
  }

  await store.setDoc<PsychologistProfileDoc>(
    `psychologist_profiles/${ctx.userId}`,
    {
      id: profileId,
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      crpNumber: input.crpNumber,
      cpfEnc,
      cpfKeyVersion,
      cnpj: input.cnpj || null,
      phoneWhatsapp: input.phoneWhatsapp,
      specialtyApproach: input.specialtyApproach || null,
      createdAt: existingProfile?.createdAt ?? now,
      updatedAt: now,
    },
  );

  const existingSettings = await store.getDoc<OrganizationSettingsDoc>(
    `organizations/${ctx.organizationId}/settings/default`,
  );

  const completedAt =
    existingSettings?.onboardingCompletedAt ??
    (options?.markOnboardingCompleted ? now : null);

  await store.setDoc<OrganizationSettingsDoc>(
    `organizations/${ctx.organizationId}/settings/default`,
    {
      organizationId: ctx.organizationId,
      timezone: existingSettings?.timezone ?? "America/Sao_Paulo",
      defaultSessionDurationMin: input.defaultSessionDurationMin,
      defaultSessionPriceCents: priceCents,
      defaultTelehealthUrl: input.defaultTelehealthUrl || null,
      cancellationPolicyNote: input.cancellationPolicyNote || null,
      pixKey: input.pixKey || null,
      pixRecipientName: input.pixRecipientName || null,
      whatsappReminderTemplate: input.whatsappReminderTemplate,
      whatsappBillingTemplate: input.whatsappBillingTemplate,
      defaultAnamnesisSchema:
        existingSettings?.defaultAnamnesisSchema ?? DEFAULT_ANAMNESIS_SCHEMA,
      onboardingCompletedAt: completedAt,
      createdAt: existingSettings?.createdAt ?? now,
      updatedAt: now,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action:
        options?.markOnboardingCompleted &&
        !existingSettings?.onboardingCompletedAt
          ? "ONBOARDING_COMPLETED"
          : "SETTINGS_UPDATED",
      resourceType: "organization_settings",
      resourceId: ctx.organizationId,
      metadata: {
        crpConfigured: Boolean(input.crpNumber),
        pixConfigured: Boolean(input.pixKey),
        defaultSessionDurationMin: input.defaultSessionDurationMin,
        defaultSessionPriceCents: priceCents,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );
}
