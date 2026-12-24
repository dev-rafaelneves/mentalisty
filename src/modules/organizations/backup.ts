import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  AuditLogDoc,
  BillingPackageDoc,
  CfpDocumentDoc,
  ClinicalAssessmentDoc,
  ClinicExpenseDoc,
  ClinicalEvolutionAddendumDoc,
  ClinicalEvolutionDoc,
  FinancialEntryDoc,
  OrganizationDoc,
  OrganizationMemberDoc,
  OrganizationSettingsDoc,
  OrganizationSubscriptionDoc,
  PatientAnamnesisDoc,
  PatientDoc,
  PrivateNoteDoc,
  PsychologistProfileDoc,
  RecurrenceRuleDoc,
  ScheduleBlockDoc,
  SessionDoc,
  TherapeuticContractDoc,
} from "@/lib/firebase/types";
import { sha256Hex } from "@/lib/id";

export interface BackupActorContext {
  userId: string;
  organizationId: string;
}

export interface WorkspaceBackupCounts {
  patients: number;
  anamneses: number;
  recurrenceRules: number;
  sessions: number;
  scheduleBlocks?: number;
  clinicalEvolutions: number;
  clinicalAddendums: number;
  privateNotes: number;
  billingPackages: number;
  financialEntries: number;
  clinicExpenses?: number;
  cfpDocuments?: number;
  therapeuticContracts?: number;
  clinicalAssessments?: number;
  auditLogs: number;
}

export interface WorkspaceBackupPayload {
  schemaVersion: "mentalisty-backup-v1";
  exportedAt: string;
  exportedByUserId: string;
  includePrivateNotes: boolean;
  counts: WorkspaceBackupCounts;
  data: {
    organization: OrganizationDoc | null;
    profile: PsychologistProfileDoc | null;
    settings: OrganizationSettingsDoc | null;
    subscription: OrganizationSubscriptionDoc | null;
    patients: PatientDoc[];
    anamneses: PatientAnamnesisDoc[];
    recurrenceRules: RecurrenceRuleDoc[];
    sessions: SessionDoc[];
    scheduleBlocks?: ScheduleBlockDoc[];
    clinicalEvolutions: Array<
      ClinicalEvolutionDoc & { addendums: ClinicalEvolutionAddendumDoc[] }
    >;
    privateNotes: PrivateNoteDoc[];
    billingPackages: BillingPackageDoc[];
    financialEntries: FinancialEntryDoc[];
    clinicExpenses?: ClinicExpenseDoc[];
    cfpDocuments?: CfpDocumentDoc[];
    therapeuticContracts?: TherapeuticContractDoc[];
    clinicalAssessments?: ClinicalAssessmentDoc[];
    auditLogs: AuditLogDoc[];
  };
}

export interface WorkspaceBackupEnvelope {
  payload: WorkspaceBackupPayload;
  sha256Checksum: string;
}

