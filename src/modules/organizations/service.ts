import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import {
  DEFAULT_ANAMNESIS_SCHEMA,
  DEFAULT_BILLING_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  PLAN_CATALOG,
  type AnamnesisTemplateDoc,
  type EvolutionTemplateDoc,
  type OrganizationDoc,
  type OrganizationMemberDoc,
  type OrganizationSettingsDoc,
  type OrganizationSubscriptionDoc,
  type PsychologistProfileDoc,
  type PsychologistTaxRegime,
  type UserDoc,
} from "@/lib/firebase/types";
import { createUuid, generateRandomToken } from "@/lib/id";
import { resolveOrganizationContractTemplate } from "@/modules/contracts/service";
import {
  buildDefaultAnamnesisTemplates,
  buildDefaultEvolutionTemplates,
  resolveOrganizationAnamnesisTemplates,
  resolveOrganizationEvolutionTemplates,
} from "@/modules/templates/presets";
import {
  formatCnpj,
  formatCpf,
  looksLikeEmailHandle,
  normalizeDigits,
  type OnboardingInput,
  parseBrlToCents,
  resolvePsychologistDisplayName,
} from "@/lib/validators";

function slugifyWorkspace(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

  const suffix = generateRandomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6);
  return `${base || "consultorio"}-${suffix || "01"}`;
}

function maskCpf(digits: string): string {
  const formatted = formatCpf(digits);
  return `${formatted.slice(0, 3)}.***.***-${formatted.slice(-2)}`;
}

export async function ensurePersonalOrganizationForUser(
  params: {
    userId: string;
    userName: string;
    userEmail?: string;
    emailVerified?: boolean;
    legalConsent?: {
      acceptedAt: string;
      termsVersion: string;
      privacyVersion: string;
      dpaVersion: string;
    };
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
      if (
        params.emailVerified !== undefined &&
        existingUser.emailVerified !== params.emailVerified
      ) {
        await store.updateDoc<UserDoc>(`users/${params.userId}`, {
          emailVerified: params.emailVerified,
          updatedAt: now,
        });
      }
      await ensureOrganizationDefaults(existingOrg.id, store);
      return { organizationId: existingOrg.id, created: false };
    }
  }

  const orgId = createUuid();
  const workspaceName = params.userName.trim()
    ? `Consultório ${params.userName.trim()}`
    : "Meu Consultório";

  await store.setDoc<OrganizationDoc>(`organizations/${orgId}`, {
    id: orgId,
    name: workspaceName,
    slug: slugifyWorkspace(params.userName || "consultorio"),
    ownerUserId: params.userId,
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
    activeOrganizationId: orgId,
    termsAcceptedAt:
      params.legalConsent?.acceptedAt ?? existingUser?.termsAcceptedAt ?? null,
    termsVersion:
      params.legalConsent?.termsVersion ?? existingUser?.termsVersion ?? null,
    privacyVersion:
      params.legalConsent?.privacyVersion ??
      existingUser?.privacyVersion ??
      null,
    dpaVersion:
      params.legalConsent?.dpaVersion ?? existingUser?.dpaVersion ?? null,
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
      metadata: {
        planSlug: "beta_free",
        initialMode: "solo",
        legalTermsVersion: params.legalConsent?.termsVersion ?? null,
        legalDpaVersion: params.legalConsent?.dpaVersion ?? null,
      },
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
    const defaultAnamnesisTemplates = buildDefaultAnamnesisTemplates(now);
    const defaultEvolutionTemplates = buildDefaultEvolutionTemplates(now);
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
        defaultAnamnesisSchema:
          defaultAnamnesisTemplates[0]?.questions ?? DEFAULT_ANAMNESIS_SCHEMA,
        anamnesisTemplates: defaultAnamnesisTemplates,
        evolutionTemplates: defaultEvolutionTemplates,
        onboardingCompletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    );
  }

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
  };
  profile: {
    crpNumber: string;
    taxRegime: PsychologistTaxRegime;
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
    anamnesisTemplates: AnamnesisTemplateDoc[];
    evolutionTemplates: EvolutionTemplateDoc[];
    therapeuticContractTemplate: string;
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
  const planInfo = PLAN_CATALOG[planSlug] ?? PLAN_CATALOG.beta_free;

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
    },
    profile: profileDoc
      ? {
          crpNumber: profileDoc.crpNumber,
          taxRegime:
            profileDoc.taxRegime ?? (profileDoc.cnpj ? "PJ" : "PF"),
          cpfMasked: profileDoc.cpfDigits ? maskCpf(profileDoc.cpfDigits) : null,
          hasCpf: Boolean(profileDoc.cpfDigits),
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
      anamnesisTemplates: resolveOrganizationAnamnesisTemplates(settingsDoc),
      evolutionTemplates: resolveOrganizationEvolutionTemplates(settingsDoc),
      therapeuticContractTemplate: resolveOrganizationContractTemplate(settingsDoc),
      onboardingCompletedAt: settingsDoc.onboardingCompletedAt
        ? new Date(settingsDoc.onboardingCompletedAt)
        : null,
    },
    subscription: {
      planName: planInfo.name,
      planSlug: planInfo.slug,
      status: subDoc?.status ?? "BETA_FREE",
    },
  };
}

export async function saveOnboardingAndSettings(
  ctx: {
    userId: string;
    organizationId: string;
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

  // Heal user display name if it was still seeded from an email handle (e.g. "rneves530")
  const existingUser = await store.getDoc<UserDoc>(`users/${ctx.userId}`);
  if (existingUser && looksLikeEmailHandle(existingUser.name, existingUser.email)) {
    const healedName = resolvePsychologistDisplayName({
      userName: existingUser.name,
      userEmail: existingUser.email,
      pixRecipientName: input.pixRecipientName,
      organizationName: input.organizationName,
    });
    if (healedName && healedName !== existingUser.name) {
      await store.updateDoc<UserDoc>(`users/${ctx.userId}`, {
        name: healedName,
        updatedAt: now,
      });
    }
  }

  const existingProfile = await store.getDoc<PsychologistProfileDoc>(
    `psychologist_profiles/${ctx.userId}`,
  );
  const profileId = existingProfile?.id ?? createUuid();
  const cpfDigitsInput = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfDigits =
    cpfDigitsInput.length === 11
      ? cpfDigitsInput
      : (existingProfile?.cpfDigits ?? null);

  const normalizedCnpj = input.cnpj?.trim()
    ? formatCnpj(input.cnpj.trim())
    : null;
  const resolvedTaxRegime: PsychologistTaxRegime =
    input.taxRegime ??
    existingProfile?.taxRegime ??
    (normalizedCnpj ? "PJ" : "PF");

  await store.setDoc<PsychologistProfileDoc>(
    `psychologist_profiles/${ctx.userId}`,
    {
      id: profileId,
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      crpNumber: input.crpNumber,
      taxRegime: resolvedTaxRegime,
      cpfDigits,
      cnpj: normalizedCnpj,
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
      anamnesisTemplates: resolveOrganizationAnamnesisTemplates(existingSettings),
      evolutionTemplates: resolveOrganizationEvolutionTemplates(existingSettings),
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
    },
    store,
  );
}
