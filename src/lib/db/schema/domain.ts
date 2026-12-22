import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

// =============================================================================
// Enums
// =============================================================================

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "TRIALING",
  "ACTIVE",
  "BETA_FREE",
  "PAST_DUE",
  "CANCELED",
]);

export const patientStatusEnum = pgEnum("patient_status", [
  "ACTIVE",
  "PAUSED",
  "ARCHIVED",
]);

export const billingModeEnum = pgEnum("billing_mode", [
  "PER_SESSION",
  "PACKAGE_MONTHLY",
]);

export const sessionModalityEnum = pgEnum("session_modality", [
  "ONLINE",
  "IN_PERSON",
]);

export const sessionStatusEnum = pgEnum("session_status", [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW_CHARGED",
  "NO_SHOW_WAIVED",
  "CANCELED",
  "RESCHEDULED",
]);

export const anamnesisFilledByEnum = pgEnum("anamnesis_filled_by", [
  "PATIENT_LINK",
  "PSYCHOLOGIST",
]);

export const recurrenceFrequencyEnum = pgEnum("recurrence_frequency", [
  "WEEKLY",
  "BIWEEKLY",
]);

export const evolutionStatusEnum = pgEnum("evolution_status", [
  "DRAFT",
  "FINALIZED",
]);

export const packageTypeEnum = pgEnum("package_type", [
  "SESSION_PACK",
  "MONTHLY_FIXED",
]);

export const packageStatusEnum = pgEnum("package_status", [
  "ACTIVE",
  "COMPLETED",
  "CANCELED",
]);

export const financialEntryStatusEnum = pgEnum("financial_entry_status", [
  "PENDING",
  "PAID",
  "CANCELED",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "PIX",
  "BANK_TRANSFER",
  "CASH",
  "CARD",
  "OTHER",
]);

// =============================================================================
// Default templates & schema types
// =============================================================================

export interface AnamnesisQuestionItem {
  id: string;
  label: string;
  placeholder?: string;
  required?: boolean;
}

export const DEFAULT_REMINDER_TEMPLATE =
  "Olá {paciente}, tudo bem? Passando para confirmar nossa sessão no dia {data} às {hora}. {link}";

export const DEFAULT_BILLING_TEMPLATE =
  "Olá {paciente}! Seguem os dados referentes a {referencia} no valor de {valor}. Chave Pix: {pix} ({titular}). Obrigado(a)!";

export const DEFAULT_ANAMNESIS_SCHEMA: AnamnesisQuestionItem[] = [
  {
    id: "main_complaint",
    label: "O que motivou a busca pela psicoterapia neste momento?",
    required: true,
  },
  {
    id: "previous_therapy",
    label: "Já realizou acompanhamento psicológico ou psiquiátrico anteriormente?",
    required: false,
  },
  {
    id: "medications",
    label: "Faz uso contínuo de alguma medicação?",
    required: false,
  },
  {
    id: "expectations",
    label: "Quais são suas expectativas em relação ao processo terapêutico?",
    required: false,
  },
];

// =============================================================================
// Phase 0 Active Tables: Professional Profile, Org Settings, Plans & Audit
// =============================================================================

