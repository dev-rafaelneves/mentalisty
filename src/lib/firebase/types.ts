export type AnamnesisQuestionType =
  | "long_text"
  | "short_text"
  | "yes_no"
  | "single_choice";

export type AnamnesisAudience = "ADULT" | "CHILD_TEEN" | "COUPLE" | "CUSTOM";

export interface AnamnesisQuestionItem {
  id: string;
  label: string;
  type?: AnamnesisQuestionType;
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface AnamnesisTemplateDoc {
  id: string;
  name: string;
  audience: AnamnesisAudience;
  description?: string | null;
  isDefault: boolean;
  questions: AnamnesisQuestionItem[];
  updatedAt: string;
}

export type EvolutionApproach =
  | "SOAP"
  | "TCC"
  | "PSICANALISE"
  | "FENOMENOLOGIA"
  | "TRIAGEM"
  | "ENCERRAMENTO"
  | "CUSTOM";

export interface EvolutionTemplateDoc {
  id: string;
  name: string;
  approach: EvolutionApproach;
  description?: string | null;
  defaultRecordType: ClinicalRecordType;
  defaultProcedures?: string | null;
  contentTemplate: string;
  isFavorite?: boolean;
  updatedAt: string;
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

export const PLAN_CATALOG = {
  beta_free: {
    slug: "beta_free",
    name: "Gratuito",
    maxActivePatients: null,
    maxMembers: 1,
    priceMonthlyCents: 0,
  },
  solo_pro: {
    slug: "solo_pro",
    name: "Profissional",
    maxActivePatients: null,
    maxMembers: 1,
    priceMonthlyCents: 6900,
  },
  clinic: {
    slug: "clinic",
    name: "Clínica Multi-Profissional",
    maxActivePatients: null,
    maxMembers: 10,
    priceMonthlyCents: 19900,
  },
} as const;

export type PlanSlug = keyof typeof PLAN_CATALOG;

// =============================================================================
// Firestore Document Shapes (100% Firebase Spark)
// =============================================================================

export interface UserDoc extends Record<string, unknown> {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  activeOrganizationId: string | null;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  privacyVersion?: string | null;
  dpaVersion?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationDoc extends Record<string, unknown> {
  id: string;
  name: string;
  slug: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMemberDoc extends Record<string, unknown> {
  userId: string;
  organizationId: string;
  role: "owner" | "psychologist" | "receptionist";
  createdAt: string;
}

/**
 * Fiscal regime for Brazilian psychologists (2026–2027 framework):
 * - PF: Autonomous individual (CPF · Receita Saúde / Carnê-Leão)
 * - PF_PFAE: Autonomous individual with "CNPJ Técnico" / PFAE (LC nº 214/2025, Natureza Jurídica 413-8 — IBS/CBS)
 * - PJ: Incorporated legal entity / clinic (CNPJ)
 */
export type PsychologistTaxRegime = "PF" | "PF_PFAE" | "PJ";

export interface PsychologistProfileDoc extends Record<string, unknown> {
  id: string;
  userId: string;
  organizationId: string;
  crpNumber: string;
  taxRegime?: PsychologistTaxRegime;
  cpfDigits: string | null;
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
  anamnesisTemplates?: AnamnesisTemplateDoc[];
  evolutionTemplates?: EvolutionTemplateDoc[];
  therapeuticContractTemplate?: string | null;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationSubscriptionDoc extends Record<string, unknown> {
  organizationId: string;
  planSlug: PlanSlug;
  status: "TRIALING" | "ACTIVE" | "BETA_FREE" | "PAST_DUE" | "CANCELED";
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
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
  createdAt: string;
  createdAtMs: number;
}

export interface LegalGuardianConsentInfo {
  fullName: string;
  relation: string;
  cpfDigits: string | null;
  consentAccepted: boolean;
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
  cpfDigits: string | null;
  email: string | null;
  phoneWhatsapp: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  payerIsPatient: boolean;
  payerName: string | null;
  payerCpfDigits: string | null;
  billingMode: "PER_SESSION" | "PACKAGE_MONTHLY";
  defaultSessionPriceCents: number | null;
  defaultModality: "ONLINE" | "IN_PERSON";
  telehealthUrl: string | null;
  lgpdConsentAt: string | null;
  lgpdConsentVersion: string | null;
  legalGuardian?: LegalGuardianConsentInfo | null;
  hasAnamnesis: boolean;
  activeIntakeToken: string | null;
  activeIntakeExpiresAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientAnamnesisDoc extends Record<string, unknown> {
  patientId: string;
  organizationId: string;
  templateId?: string | null;
  templateName?: string | null;
  questionsSnapshot?: AnamnesisQuestionItem[];
  answers: Record<string, string>;
  legalGuardian?: LegalGuardianConsentInfo | null;
  filledBy: "PATIENT_LINK" | "PSYCHOLOGIST";
  submittedAt: string | null;
  updatedAt: string;
}

export interface PublicIntakeSubmittedPayload {
  fullName: string;
  socialName: string | null;
  birthDate: string | null;
  cpfDigits: string | null;
  email: string | null;
  phoneWhatsapp: string;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  payerIsPatient: boolean;
  payerName: string | null;
  payerCpfDigits: string | null;
  answers: Record<string, string>;
  legalGuardian?: LegalGuardianConsentInfo | null;
}

export interface PublicIntakeDoc extends Record<string, unknown> {
  token: string;
  organizationId: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string | null;
  patientId: string;
  patientPrefill: {
    displayFirstName?: string;
    fullName: string;
    socialName: string;
    birthDate: string;
    email: string;
    phoneWhatsapp: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    emergencyContactRelation: string;
    payerIsPatient: boolean;
    payerName: string;
  };
  anamnesisQuestions: AnamnesisQuestionItem[];
  templateId?: string | null;
  templateName?: string | null;
  linkedContractToken?: string | null;
  expiresAt: string;
  expiresAtMs: number;
  usedAt: string | null;
  lgpdConsentAccepted: boolean;
  lgpdConsentVersion: string | null;
  submittedData: PublicIntakeSubmittedPayload | null;
  createdAt: string;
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

export type ScheduleBlockType =
  | "ONE_OFF"
  | "ALL_DAY_RANGE"
  | "WEEKLY_RECURRING";

export interface ScheduleBlockDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  psychologistId: string;
  type: ScheduleBlockType;
  title: string;
  reason: string | null;
  startsOn: string; // YYYY-MM-DD
  endsOn: string | null; // YYYY-MM-DD (required for ALL_DAY_RANGE, optional for WEEKLY_RECURRING)
  startTimeLocal: string | null; // HH:MM (null for ALL_DAY_RANGE)
  endTimeLocal: string | null; // HH:MM (null for ALL_DAY_RANGE)
  daysOfWeek: number[]; // 0=Sun..6=Sat (for WEEKLY_RECURRING)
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

export type ClinicalRecordType =
  | "SESSION_EVOLUTION"
  | "INITIAL_EVALUATION"
  | "REFERRAL"
  | "DISCHARGE_SUMMARY"
  | "OTHER";

export type ClinicalEvolutionStatus = "DRAFT" | "FINALIZED";

export interface ClinicalEvolutionDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  sessionId: string | null;
  authorUserId: string;
  authorNameSnapshot: string;
  authorCrpSnapshot: string | null;
  evolutionDate: string; // YYYY-MM-DD
  recordType: ClinicalRecordType;
  title: string;
  procedures: string | null;
  content: string;
  status: ClinicalEvolutionStatus;
  finalizedAt: string | null;
  contentSha256: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalEvolutionAddendumDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  evolutionId: string;
  patientId: string;
  authorUserId: string;
  authorNameSnapshot: string;
  authorCrpSnapshot: string;
  content: string;
  contentSha256: string;
  createdAt: string;
}

export interface PrivateNoteDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  sessionId: string | null;
  authorUserId: string;
  noteDate: string; // YYYY-MM-DD
  title: string;
  content: string;
  tags: string[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BillingPackageType = "SESSION_PACKAGE" | "MONTHLY_PLAN";
export type BillingPackageStatus = "ACTIVE" | "COMPLETED" | "ARCHIVED";

export interface BillingPackageDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  type: BillingPackageType;
  title: string;
  referenceMonth: string | null; // YYYY-MM
  totalSessions: number | null;
  usedSessions: number;
  totalPriceCents: number;
  status: BillingPackageStatus;
  startsOn: string; // YYYY-MM-DD
  expiresOn: string | null; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export type FinancialEntrySourceType = "SESSION" | "PACKAGE" | "MANUAL";
export type FinancialEntryStatus = "PENDING" | "PAID" | "WAIVED";
export type PaymentMethod = "PIX" | "TRANSFER" | "CASH" | "CARD" | "OTHER";

export interface FinancialEntryDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  sessionId: string | null;
  billingPackageId: string | null;
  sourceType: FinancialEntrySourceType;
  description: string;
  competenceMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  amountCents: number;
  status: FinancialEntryStatus;
  paidDate: string | null; // YYYY-MM-DD
  paidAt: string | null;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  whatsappBillingSentAt: string | null;
  receitaSaudeLaunched: boolean;
  receitaSaudeLaunchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | "RENT_SUBLEASE"
  | "UTILITIES_INTERNET"
  | "CRP_COUNCIL"
  | "SUPERVISION_TRAINING"
  | "SOFTWARE_TOOLS"
  | "OFFICE_SUPPLIES"
  | "ACCOUNTING_SERVICES"
  | "MARKETING"
  | "OTHER";

export interface ClinicExpenseDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  authorUserId: string;
  competenceMonth: string; // YYYY-MM (cash basis from paidDate)
  paidDate: string; // YYYY-MM-DD
  category: ExpenseCategory;
  description: string;
  amountCents: number;
  deductible: boolean;
  isRecurringFixed: boolean;
  supplierName: string | null;
  receiptRef: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CfpDocumentType =
  | "PSYCHOLOGICAL_CERTIFICATE"
  | "PSYCHOLOGICAL_REPORT"
  | "PSYCHOLOGICAL_ASSESSMENT_REPORT"
  | "PSYCHOLOGICAL_OPINION";

export type CfpDocumentStatus = "DRAFT" | "FINALIZED";

export interface CfpDocumentDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  authorUserId: string;
  authorNameSnapshot: string;
  authorCrpSnapshot: string;
  organizationNameSnapshot: string;
  patientNameSnapshot: string;
  patientSocialNameSnapshot: string | null;
  type: CfpDocumentType;
  status: CfpDocumentStatus;
  documentCode: string;
  issueDate: string; // YYYY-MM-DD
  title: string;
  requester: string;
  purpose: string;
  // Art. 10 — Atestado Psicológico
  certificateStatement: string | null;
  cidCode: string | null;
  leaveDays: number | null;
  validityNote: string | null;
  // Art. 11 / 13 / 14 — Relatório, Laudo (6 itens) e Parecer (5 itens)
  reportDemandDescription: string | null;
  reportProcedure: string | null;
  reportAnalysis: string | null;
  reportConclusion: string | null;
  reportReferences?: string | null;
  finalizedAt: string | null;
  contentSha256: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TherapeuticContractStatus =
  | "PENDING_SIGNATURE"
  | "SIGNED"
  | "REVOKED";

export interface TherapeuticContractDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  authorUserId: string;
  contractCode: string;
  title: string;
  version: string;
  organizationNameSnapshot: string;
  psychologistNameSnapshot: string;
  psychologistCrpSnapshot: string;
  patientNameSnapshot: string;
  patientSocialNameSnapshot: string | null;
  renderedBody: string;
  status: TherapeuticContractStatus;
  publicToken: string | null;
  expiresAt: string;
  signedAt: string | null;
  signerFullName: string | null;
  signerCpfDigits: string | null;
  acceptedTerms: boolean;
  acceptedLgpdVersion: string | null;
  contentSha256: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicContractDoc extends Record<string, unknown> {
  token: string;
  contractId: string;
  organizationId: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string;
  patientId: string;
  patientNamePrefill: string;
  contractCode: string;
  title: string;
  version: string;
  renderedBody: string;
  expiresAt: string;
  expiresAtMs: number;
  signedAt: string | null;
  signerFullName: string | null;
  signerCpfDigits: string | null;
  acceptedTerms: boolean;
  acceptedLgpdVersion: string | null;
  contentSha256: string | null;
  createdAt: string;
}

export type ClinicalScaleCode = "PHQ9" | "GAD7" | "DASS21";

export type ClinicalAssessmentStatus = "PENDING_PATIENT" | "COMPLETED";
export type ClinicalAssessmentSource = "IN_SESSION" | "PATIENT_LINK";
export type AssessmentSeverityTone = "success" | "warning" | "danger" | "neutral";

export interface AssessmentSubscaleScore {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  severityLabel: string;
  severityTone: AssessmentSeverityTone;
}

export interface ClinicalAssessmentDoc extends Record<string, unknown> {
  id: string;
  organizationId: string;
  patientId: string;
  authorUserId: string;
  sessionId: string | null;
  scaleCode: ClinicalScaleCode;
  scaleName: string;
  status: ClinicalAssessmentStatus;
  source: ClinicalAssessmentSource;
  appliedDate: string; // YYYY-MM-DD
  publicToken: string | null;
  expiresAt: string | null;
  answers: Record<string, number> | null;
  totalScore: number | null;
  maxScore: number;
  severityLabel: string | null;
  severityTone: AssessmentSeverityTone | null;
  subscales: AssessmentSubscaleScore[];
  riskAlertTriggered: boolean;
  riskAlertNote: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAssessmentDoc extends Record<string, unknown> {
  token: string;
  assessmentId: string;
  organizationId: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string | null;
  patientId: string;
  patientFirstName: string;
  scaleCode: ClinicalScaleCode;
  scaleName: string;
  expiresAt: string;
  expiresAtMs: number;
  submittedAt: string | null;
  answers: Record<string, number> | null;
  createdAt: string;
}
