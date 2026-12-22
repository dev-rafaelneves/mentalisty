import crypto from "node:crypto";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type { AuditLogDoc } from "@/lib/firebase/types";

export type AuditAction =
  | "USER_SIGNED_UP"
  | "WORKSPACE_PROVISIONED"
  | "ONBOARDING_COMPLETED"
  | "SETTINGS_UPDATED"
  | "PROFILE_UPDATED"
  | "TWO_FACTOR_ENABLED"
  | "TWO_FACTOR_DISABLED"
  | "PASSWORD_RESET_REQUESTED"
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
  | "CLINICAL_RECORD_VIEWED"
  | "PRIVATE_NOTE_VIEWED"
  | "EVOLUTION_CREATED"
  | "EVOLUTION_FINALIZED"
  | "EVOLUTION_ADDENDUM_ADDED"
  | "PRONTUARIO_EXPORTED"
  | "RECEITA_SAUDE_EXPORTED"
  | "INTAKE_TOKEN_CREATED"
  | "INTAKE_SUBMITTED";

const FORBIDDEN_METADATA_KEYS = new Set([
  "content",
  "plaintext",
  "clinicalcontent",
  "privatenote",
  "answers",
  "password",
  "secret",
  "token",
  "cpf",
  "payercpf",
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
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function auditLog(
  input: AuditLogInput,
  store: MentalistyStore = getStore(),
): Promise<void> {
  const id = crypto.randomUUID();
  const now = new Date();

  const doc: AuditLogDoc = {
    id,
    organizationId: input.organizationId,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    metadata: sanitizeAuditMetadata(input.metadata),
    ipAddress: input.ipAddress ? input.ipAddress.slice(0, 45) : null,
    userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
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
      ipAddress: entry.ipAddress,
      createdAt: new Date(entry.createdAt),
    }));
}