export const psychologistProfiles = pgTable("psychologist_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  crpNumber: varchar("crp_number", { length: 20 }).notNull(),
  cpfEnc: text("cpf_enc"),
  cpfKeyVersion: smallint("cpf_key_version"),
  cnpj: varchar("cnpj", { length: 18 }),
  phoneWhatsapp: varchar("phone_whatsapp", { length: 20 }),
  specialtyApproach: varchar("specialty_approach", { length: 100 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const organizationSettings = pgTable("organization_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .unique()
    .references(() => organization.id, { onDelete: "cascade" }),
  timezone: varchar("timezone", { length: 64 })
    .notNull()
    .default("America/Sao_Paulo"),
  defaultSessionDurationMin: integer("default_session_duration_min")
    .notNull()
    .default(50),
  defaultSessionPriceCents: integer("default_session_price_cents")
    .notNull()
    .default(0),
  defaultTelehealthUrl: text("default_telehealth_url"),
  cancellationPolicyNote: text("cancellation_policy_note"),
  pixKey: text("pix_key"),
  pixRecipientName: varchar("pix_recipient_name", { length: 150 }),
  whatsappReminderTemplate: text("whatsapp_reminder_template")
    .notNull()
    .default(DEFAULT_REMINDER_TEMPLATE),
  whatsappBillingTemplate: text("whatsapp_billing_template")
    .notNull()
    .default(DEFAULT_BILLING_TEMPLATE),
  defaultAnamnesisSchema: jsonb("default_anamnesis_schema")
    .$type<AnamnesisQuestionItem[]>()
    .notNull()
    .default(DEFAULT_ANAMNESIS_SCHEMA),
  onboardingCompletedAt: timestamp("onboarding_completed_at", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const plans = pgTable("plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  maxActivePatients: integer("max_active_patients"),
  maxMembers: integer("max_members").notNull().default(1),
  priceMonthlyCents: integer("price_monthly_cents").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const organizationSubscriptions = pgTable(
  "organization_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .unique()
      .references(() => organization.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "restrict" }),
    status: subscriptionStatusEnum("status").notNull().default("BETA_FREE"),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    externalCustomerId: varchar("external_customer_id", { length: 120 }),
    externalSubscriptionId: varchar("external_subscription_id", { length: 120 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("org_subscriptions_plan_idx").on(table.planId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 80 }).notNull(),
    resourceType: varchar("resource_type", { length: 60 }).notNull(),
    resourceId: text("resource_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_org_created_idx").on(
      table.organizationId,
      table.createdAt,
    ),
    index("audit_logs_org_resource_idx").on(
      table.organizationId,
      table.resourceType,
      table.resourceId,
    ),
  ],
);

// =============================================================================
// MVP Domain Schema (Phases 1-4 foundation tables)
// =============================================================================

export const patients = pgTable(
  "patients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    primaryPsychologistId: text("primary_psychologist_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    status: patientStatusEnum("status").notNull().default("ACTIVE"),
    fullName: varchar("full_name", { length: 180 }).notNull(),
    socialName: varchar("social_name", { length: 180 }),
    birthDate: date("birth_date"),
    cpfEnc: text("cpf_enc"),
    email: varchar("email", { length: 180 }),
    phoneWhatsapp: varchar("phone_whatsapp", { length: 20 }),
    emergencyContactName: varchar("emergency_contact_name", { length: 150 }),
    emergencyContactPhone: varchar("emergency_contact_phone", { length: 20 }),
    emergencyContactRelation: varchar("emergency_contact_relation", {
      length: 80,
    }),
    payerIsPatient: boolean("payer_is_patient").notNull().default(true),
    payerName: varchar("payer_name", { length: 180 }),
    payerCpfEnc: text("payer_cpf_enc"),
    billingMode: billingModeEnum("billing_mode")
      .notNull()
      .default("PER_SESSION"),
    defaultSessionPriceCents: integer("default_session_price_cents"),
    defaultModality: sessionModalityEnum("default_modality")
      .notNull()
      .default("ONLINE"),
    telehealthUrl: text("telehealth_url"),
    lgpdConsentAt: timestamp("lgpd_consent_at", { withTimezone: true }),
    lgpdConsentVersion: varchar("lgpd_consent_version", { length: 20 }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("patients_org_status_idx").on(table.organizationId, table.status),
    index("patients_org_name_idx").on(table.organizationId, table.fullName),
  ],
);

export const patientIntakeTokens = pgTable(
  "patient_intake_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("intake_tokens_org_patient_idx").on(table.organizationId, table.patientId)],
);

export const patientAnamneses = pgTable("patient_anamneses", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id")
    .notNull()
    .unique()
    .references(() => patients.id, { onDelete: "cascade" }),
  answersEnc: text("answers_enc").notNull(),
  keyVersion: smallint("key_version").notNull().default(1),
  filledBy: anamnesisFilledByEnum("filled_by").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const recurrenceRules = pgTable(
  "recurrence_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    psychologistId: text("psychologist_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    frequency: recurrenceFrequencyEnum("frequency").notNull(),
    dayOfWeek: smallint("day_of_week").notNull(),
    startTimeLocal: time("start_time_local").notNull(),
    durationMin: integer("duration_min").notNull().default(50),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
    occurrencesCount: integer("occurrences_count"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("recurrence_org_patient_idx").on(table.organizationId, table.patientId)],
);

export const billingPackages = pgTable(
  "billing_packages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    type: packageTypeEnum("type").notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    totalSessions: integer("total_sessions"),
    usedSessions: integer("used_sessions").notNull().default(0),
    amountCents: integer("amount_cents").notNull(),
    referenceMonth: varchar("reference_month", { length: 7 }),
    status: packageStatusEnum("status").notNull().default("ACTIVE"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("billing_packages_org_patient_idx").on(table.organizationId, table.patientId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "restrict" }),
    psychologistId: text("psychologist_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    recurrenceRuleId: uuid("recurrence_rule_id").references(
      () => recurrenceRules.id,
      { onDelete: "set null" },
    ),
    billingPackageId: uuid("billing_package_id").references(
      () => billingPackages.id,
      { onDelete: "set null" },
    ),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    modality: sessionModalityEnum("modality").notNull(),
    telehealthUrl: text("telehealth_url"),
    status: sessionStatusEnum("status").notNull().default("SCHEDULED"),
    priceCents: integer("price_cents").notNull().default(0),
    rescheduledToSessionId: uuid("rescheduled_to_session_id"),
    whatsappReminderSentAt: timestamp("whatsapp_reminder_sent_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("sessions_org_starts_idx").on(table.organizationId, table.startsAt),
    index("sessions_org_patient_starts_idx").on(
      table.organizationId,
      table.patientId,
      table.startsAt,
    ),
    index("sessions_org_psych_starts_idx").on(
      table.organizationId,
      table.psychologistId,
      table.startsAt,
    ),
  ],
);

export const clinicalEvolutions = pgTable(
  "clinical_evolutions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "restrict" }),
    sessionId: uuid("session_id")
      .unique()
      .references(() => sessions.id, { onDelete: "set null" }),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    authorCrpSnapshot: varchar("author_crp_snapshot", { length: 20 }).notNull(),
    evolutionDate: date("evolution_date").notNull(),
    status: evolutionStatusEnum("status").notNull().default("DRAFT"),
    contentEnc: text("content_enc").notNull(),
    contentSha256: varchar("content_sha256", { length: 64 }),
    keyVersion: smallint("key_version").notNull().default(1),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("clinical_evolutions_org_patient_date_idx").on(
      table.organizationId,
      table.patientId,
      table.evolutionDate,
    ),
  ],
);

export const clinicalEvolutionAddendums = pgTable(
  "clinical_evolution_addendums",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    clinicalEvolutionId: uuid("clinical_evolution_id")
      .notNull()
      .references(() => clinicalEvolutions.id, { onDelete: "restrict" }),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    authorCrpSnapshot: varchar("author_crp_snapshot", { length: 20 }).notNull(),
    contentEnc: text("content_enc").notNull(),
    contentSha256: varchar("content_sha256", { length: 64 }).notNull(),
    keyVersion: smallint("key_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("evolution_addendums_evolution_idx").on(
      table.organizationId,
      table.clinicalEvolutionId,
    ),
  ],
);

export const privateNotes = pgTable(
  "private_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "restrict" }),
    sessionId: uuid("session_id")
      .unique()
      .references(() => sessions.id, { onDelete: "set null" }),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    noteDate: date("note_date").notNull(),
    contentEnc: text("content_enc").notNull(),
    keyVersion: smallint("key_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("private_notes_org_patient_author_idx").on(
      table.organizationId,
      table.patientId,
      table.authorUserId,
      table.noteDate,
    ),
  ],
);

export const financialEntries = pgTable(
  "financial_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "restrict" }),
    sessionId: uuid("session_id")
      .unique()
      .references(() => sessions.id, { onDelete: "set null" }),
    billingPackageId: uuid("billing_package_id")
      .unique()
      .references(() => billingPackages.id, { onDelete: "set null" }),
    description: varchar("description", { length: 200 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    dueDate: date("due_date").notNull(),
    status: financialEntryStatusEnum("status").notNull().default("PENDING"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paymentMethod: paymentMethodEnum("payment_method"),
    receitaSaudeDeclaredAt: timestamp("receita_saude_declared_at", {
      withTimezone: true,
    }),
    whatsappChargeSentAt: timestamp("whatsapp_charge_sent_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("financial_entries_org_status_due_idx").on(
      table.organizationId,
      table.status,
      table.dueDate,
    ),
    index("financial_entries_org_paid_idx").on(
      table.organizationId,
      table.paidAt,
    ),
    index("financial_entries_org_patient_idx").on(
      table.organizationId,
      table.patientId,
    ),
  ],
);
