import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { auditLog } from "@/lib/audit";
import { decryptString, encryptString } from "@/lib/crypto";
import { getDb, type MentalistyDb } from "@/lib/db";
import {
  DEFAULT_ANAMNESIS_SCHEMA,
  DEFAULT_BILLING_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  member,
  organization,
  organizationSettings,
  organizationSubscriptions,
  plans,
  psychologistProfiles,
  user,
} from "@/lib/db/schema";
import { seedPlans } from "@/lib/db/seed";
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

/**
 * Ensures every newly registered psychologist automatically receives an isolated
 * personal organization (consultório individual), default settings, and beta_free plan.
 * Idempotent: safe to call multiple times.
 */
export async function ensurePersonalOrganizationForUser(
  params: { userId: string; userName: string; userEmail?: string },
  db: MentalistyDb = getDb(),
): Promise<{ organizationId: string; created: boolean }> {
  const existingMembership = await db
    .select({
      organizationId: member.organizationId,
    })
    .from(member)
    .where(eq(member.userId, params.userId))
    .limit(1);

  if (existingMembership.length > 0) {
    const orgId = existingMembership[0].organizationId;
    await ensureOrganizationDefaults(orgId, db);
    return { organizationId: orgId, created: false };
  }

  const orgId = crypto.randomUUID();
  const workspaceName = params.userName.trim()
    ? `Consultório ${params.userName.trim()}`
    : "Meu Consultório";

  await db.insert(organization).values({
    id: orgId,
    name: workspaceName,
    slug: slugifyWorkspace(params.userName || "consultorio"),
    createdAt: new Date(),
  });

  await db.insert(member).values({
    id: crypto.randomUUID(),
    organizationId: orgId,
    userId: params.userId,
    role: "owner",
    createdAt: new Date(),
  });

  await ensureOrganizationDefaults(orgId, db);

  await auditLog(
    {
      organizationId: orgId,
      actorUserId: params.userId,
      action: "WORKSPACE_PROVISIONED",
      resourceType: "organization",
      resourceId: orgId,
      metadata: { planSlug: "beta_free", initialMode: "solo" },
    },
    db,
  );

  return { organizationId: orgId, created: true };
}

