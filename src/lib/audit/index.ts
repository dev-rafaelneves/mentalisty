import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type { AuditLogDoc } from "@/lib/firebase/types";
import { createUuid } from "@/lib/id";

export type AuditAction =
  | "USER_SIGNED_UP"
  | "WORKSPACE_PROVISIONED"
  | "ONBOARDING_COMPLETED"
  | "SETTINGS_UPDATED"
  | "ANAMNESIS_TEMPLATES_UPDATED"
  | "EVOLUTION_TEMPLATES_UPDATED"
  | "PROFILE_UPDATED"
  | "PASSWORD_CHANGED"
  | "EMAIL_VERIFICATION_SENT"
  | "PATIENT_CREATED"
  | "PATIENT_UPDATED"
  | "PATIENT_ARCHIVED"
  | "PATIENT_RESTORED"
  | "ANAMNESIS_VIEWED"
  | "ANAMNESIS_UPDATED"
  | "SESSION_CREATED"
  | "RECURRENCE_CREATED"
  | "SESSION_UPDATED"
  | "SESSION_STATUS_CHANGED"
  | "SESSION_RESCHEDULED"
  | "SESSION_CANCELED"
  | "SCHEDULE_BLOCK_CREATED"
  | "SCHEDULE_BLOCK_DELETED"
  | "CLINICAL_RECORD_VIEWED"
  | "PRIVATE_NOTE_VIEWED"
  | "PRIVATE_NOTE_CREATED"
  | "PRIVATE_NOTE_UPDATED"
  | "PRIVATE_NOTE_ARCHIVED"
  | "EVOLUTION_CREATED"
  | "EVOLUTION_UPDATED"
  | "EVOLUTION_FINALIZED"
  | "EVOLUTION_ADDENDUM_ADDED"
  | "PRONTUARIO_EXPORTED"
  | "PACKAGE_CREATED"
  | "PACKAGE_UPDATED"
  | "FINANCIAL_ENTRY_CREATED"
  | "FINANCIAL_ENTRY_PAID"
  | "FINANCIAL_ENTRY_STATUS_CHANGED"
  | "RECEITA_SAUDE_MARKED"
  | "RECEITA_SAUDE_EXPORTED"
  | "RECEIPT_GENERATED"
  | "ATTENDANCE_DECLARATION_GENERATED"
  | "EXPENSE_CREATED"
  | "EXPENSE_UPDATED"
  | "EXPENSE_ARCHIVED"
  | "EXPENSE_FIXED_REPEATED"
  | "ANNUAL_REPORT_EXPORTED"
  | "CFP_DOCUMENT_CREATED"
  | "CFP_DOCUMENT_UPDATED"
  | "CFP_DOCUMENT_FINALIZED"
  | "CFP_DOCUMENT_EXPORTED"
  | "CONTRACT_TEMPLATE_UPDATED"
  | "CONTRACT_CREATED"
  | "CONTRACT_SIGNED"
  | "CONTRACT_REVOKED"
  | "CONTRACT_EXPORTED"
  | "ASSESSMENT_CREATED"
  | "ASSESSMENT_LINK_CREATED"
  | "ASSESSMENT_SUBMITTED"
  | "WORKSPACE_BACKUP_EXPORTED"
  | "INTAKE_TOKEN_CREATED"
  | "INTAKE_SUBMITTED";

const FORBIDDEN_METADATA_KEYS = new Set([
  "content",
  "plaintext",
  "clinicalcontent",
  "privatenote",
  "procedures",
  "addendum",
  "note",
  "text",
  "answers",
  "password",
  "secret",
  "token",
  "cpf",
  "payercpf",
  "signercpf",
  "signercpfdigits",
  "renderedbody",
  "backupcodes",
]);

export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>,
): Record<string, unknown> | null {
  if (!metadata) return null;
  const clean: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(metadata)) {
    const normalizedKey = key.toLowerCase().replace(/[_-]/g, "");
    if (FORBIDDEN_METADATA_KEYS.has(normalizedKey)) {
      clean[key] = "[REDACTED]";
      continue;
    }

    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      clean[key] =
        typeof value === "string" && value.length > 256
          ? `${value.slice(0, 256)}...`
          : value;
    } else if (Array.isArray(value)) {
      clean[key] = value.slice(0, 20).map((item) =>
        typeof item === "string" ||
        typeof item === "number" ||
        typeof item === "boolean"
          ? item
          : "[OBJECT]",
      );
    } else if (typeof value === "object") {
      clean[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    }
  }

  return clean;
}

export interface AuditLogInput {
  organizationId: string;
  actorUserId?: string | null;
  action: AuditAction;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}

export async function auditLog(
  input: AuditLogInput,
  store: MentalistyStore = getStore(),
): Promise<void> {
  const id = createUuid();
  const now = new Date();

  const doc: AuditLogDoc = {
    id,
    organizationId: input.organizationId,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    metadata: sanitizeAuditMetadata(input.metadata),
    createdAt: now.toISOString(),
    createdAtMs: now.getTime(),
  };

  await store.setDoc<AuditLogDoc>(
    `organizations/${input.organizationId}/audit_logs/${id}`,
    doc,
  );
}

export async function listRecentAuditLogs(
  organizationId: string,
  limit = 25,
  store: MentalistyStore = getStore(),
) {
  const rows = await store.listCollection<AuditLogDoc>(
    `organizations/${organizationId}/audit_logs`,
  );

  return rows
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, limit)
    .map((entry) => ({
      id: entry.id,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      actorUserId: entry.actorUserId,
      metadata: entry.metadata,
      createdAt: new Date(entry.createdAt),
    }));
}
