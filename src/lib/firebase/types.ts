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
// Firestore Document Shapes
// =============================================================================

export interface UserDoc extends Record<string, unknown> {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  activeOrganizationId: string | null;
  // Used only in offline local-dev/test auth mode (never stored in cloud Firebase Auth)
  localPasswordHash?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserTwoFactorDoc extends Record<string, unknown> {
  userId: string;
  organizationId: string;
  enabled: boolean;
  pendingSecretEnc: string | null;
  secretEnc: string | null;
  backupCodeHashes: string[];
  keyVersion: number;
  updatedAt: string;
}

export interface TwoFactorSessionStateDoc extends Record<string, unknown> {
  sessionHash: string;
  userId: string;
  verifiedAt: string;
  expiresAtMs: number;
}

export interface PlanDoc extends Record<string, unknown> {
  slug: string;
  name: string;
  maxActivePatients: number | null;
  maxMembers: number;
  priceMonthlyCents: number;
  isActive: boolean;
  createdAt: string;
}

export interface OrganizationDoc extends Record<string, unknown> {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMemberDoc extends Record<string, unknown> {
  userId: string;
  organizationId: string;
  role: "owner" | "psychologist" | "receptionist";
  createdAt: string;
}

export interface PsychologistProfileDoc extends Record<string, unknown> {
  id: string;
  userId: string;
  organizationId: string;
  crpNumber: string;
  cpfEnc: string | null;
  cpfKeyVersion: number | null;
  cnpj: string | null;
  phoneWhatsapp: string | null;
  specialtyApproach: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationSettingsDoc extends Record<string, unknown> {
  organizationId: string;
  timezone: string;
  defaultSessionDurationMin: number;
  defaultSessionPriceCents: number;
  defaultTelehealthUrl: string | null;
  cancellationPolicyNote: string | null;
  pixKey: string | null;
  pixRecipientName: string | null;
  whatsappReminderTemplate: string;
  whatsappBillingTemplate: string;
  defaultAnamnesisSchema: AnamnesisQuestionItem[];
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationSubscriptionDoc extends Record<string, unknown> {
  organizationId: string;
  planSlug: string;
  status: "TRIALING" | "ACTIVE" | "BETA_FREE" | "PAST_DUE" | "CANCELED";
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  externalCustomerId: string | null;
  externalSubscriptionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  createdAtMs: number;
}

export interface PatientDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  primaryPsychologistId: string;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  fullName: string;
  fullNameLower: string;
  socialName: string | null;
  socialNameLower: string | null;
  birthDate: string | null;
  cpfEnc: string | null;
  email: string | null;
  phoneWhatsapp: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  payerIsPatient: boolean;
  payerName: string | null;
  payerCpfEnc: string | null;
  billingMode: "PER_SESSION" | "PACKAGE_MONTHLY";
  defaultSessionPriceCents: number | null;
  defaultModality: "ONLINE" | "IN_PERSON";
  telehealthUrl: string | null;
  lgpdConsentAt: string | null;
  lgpdConsentVersion: string | null;
  hasAnamnesis: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IntakeTokenIndexDoc extends Record<string, unknown> {
  tokenId: string;
  tokenHash: string;
  organizationId: string;
  patientId: string;
  expiresAt: string;
  expiresAtMs: number;
  usedAt: string | null;
  createdByUserId: string;
  createdAt: string;
}

export interface PatientAnamnesisDoc extends Record<string, unknown> {
  patientId: string;
  organizationId: string;
  answersEnc: string;
  keyVersion: number;
  filledBy: "PATIENT_LINK" | "PSYCHOLOGIST";
  submittedAt: string | null;
  updatedAt: string;
}

export interface RecurrenceRuleDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  psychologistId: string;
  frequency: "WEEKLY" | "BIWEEKLY";
  dayOfWeek: number;
  startTimeLocal: string;
  durationMin: number;
  startsOn: string;
  endsOn: string | null;
  occurrencesCount: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  psychologistId: string;
  recurrenceRuleId: string | null;
  recurrenceFrequency: "WEEKLY" | "BIWEEKLY" | null;
  billingPackageId: string | null;
  startsAt: string;
  startsAtMs: number;
  endsAt: string;
  endsAtMs: number;
  modality: "ONLINE" | "IN_PERSON";
  telehealthUrl: string | null;
  status:
    | "SCHEDULED"
    | "CONFIRMED"
    | "COMPLETED"
    | "NO_SHOW_CHARGED"
    | "NO_SHOW_WAIVED"
    | "CANCELED"
    | "RESCHEDULED";
  priceCents: number;
  rescheduledToSessionId: string | null;
  whatsappReminderSentAt: string | null;
  createdAt: string;
  updatedAt: string;
}