async function ensureOrganizationDefaults(
  organizationId: string,
  db: MentalistyDb,
): Promise<void> {
  await db
    .insert(organizationSettings)
    .values({
      organizationId,
      timezone: "America/Sao_Paulo",
      defaultSessionDurationMin: 50,
      defaultSessionPriceCents: 15000,
      whatsappReminderTemplate: DEFAULT_REMINDER_TEMPLATE,
      whatsappBillingTemplate: DEFAULT_BILLING_TEMPLATE,
      defaultAnamnesisSchema: DEFAULT_ANAMNESIS_SCHEMA,
    })
    .onConflictDoNothing({ target: organizationSettings.organizationId });

  await seedPlans(db);

  const [betaPlan] = await db
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.slug, "beta_free"))
    .limit(1);

  if (betaPlan) {
    await db
      .insert(organizationSubscriptions)
      .values({
        organizationId,
        planId: betaPlan.id,
        status: "BETA_FREE",
      })
      .onConflictDoNothing({ target: organizationSubscriptions.organizationId });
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
  db: MentalistyDb = getDb(),
): Promise<WorkspaceProfileData> {
  await ensureOrganizationDefaults(params.organizationId, db);

  const [orgRow] = await db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
    })
    .from(organization)
    .where(eq(organization.id, params.organizationId))
    .limit(1);

  if (!orgRow) {
    throw new Error("Organização não encontrada.");
  }

  const [userRow] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
    })
    .from(user)
    .where(eq(user.id, params.userId))
    .limit(1);

  if (!userRow) {
    throw new Error("Usuário não encontrado.");
  }

  const [profileRow] = await db
    .select()
    .from(psychologistProfiles)
    .where(eq(psychologistProfiles.userId, params.userId))
    .limit(1);

  const [settingsRow] = await db
    .select()
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, params.organizationId))
    .limit(1);

  const [subRow] = await db
    .select({
      status: organizationSubscriptions.status,
      planName: plans.name,
      planSlug: plans.slug,
    })
    .from(organizationSubscriptions)
    .innerJoin(plans, eq(organizationSubscriptions.planId, plans.id))
    .where(eq(organizationSubscriptions.organizationId, params.organizationId))
    .limit(1);

  let cpfMasked: string | null = null;
  if (profileRow?.cpfEnc) {
    const plainCpf = decryptString(profileRow.cpfEnc, {
      organizationId: params.organizationId,
      entityType: "psychologist_profile_cpf",
      entityId: profileRow.id,
    });
    const formatted = formatCpf(plainCpf);
    cpfMasked = `${formatted.slice(0, 3)}.***.***-${formatted.slice(-2)}`;
  }

  return {
    organization: orgRow,
    user: {
      ...userRow,
      twoFactorEnabled: Boolean(userRow.twoFactorEnabled),
    },
    profile: profileRow
      ? {
          crpNumber: profileRow.crpNumber,
          cpfMasked,
          hasCpf: Boolean(profileRow.cpfEnc),
          cnpj: profileRow.cnpj,
          phoneWhatsapp: profileRow.phoneWhatsapp,
          specialtyApproach: profileRow.specialtyApproach,
        }
      : null,
    settings: {
      timezone: settingsRow.timezone,
      defaultSessionDurationMin: settingsRow.defaultSessionDurationMin,
      defaultSessionPriceCents: settingsRow.defaultSessionPriceCents,
      defaultTelehealthUrl: settingsRow.defaultTelehealthUrl,
      cancellationPolicyNote: settingsRow.cancellationPolicyNote,
      pixKey: settingsRow.pixKey,
      pixRecipientName: settingsRow.pixRecipientName,
      whatsappReminderTemplate: settingsRow.whatsappReminderTemplate,
      whatsappBillingTemplate: settingsRow.whatsappBillingTemplate,
      onboardingCompletedAt: settingsRow.onboardingCompletedAt,
    },
    subscription: subRow ?? {
      planName: "Beta Fechado",
      planSlug: "beta_free",
      status: "BETA_FREE",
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
  db: MentalistyDb = getDb(),
): Promise<void> {
  // Verify membership strictly scoped to ctx.organizationId
  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, ctx.organizationId),
        eq(member.userId, ctx.userId),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new Error("Acesso negado à organização solicitada.");
  }

  const now = new Date();
  const priceCents = parseBrlToCents(input.defaultSessionPriceBrl);

  // Update organization name
  await db
    .update(organization)
    .set({ name: input.organizationName })
    .where(eq(organization.id, ctx.organizationId));

  // Upsert psychologist profile with AES-256-GCM encrypted CPF
  const [existingProfile] = await db
    .select()
    .from(psychologistProfiles)
    .where(eq(psychologistProfiles.userId, ctx.userId))
    .limit(1);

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

  if (existingProfile) {
    await db
      .update(psychologistProfiles)
      .set({
        crpNumber: input.crpNumber,
        cpfEnc,
        cpfKeyVersion,
        cnpj: input.cnpj || null,
        phoneWhatsapp: input.phoneWhatsapp,
        specialtyApproach: input.specialtyApproach || null,
        updatedAt: now,
      })
      .where(eq(psychologistProfiles.id, existingProfile.id));
  } else {
    await db.insert(psychologistProfiles).values({
      id: profileId,
      userId: ctx.userId,
      crpNumber: input.crpNumber,
      cpfEnc,
      cpfKeyVersion,
      cnpj: input.cnpj || null,
      phoneWhatsapp: input.phoneWhatsapp,
      specialtyApproach: input.specialtyApproach || null,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Upsert organization settings
  const [existingSettings] = await db
    .select({ onboardingCompletedAt: organizationSettings.onboardingCompletedAt })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, ctx.organizationId))
    .limit(1);

  const completedAt =
    existingSettings?.onboardingCompletedAt ??
    (options?.markOnboardingCompleted ? now : null);

  await db
    .insert(organizationSettings)
    .values({
      organizationId: ctx.organizationId,
      defaultSessionDurationMin: input.defaultSessionDurationMin,
      defaultSessionPriceCents: priceCents,
      defaultTelehealthUrl: input.defaultTelehealthUrl || null,
      cancellationPolicyNote: input.cancellationPolicyNote || null,
      pixKey: input.pixKey || null,
      pixRecipientName: input.pixRecipientName || null,
      whatsappReminderTemplate: input.whatsappReminderTemplate,
      whatsappBillingTemplate: input.whatsappBillingTemplate,
      onboardingCompletedAt: completedAt,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: organizationSettings.organizationId,
      set: {
        defaultSessionDurationMin: input.defaultSessionDurationMin,
        defaultSessionPriceCents: priceCents,
        defaultTelehealthUrl: input.defaultTelehealthUrl || null,
        cancellationPolicyNote: input.cancellationPolicyNote || null,
        pixKey: input.pixKey || null,
        pixRecipientName: input.pixRecipientName || null,
        whatsappReminderTemplate: input.whatsappReminderTemplate,
        whatsappBillingTemplate: input.whatsappBillingTemplate,
        onboardingCompletedAt: completedAt,
        updatedAt: now,
      },
    });

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action:
        options?.markOnboardingCompleted && !existingSettings?.onboardingCompletedAt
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
    db,
  );
}