export async function exportWorkspaceBackup(
  ctx: BackupActorContext,
  options?: { includePrivateNotes?: boolean },
  store: MentalistyStore = getStore(),
): Promise<WorkspaceBackupEnvelope> {
  const member = await store.getDoc<OrganizationMemberDoc>(
    `organizations/${ctx.organizationId}/members/${ctx.userId}`,
  );
  if (!member) {
    throw new Error("Acesso negado: você não é membro deste consultório.");
  }

  const includePrivateNotes = options?.includePrivateNotes ?? true;

  const [
    organization,
    profile,
    settings,
    subscription,
    patients,
    anamneses,
    recurrenceRules,
    sessions,
    scheduleBlocks,
    rawEvolutions,
    privateNotes,
    billingPackages,
    financialEntries,
    clinicExpenses,
    cfpDocuments,
    therapeuticContracts,
    clinicalAssessments,
    auditLogs,
  ] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
    store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${ctx.userId}`),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<OrganizationSubscriptionDoc>(
      `organizations/${ctx.organizationId}/subscription/current`,
    ),
    store.listCollection<PatientDoc>(
      `organizations/${ctx.organizationId}/patients`,
    ),
    store.listCollection<PatientAnamnesisDoc>(
      `organizations/${ctx.organizationId}/anamneses`,
    ),
    store.listCollection<RecurrenceRuleDoc>(
      `organizations/${ctx.organizationId}/recurrence_rules`,
    ),
    store.listCollection<SessionDoc>(
      `organizations/${ctx.organizationId}/sessions`,
    ),
    store.listCollection<ScheduleBlockDoc>(
      `organizations/${ctx.organizationId}/schedule_blocks`,
    ),
    store.listCollection<ClinicalEvolutionDoc>(
      `organizations/${ctx.organizationId}/clinical_evolutions`,
    ),
    includePrivateNotes
      ? store.listCollection<PrivateNoteDoc>(
          `organizations/${ctx.organizationId}/private_notes`,
          [{ field: "authorUserId", value: ctx.userId }],
        )
      : Promise.resolve([] as Array<PrivateNoteDoc & { id: string }>),
    store.listCollection<BillingPackageDoc>(
      `organizations/${ctx.organizationId}/billing_packages`,
    ),
    store.listCollection<FinancialEntryDoc>(
      `organizations/${ctx.organizationId}/financial_entries`,
    ),
    store.listCollection<ClinicExpenseDoc>(
      `organizations/${ctx.organizationId}/clinic_expenses`,
    ),
    store.listCollection<CfpDocumentDoc>(
      `organizations/${ctx.organizationId}/cfp_documents`,
    ),
    store.listCollection<TherapeuticContractDoc>(
      `organizations/${ctx.organizationId}/therapeutic_contracts`,
    ),
    store.listCollection<ClinicalAssessmentDoc>(
      `organizations/${ctx.organizationId}/clinical_assessments`,
    ),
    store.listCollection<AuditLogDoc>(
      `organizations/${ctx.organizationId}/audit_logs`,
    ),
  ]);

  let totalAddendums = 0;
  const clinicalEvolutions = await Promise.all(
    rawEvolutions
      .sort((a, b) => a.evolutionDate.localeCompare(b.evolutionDate))
      .map(async (evo) => {
        const addendums =
          evo.status === "FINALIZED"
            ? (
                await store.listCollection<ClinicalEvolutionAddendumDoc>(
                  `organizations/${ctx.organizationId}/clinical_evolutions/${evo.id}/addendums`,
                )
              ).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            : [];
        totalAddendums += addendums.length;
        return {
          ...evo,
          addendums,
        };
      }),
  );

  const counts: WorkspaceBackupCounts = {
    patients: patients.length,
    anamneses: anamneses.length,
    recurrenceRules: recurrenceRules.length,
    sessions: sessions.length,
    scheduleBlocks: scheduleBlocks.length,
    clinicalEvolutions: clinicalEvolutions.length,
    clinicalAddendums: totalAddendums,
    privateNotes: privateNotes.length,
    billingPackages: billingPackages.length,
    financialEntries: financialEntries.length,
    clinicExpenses: clinicExpenses.length,
    cfpDocuments: cfpDocuments.length,
    therapeuticContracts: therapeuticContracts.length,
    clinicalAssessments: clinicalAssessments.length,
    auditLogs: auditLogs.length,
  };

  const payload: WorkspaceBackupPayload = {
    schemaVersion: "mentalisty-backup-v1",
    exportedAt: new Date().toISOString(),
    exportedByUserId: ctx.userId,
    includePrivateNotes,
    counts,
    data: {
      organization,
      profile,
      settings,
      subscription,
      patients: patients.sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR")),
      anamneses,
      recurrenceRules,
      sessions: sessions.sort((a, b) => a.startsAtMs - b.startsAtMs),
      scheduleBlocks,
      clinicalEvolutions,
      privateNotes: privateNotes.sort((a, b) => a.noteDate.localeCompare(b.noteDate)),
      billingPackages,
      financialEntries: financialEntries.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      clinicExpenses: clinicExpenses.sort((a, b) => a.paidDate.localeCompare(b.paidDate)),
      cfpDocuments: cfpDocuments.sort((a, b) => a.issueDate.localeCompare(b.issueDate)),
      therapeuticContracts: therapeuticContracts.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      clinicalAssessments: clinicalAssessments.sort((a, b) => a.appliedDate.localeCompare(b.appliedDate)),
      auditLogs: auditLogs.sort((a, b) => b.createdAtMs - a.createdAtMs),
    },
  };

  const sha256Checksum = await sha256Hex(JSON.stringify(payload));

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "WORKSPACE_BACKUP_EXPORTED",
      resourceType: "organization",
      resourceId: ctx.organizationId,
      metadata: {
        includePrivateNotes,
        patientsCount: counts.patients,
        evolutionsCount: counts.clinicalEvolutions,
        privateNotesCount: counts.privateNotes,
        financialEntriesCount: counts.financialEntries,
        checksumPrefix: sha256Checksum.slice(0, 12),
      },
    },
    store,
  );

  return {
    payload,
    sha256Checksum,
  };
}

export async function verifyWorkspaceBackupIntegrity(
  envelope: WorkspaceBackupEnvelope,
): Promise<boolean> {
  if (!envelope?.payload || !envelope.sha256Checksum) return false;
  const computed = await sha256Hex(JSON.stringify(envelope.payload));
  return computed === envelope.sha256Checksum;
}

export function downloadWorkspaceBackupJson(
  envelope: WorkspaceBackupEnvelope,
  orgSlug = "consultorio",
): void {
  if (typeof window === "undefined") return;
  const dateStamp = envelope.payload.exportedAt.slice(0, 10);
  const safeSlug = orgSlug.replace(/[^a-z0-9-_]/gi, "-").toLowerCase();
  const filename = `mentalisty-backup-${safeSlug}-${dateStamp}.json`;
  const jsonText = JSON.stringify(envelope, null, 2);
  const blob = new Blob([jsonText], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
