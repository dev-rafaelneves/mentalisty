import { auditLog } from "@/lib/audit";
import { escapeCsvCell } from "@/lib/security";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  BillingPackageDoc,
  BillingPackageStatus,
  BillingPackageType,
  FinancialEntryDoc,
  FinancialEntrySourceType,
  FinancialEntryStatus,
  OrganizationDoc,
  OrganizationSettingsDoc,
  PatientDoc,
  PaymentMethod,
  PsychologistProfileDoc,
  PsychologistTaxRegime,
  SessionDoc,
  UserDoc,
} from "@/lib/firebase/types";
import { createUuid } from "@/lib/id";
import {
  formatCpf,
  parseBrlToCents,
  resolvePsychologistDisplayName,
} from "@/lib/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
  formatTimeInTz,
} from "@/modules/scheduling/date-utils";
import {
  createBillingPackageSchema,
  createManualFinancialEntrySchema,
  formatDateKeyBr,
  markEntryPaidSchema,
  PAYMENT_METHOD_LABELS,
  resolveDisplayStatus,
  type CreateBillingPackageInput,
  type CreateManualFinancialEntryInput,
  type FinancialDisplayStatus,
  type MarkEntryPaidInput,
} from "./validators";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FinanceActorContext {
  userId: string;
  organizationId: string;
}

export class FinanceNotFoundError extends Error {
  constructor(message = "Registro financeiro não encontrado neste consultório.") {
    super(message);
    this.name = "FinanceNotFoundError";
  }
}

export class InvalidFinanceOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidFinanceOperationError";
  }
}

function assertValidUuid(id: string): void {
  if (!UUID_REGEX.test(id)) {
    throw new FinanceNotFoundError();
  }
}

function getTodayDateKey(): string {
  return formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
}

async function assertPatientInOrganization(
  organizationId: string,
  patientId: string,
  store: MentalistyStore,
): Promise<PatientDoc> {
  assertValidUuid(patientId);
  const patient = await store.getDoc<PatientDoc>(
    `organizations/${organizationId}/patients/${patientId}`,
  );
  if (!patient || patient.organizationId !== organizationId) {
    throw new FinanceNotFoundError("Paciente não encontrado neste consultório.");
  }
  return patient;
}

async function recomputePackageUsage(
  organizationId: string,
  packageId: string,
  store: MentalistyStore,
): Promise<BillingPackageDoc | null> {
  const pkg = await store.getDoc<BillingPackageDoc>(
    `organizations/${organizationId}/billing_packages/${packageId}`,
  );
  if (!pkg) return null;

  const linkedSessions = await store.listCollection<SessionDoc>(
    `organizations/${organizationId}/sessions`,
    [{ field: "billingPackageId", value: packageId }],
  );

  const chargeableUsedCount = linkedSessions.filter(
    (s) => s.status === "COMPLETED" || s.status === "NO_SHOW_CHARGED",
  ).length;

  let nextStatus: BillingPackageStatus = pkg.status;
  if (pkg.status !== "ARCHIVED") {
    if (pkg.totalSessions !== null && chargeableUsedCount >= pkg.totalSessions) {
      nextStatus = "COMPLETED";
    } else {
      nextStatus = "ACTIVE";
    }
  }

  const nowIso = new Date().toISOString();
  await store.updateDoc<BillingPackageDoc>(
    `organizations/${organizationId}/billing_packages/${packageId}`,
    {
      usedSessions: chargeableUsedCount,
      status: nextStatus,
      updatedAt: nowIso,
    },
  );

  return {
    ...pkg,
    usedSessions: chargeableUsedCount,
    status: nextStatus,
    updatedAt: nowIso,
  };
}

// =============================================================================
// Agenda -> Financeiro Automatic Synchronization
// =============================================================================

export async function syncSessionBilling(
  ctx: FinanceActorContext,
  sessionId: string,
  store: MentalistyStore = getStore(),
): Promise<{
  outcome:
    | "PACKAGE_CONSUMED"
    | "ENTRY_CREATED"
    | "ENTRY_REACTIVATED"
    | "ENTRY_KEPT"
    | "ENTRY_WAIVED"
    | "NOOP";
  entryId: string | null;
  billingPackageId: string | null;
}> {
  const session = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!session || session.organizationId !== ctx.organizationId) {
    return { outcome: "NOOP", entryId: null, billingPackageId: null };
  }

  const isChargeable =
    session.status === "COMPLETED" || session.status === "NO_SHOW_CHARGED";

  const existingEntries = await store.listCollection<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries`,
    [{ field: "sessionId", value: session.id }],
  );
  const existingEntry = existingEntries[0] ?? null;

  const startsAtDate = new Date(session.startsAt);
  const sessionDateKey = formatDateKeyInTz(startsAtDate, DEFAULT_TIMEZONE);
  const sessionTime = formatTimeInTz(startsAtDate, DEFAULT_TIMEZONE);
  const sessionMonth = sessionDateKey.slice(0, 7);
  const nowIso = new Date().toISOString();

  if (!isChargeable) {
    // Release package link if session was previously linked to a package
    if (session.billingPackageId) {
      const previousPkgId = session.billingPackageId;
      await store.updateDoc<SessionDoc>(
        `organizations/${ctx.organizationId}/sessions/${session.id}`,
        { billingPackageId: null, updatedAt: nowIso },
      );
      await recomputePackageUsage(ctx.organizationId, previousPkgId, store);
    }

    // Waive pending individual entry (never delete physically, never auto-void PAID)
    if (existingEntry && existingEntry.status === "PENDING") {
      await store.updateDoc<FinancialEntryDoc>(
        `organizations/${ctx.organizationId}/financial_entries/${existingEntry.id}`,
        {
          status: "WAIVED",
          updatedAt: nowIso,
        },
      );
      return {
        outcome: "ENTRY_WAIVED",
        entryId: existingEntry.id,
        billingPackageId: null,
      };
    }

    return {
      outcome: "NOOP",
      entryId: existingEntry?.id ?? null,
      billingPackageId: null,
    };
  }

  // Session IS chargeable (COMPLETED or NO_SHOW_CHARGED):
  // 1. Already linked to a package? Just refresh package usage & waive any stray pending entry.
  if (session.billingPackageId) {
    await recomputePackageUsage(
      ctx.organizationId,
      session.billingPackageId,
      store,
    );
    if (existingEntry && existingEntry.status === "PENDING") {
      await store.updateDoc<FinancialEntryDoc>(
        `organizations/${ctx.organizationId}/financial_entries/${existingEntry.id}`,
        { status: "WAIVED", updatedAt: nowIso },
      );
    }
    return {
      outcome: "PACKAGE_CONSUMED",
      entryId: null,
      billingPackageId: session.billingPackageId,
    };
  }

  // 2. Check if patient has an ACTIVE eligible package/monthly plan covering this session
  if (!existingEntry || existingEntry.status !== "PAID") {
    const patientPackages = await store.listCollection<BillingPackageDoc>(
      `organizations/${ctx.organizationId}/billing_packages`,
      [{ field: "patientId", value: session.patientId }],
    );

    const eligiblePackage = patientPackages
      .filter((pkg) => {
        if (pkg.status !== "ACTIVE") return false;
        if (pkg.expiresOn && sessionDateKey > pkg.expiresOn) return false;
        if (
          pkg.type === "MONTHLY_PLAN" &&
          pkg.referenceMonth &&
          pkg.referenceMonth !== sessionMonth
        ) {
          return false;
        }
        if (
          pkg.totalSessions !== null &&
          pkg.usedSessions >= pkg.totalSessions
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];

    if (eligiblePackage) {
      await store.updateDoc<SessionDoc>(
        `organizations/${ctx.organizationId}/sessions/${session.id}`,
        {
          billingPackageId: eligiblePackage.id,
          updatedAt: nowIso,
        },
      );
      await recomputePackageUsage(ctx.organizationId, eligiblePackage.id, store);

      if (existingEntry && existingEntry.status === "PENDING") {
        await store.updateDoc<FinancialEntryDoc>(
          `organizations/${ctx.organizationId}/financial_entries/${existingEntry.id}`,
          { status: "WAIVED", updatedAt: nowIso },
        );
      }

      return {
        outcome: "PACKAGE_CONSUMED",
        entryId: null,
        billingPackageId: eligiblePackage.id,
      };
    }
  }

  // 3. Per-session billing: create or reactivate individual entry (never duplicate)
  const description =
    session.status === "NO_SHOW_CHARGED"
      ? `Falta cobrada — ${formatDateKeyBr(sessionDateKey)} às ${sessionTime}`
      : `Sessão — ${formatDateKeyBr(sessionDateKey)} às ${sessionTime}`;

  if (existingEntry) {
    if (existingEntry.status === "PAID") {
      return {
        outcome: "ENTRY_KEPT",
        entryId: existingEntry.id,
        billingPackageId: null,
      };
    }
    if (existingEntry.status === "WAIVED") {
      await store.updateDoc<FinancialEntryDoc>(
        `organizations/${ctx.organizationId}/financial_entries/${existingEntry.id}`,
        {
          status: "PENDING",
          amountCents: session.priceCents,
          description,
          updatedAt: nowIso,
        },
      );
      return {
        outcome: "ENTRY_REACTIVATED",
        entryId: existingEntry.id,
        billingPackageId: null,
      };
    }

    await store.updateDoc<FinancialEntryDoc>(
      `organizations/${ctx.organizationId}/financial_entries/${existingEntry.id}`,
      {
        amountCents: session.priceCents,
        description,
        updatedAt: nowIso,
      },
    );
    return {
      outcome: "ENTRY_KEPT",
      entryId: existingEntry.id,
      billingPackageId: null,
    };
  }

  const entryId = createUuid();
  const doc: FinancialEntryDoc = {
    id: entryId,
    organizationId: ctx.organizationId,
    patientId: session.patientId,
    sessionId: session.id,
    billingPackageId: null,
    sourceType: "SESSION",
    description,
    competenceMonth: sessionMonth,
    dueDate: sessionDateKey,
    amountCents: session.priceCents,
    status: "PENDING",
    paidDate: null,
    paidAt: null,
    paymentMethod: null,
    notes: null,
    whatsappBillingSentAt: null,
    receitaSaudeLaunched: false,
    receitaSaudeLaunchedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.setDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
    doc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "FINANCIAL_ENTRY_CREATED",
      resourceType: "financial_entry",
      resourceId: entryId,
      metadata: {
        patientId: session.patientId,
        sessionId: session.id,
        sourceType: "SESSION",
        amountCents: session.priceCents,
      },
    },
    store,
  );

  return {
    outcome: "ENTRY_CREATED",
    entryId,
    billingPackageId: null,
  };
}

// =============================================================================
// View Types
// =============================================================================

export interface BillingPackageView {
  id: string;
  patientId: string;
  patientName: string;
  patientSocialName: string | null;
  type: BillingPackageType;
  title: string;
  referenceMonth: string | null;
  totalSessions: number | null;
  usedSessions: number;
  remainingSessions: number | null;
  totalPriceCents: number;
  status: BillingPackageStatus;
  startsOn: string;
  expiresOn: string | null;
  createdAt: string;
}

export interface FinancialEntryView {
  id: string;
  patientId: string;
  patientName: string;
  patientSocialName: string | null;
  patientPhoneWhatsapp: string | null;
  patientCpfFormatted: string | null;
  payerIsPatient: boolean;
  payerName: string;
  payerCpfFormatted: string | null;
  sessionId: string | null;
  billingPackageId: string | null;
  sourceType: FinancialEntrySourceType;
  description: string;
  competenceMonth: string;
  dueDate: string;
  amountCents: number;
  status: FinancialEntryStatus;
  displayStatus: FinancialDisplayStatus;
  paidDate: string | null;
  paidAt: string | null;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  whatsappBillingSentAt: string | null;
  receitaSaudeLaunched: boolean;
  receitaSaudeLaunchedAt: string | null;
  createdAt: string;
}

export interface MonthlyFinanceOverview {
  monthKey: string;
  summary: {
    receivedCents: number;
    pendingCents: number;
    overdueCents: number;
    projectedCents: number;
    paidCount: number;
    pendingCount: number;
    overdueCount: number;
    projectedSessionsCount: number;
  };
  entries: FinancialEntryView[];
  receitaSaudeRows: FinancialEntryView[];
  packages: BillingPackageView[];
}

export interface PatientPendingBalance {
  pendingCents: number;
  overdueCents: number;
  pendingCount: number;
  overdueCount: number;
}

export interface PaymentReceiptDocument {
  receiptCode: string;
  issuedAt: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string;
  psychologistTaxRegime?: PsychologistTaxRegime;
  psychologistCpfFormatted: string | null;
  psychologistCnpj: string | null;
  payerName: string;
  payerCpfFormatted: string | null;
  beneficiaryName: string;
  beneficiaryCpfFormatted: string | null;
  payerDiffersFromBeneficiary: boolean;
  description: string;
  amountCents: number;
  paidDate: string;
  paymentMethodLabel: string;
}

export interface AttendanceDeclarationDocument {
  issuedAt: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string;
  patientName: string;
  patientSocialName: string | null;
  sessionDateKey: string;
  startTime: string;
  endTime: string;
  modality: "ONLINE" | "IN_PERSON";
}

function hydrateFinancialEntry(
  entry: FinancialEntryDoc,
  patient: PatientDoc | undefined,
  todayDateKey: string,
): FinancialEntryView {
  const patientCpf = patient?.cpfDigits ? formatCpf(patient.cpfDigits) : null;
  const payerIsPatient = patient ? patient.payerIsPatient : true;
  const payerName = payerIsPatient
    ? patient?.fullName ?? "Paciente"
    : patient?.payerName?.trim() || patient?.fullName || "Responsável financeiro";
  const payerCpf = payerIsPatient
    ? patientCpf
    : patient?.payerCpfDigits
      ? formatCpf(patient.payerCpfDigits)
      : null;

  return {
    id: entry.id,
    patientId: entry.patientId,
    patientName: patient?.fullName ?? "Paciente",
    patientSocialName: patient?.socialName ?? null,
    patientPhoneWhatsapp: patient?.phoneWhatsapp ?? null,
    patientCpfFormatted: patientCpf,
    payerIsPatient,
    payerName,
    payerCpfFormatted: payerCpf,
    sessionId: entry.sessionId ?? null,
    billingPackageId: entry.billingPackageId ?? null,
    sourceType: entry.sourceType,
    description: entry.description,
    competenceMonth: entry.competenceMonth,
    dueDate: entry.dueDate,
    amountCents: entry.amountCents,
    status: entry.status,
    displayStatus: resolveDisplayStatus(entry.status, entry.dueDate, todayDateKey),
    paidDate: entry.paidDate ?? null,
    paidAt: entry.paidAt ?? null,
    paymentMethod: entry.paymentMethod ?? null,
    notes: entry.notes ?? null,
    whatsappBillingSentAt: entry.whatsappBillingSentAt ?? null,
    receitaSaudeLaunched: Boolean(entry.receitaSaudeLaunched),
    receitaSaudeLaunchedAt: entry.receitaSaudeLaunchedAt ?? null,
    createdAt: entry.createdAt,
  };
}

// =============================================================================
// Packages & Entries CRUD
// =============================================================================

export async function createBillingPackage(
  ctx: FinanceActorContext,
  rawInput: CreateBillingPackageInput,
  store: MentalistyStore = getStore(),
): Promise<{ packageId: string; entryId: string }> {
  const input = createBillingPackageSchema.parse(rawInput);
  await assertPatientInOrganization(ctx.organizationId, input.patientId, store);

  const totalPriceCents = parseBrlToCents(input.totalPriceBrl);
  if (totalPriceCents <= 0) {
    throw new InvalidFinanceOperationError(
      "Informe um valor maior que R$ 0,00 para o pacote/mensalidade.",
    );
  }

  const nowIso = new Date().toISOString();
  const todayKey = getTodayDateKey();
  const packageId = createUuid();
  const entryId = createUuid();
  const referenceMonth =
    input.referenceMonth?.trim() || input.dueDate.slice(0, 7);

  const pkgDoc: BillingPackageDoc = {
    id: packageId,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    type: input.type,
    title: input.title,
    referenceMonth: input.type === "MONTHLY_PLAN" ? referenceMonth : input.referenceMonth?.trim() || null,
    totalSessions:
      input.type === "SESSION_PACKAGE"
        ? input.totalSessions ?? 4
        : input.totalSessions ?? null,
    usedSessions: 0,
    totalPriceCents,
    status: "ACTIVE",
    startsOn: input.startsOn || todayKey,
    expiresOn: input.expiresOn?.trim() || null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const entryDoc: FinancialEntryDoc = {
    id: entryId,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    sessionId: null,
    billingPackageId: packageId,
    sourceType: "PACKAGE",
    description: input.title,
    competenceMonth: referenceMonth,
    dueDate: input.dueDate,
    amountCents: totalPriceCents,
    status: "PENDING",
    paidDate: null,
    paidAt: null,
    paymentMethod: null,
    notes: null,
    whatsappBillingSentAt: null,
    receitaSaudeLaunched: false,
    receitaSaudeLaunchedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await Promise.all([
    store.setDoc<BillingPackageDoc>(
      `organizations/${ctx.organizationId}/billing_packages/${packageId}`,
      pkgDoc,
    ),
    store.setDoc<FinancialEntryDoc>(
      `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
      entryDoc,
    ),
  ]);

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PACKAGE_CREATED",
      resourceType: "billing_package",
      resourceId: packageId,
      metadata: {
        patientId: input.patientId,
        type: input.type,
        totalSessions: pkgDoc.totalSessions,
        totalPriceCents,
        entryId,
      },
    },
    store,
  );

  return { packageId, entryId };
}

export async function updateBillingPackageStatus(
  ctx: FinanceActorContext,
  packageId: string,
  status: BillingPackageStatus,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidUuid(packageId);
  const existing = await store.getDoc<BillingPackageDoc>(
    `organizations/${ctx.organizationId}/billing_packages/${packageId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError("Pacote não encontrado neste consultório.");
  }

  await store.updateDoc<BillingPackageDoc>(
    `organizations/${ctx.organizationId}/billing_packages/${packageId}`,
    { status, updatedAt: new Date().toISOString() },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PACKAGE_UPDATED",
      resourceType: "billing_package",
      resourceId: packageId,
      metadata: { previousStatus: existing.status, newStatus: status },
    },
    store,
  );
}

export async function createManualFinancialEntry(
  ctx: FinanceActorContext,
  rawInput: CreateManualFinancialEntryInput,
  store: MentalistyStore = getStore(),
): Promise<{ entryId: string }> {
  const input = createManualFinancialEntrySchema.parse(rawInput);
  await assertPatientInOrganization(ctx.organizationId, input.patientId, store);

  const amountCents = parseBrlToCents(input.amountBrl);
  if (amountCents <= 0) {
    throw new InvalidFinanceOperationError(
      "Informe um valor maior que R$ 0,00.",
    );
  }

  const entryId = createUuid();
  const nowIso = new Date().toISOString();

  await store.setDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
    {
      id: entryId,
      organizationId: ctx.organizationId,
      patientId: input.patientId,
      sessionId: null,
      billingPackageId: null,
      sourceType: "MANUAL",
      description: input.description,
      competenceMonth: input.dueDate.slice(0, 7),
      dueDate: input.dueDate,
      amountCents,
      status: "PENDING",
      paidDate: null,
      paidAt: null,
      paymentMethod: null,
      notes: input.notes?.trim() || null,
      whatsappBillingSentAt: null,
      receitaSaudeLaunched: false,
      receitaSaudeLaunchedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "FINANCIAL_ENTRY_CREATED",
      resourceType: "financial_entry",
      resourceId: entryId,
      metadata: {
        patientId: input.patientId,
        sourceType: "MANUAL",
        amountCents,
      },
    },
    store,
  );

  return { entryId };
}

export async function markFinancialEntryPaid(
  ctx: FinanceActorContext,
  entryId: string,
  rawInput: MarkEntryPaidInput,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidUuid(entryId);
  const input = markEntryPaidSchema.parse(rawInput);

  const existing = await store.getDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError();
  }

  const nowIso = new Date().toISOString();
  await store.updateDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
    {
      status: "PAID",
      paidDate: input.paidDate,
      paidAt: nowIso,
      paymentMethod: input.paymentMethod,
      notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "FINANCIAL_ENTRY_PAID",
      resourceType: "financial_entry",
      resourceId: entryId,
      metadata: {
        patientId: existing.patientId,
        amountCents: existing.amountCents,
        paymentMethod: input.paymentMethod,
        paidDate: input.paidDate,
      },
    },
    store,
  );
}

export async function updateFinancialEntryStatus(
  ctx: FinanceActorContext,
  entryId: string,
  nextStatus: "PENDING" | "WAIVED",
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidUuid(entryId);
  const existing = await store.getDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError();
  }

  const nowIso = new Date().toISOString();
  await store.updateDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
    {
      status: nextStatus,
      paidDate: null,
      paidAt: null,
      paymentMethod: null,
      receitaSaudeLaunched: false,
      receitaSaudeLaunchedAt: null,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "FINANCIAL_ENTRY_STATUS_CHANGED",
      resourceType: "financial_entry",
      resourceId: entryId,
      metadata: {
        previousStatus: existing.status,
        newStatus: nextStatus,
      },
    },
    store,
  );
}

export async function markWhatsAppBillingSent(
  ctx: FinanceActorContext,
  entryId: string,
  store: MentalistyStore = getStore(),
): Promise<{ sentAt: Date }> {
  assertValidUuid(entryId);
  const existing = await store.getDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError();
  }

  const sentAt = new Date();
  await store.updateDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
    {
      whatsappBillingSentAt: sentAt.toISOString(),
      updatedAt: sentAt.toISOString(),
    },
  );
  return { sentAt };
}

export async function toggleReceitaSaudeLaunched(
  ctx: FinanceActorContext,
  entryId: string,
  launched: boolean,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidUuid(entryId);
  const existing = await store.getDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError();
  }
  if (existing.status !== "PAID") {
    throw new InvalidFinanceOperationError(
      "Somente lançamentos já pagos podem ser marcados no Receita Saúde.",
    );
  }

  const nowIso = new Date().toISOString();
  await store.updateDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
    {
      receitaSaudeLaunched: launched,
      receitaSaudeLaunchedAt: launched ? nowIso : null,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "RECEITA_SAUDE_MARKED",
      resourceType: "financial_entry",
      resourceId: entryId,
      metadata: { launched },
    },
    store,
  );
}

// =============================================================================
// Monthly Overview, Session Status Helper & Patient Balances
// =============================================================================

export async function getMonthlyFinanceOverview(
  organizationId: string,
  monthKey: string,
  options?: { todayDateKey?: string },
  store: MentalistyStore = getStore(),
): Promise<MonthlyFinanceOverview> {
  const todayDateKey = options?.todayDateKey ?? getTodayDateKey();

  const [allEntries, allPackages, allPatients, allSessions] = await Promise.all([
    store.listCollection<FinancialEntryDoc>(
      `organizations/${organizationId}/financial_entries`,
    ),
    store.listCollection<BillingPackageDoc>(
      `organizations/${organizationId}/billing_packages`,
    ),
    store.listCollection<PatientDoc>(
      `organizations/${organizationId}/patients`,
    ),
    store.listCollection<SessionDoc>(
      `organizations/${organizationId}/sessions`,
    ),
  ]);

  const patientMap = new Map(allPatients.map((p) => [p.id, p]));

  // Entries belonging to this month (by competenceMonth OR paidDate month for cash-basis visibility)
  const monthEntries = allEntries
    .filter(
      (e) =>
        e.competenceMonth === monthKey ||
        (e.status === "PAID" && e.paidDate?.startsWith(monthKey)),
    )
    .map((e) => hydrateFinancialEntry(e, patientMap.get(e.patientId), todayDateKey))
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) return b.dueDate.localeCompare(a.dueDate);
      return b.createdAt.localeCompare(a.createdAt);
    });

  // Receita Saúde uses cash-basis (regime de caixa): paid in monthKey!
  const receitaSaudeRows = allEntries
    .filter(
      (e) =>
        e.status === "PAID" &&
        (e.paidDate ? e.paidDate.startsWith(monthKey) : e.competenceMonth === monthKey),
    )
    .map((e) => hydrateFinancialEntry(e, patientMap.get(e.patientId), todayDateKey))
    .sort((a, b) => (a.paidDate ?? a.dueDate).localeCompare(b.paidDate ?? b.dueDate));

  let receivedCents = 0;
  let pendingCents = 0;
  let overdueCents = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;

  for (const row of receitaSaudeRows) {
    receivedCents += row.amountCents;
    paidCount++;
  }

  for (const entry of monthEntries) {
    if (entry.competenceMonth !== monthKey) continue;
    if (entry.displayStatus === "PENDING") {
      pendingCents += entry.amountCents;
      pendingCount++;
    } else if (entry.displayStatus === "OVERDUE") {
      overdueCents += entry.amountCents;
      overdueCount++;
    }
  }

  // Projected revenue: SCHEDULED/CONFIRMED sessions in monthKey without an existing entry or active package
  const entrySessionIds = new Set(
    allEntries.filter((e) => e.sessionId).map((e) => e.sessionId!),
  );
  const activePackagePatientIds = new Set(
    allPackages
      .filter(
        (p) =>
          p.status === "ACTIVE" &&
          (p.type === "MONTHLY_PLAN"
            ? !p.referenceMonth || p.referenceMonth === monthKey
            : p.totalSessions === null || p.usedSessions < p.totalSessions),
      )
      .map((p) => p.patientId),
  );

  let projectedCents = 0;
  let projectedSessionsCount = 0;
  for (const s of allSessions) {
    if (s.status !== "SCHEDULED" && s.status !== "CONFIRMED") continue;
    const sDateKey = formatDateKeyInTz(new Date(s.startsAt), DEFAULT_TIMEZONE);
    if (!sDateKey.startsWith(monthKey)) continue;
    if (s.billingPackageId || entrySessionIds.has(s.id)) continue;
    if (activePackagePatientIds.has(s.patientId)) continue;
    projectedCents += s.priceCents;
    projectedSessionsCount++;
  }

  const packages: BillingPackageView[] = allPackages
    .map((pkg) => {
      const patient = patientMap.get(pkg.patientId);
      return {
        id: pkg.id,
        patientId: pkg.patientId,
        patientName: patient?.fullName ?? "Paciente",
        patientSocialName: patient?.socialName ?? null,
        type: pkg.type,
        title: pkg.title,
        referenceMonth: pkg.referenceMonth ?? null,
        totalSessions: pkg.totalSessions ?? null,
        usedSessions: pkg.usedSessions,
        remainingSessions:
          pkg.totalSessions !== null
            ? Math.max(0, pkg.totalSessions - pkg.usedSessions)
            : null,
        totalPriceCents: pkg.totalPriceCents,
        status: pkg.status,
        startsOn: pkg.startsOn,
        expiresOn: pkg.expiresOn ?? null,
        createdAt: pkg.createdAt,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    monthKey,
    summary: {
      receivedCents,
      pendingCents,
      overdueCents,
      projectedCents,
      paidCount,
      pendingCount,
      overdueCount,
      projectedSessionsCount,
    },
    entries: monthEntries,
    receitaSaudeRows,
    packages,
  };
}

export async function getPendingBalancesByPatient(
  organizationId: string,
  options?: { todayDateKey?: string },
  store: MentalistyStore = getStore(),
): Promise<Record<string, PatientPendingBalance>> {
  const todayDateKey = options?.todayDateKey ?? getTodayDateKey();
  const entries = await store.listCollection<FinancialEntryDoc>(
    `organizations/${organizationId}/financial_entries`,
  );

  const map: Record<string, PatientPendingBalance> = {};
  for (const e of entries) {
    if (e.status !== "PENDING") continue;
    const current = map[e.patientId] ?? {
      pendingCents: 0,
      overdueCents: 0,
      pendingCount: 0,
      overdueCount: 0,
    };
    const display = resolveDisplayStatus(e.status, e.dueDate, todayDateKey);
    if (display === "OVERDUE") {
      current.overdueCents += e.amountCents;
      current.overdueCount++;
    } else {
      current.pendingCents += e.amountCents;
      current.pendingCount++;
    }
    map[e.patientId] = current;
  }

  return map;
}

export async function getFinancialEntryForSession(
  organizationId: string,
  sessionId: string,
  store: MentalistyStore = getStore(),
): Promise<{
  entry: FinancialEntryView | null;
  coveredByPackage: BillingPackageView | null;
}> {
  const session = await store.getDoc<SessionDoc>(
    `organizations/${organizationId}/sessions/${sessionId}`,
  );
  if (!session) return { entry: null, coveredByPackage: null };

  const patient = await store.getDoc<PatientDoc>(
    `organizations/${organizationId}/patients/${session.patientId}`,
  );

  if (session.billingPackageId) {
    const pkg = await store.getDoc<BillingPackageDoc>(
      `organizations/${organizationId}/billing_packages/${session.billingPackageId}`,
    );
    if (pkg) {
      return {
        entry: null,
        coveredByPackage: {
          id: pkg.id,
          patientId: pkg.patientId,
          patientName: patient?.fullName ?? "Paciente",
          patientSocialName: patient?.socialName ?? null,
          type: pkg.type,
          title: pkg.title,
          referenceMonth: pkg.referenceMonth ?? null,
          totalSessions: pkg.totalSessions ?? null,
          usedSessions: pkg.usedSessions,
          remainingSessions:
            pkg.totalSessions !== null
              ? Math.max(0, pkg.totalSessions - pkg.usedSessions)
              : null,
          totalPriceCents: pkg.totalPriceCents,
          status: pkg.status,
          startsOn: pkg.startsOn,
          expiresOn: pkg.expiresOn ?? null,
          createdAt: pkg.createdAt,
        },
      };
    }
  }

  const entries = await store.listCollection<FinancialEntryDoc>(
    `organizations/${organizationId}/financial_entries`,
    [{ field: "sessionId", value: sessionId }],
  );
  const found = entries[0];
  if (!found) return { entry: null, coveredByPackage: null };

  return {
    entry: hydrateFinancialEntry(
      found,
      patient ?? undefined,
      getTodayDateKey(),
    ),
    coveredByPackage: null,
  };
}

// =============================================================================
// Receita Saúde CSV / TSV Export (Audited, Zero CPF in Audit Logs)
// =============================================================================

export async function exportReceitaSaudeReport(
  ctx: FinanceActorContext,
  monthKey: string,
  store: MentalistyStore = getStore(),
): Promise<{
  monthKey: string;
  rowCount: number;
  missingCpfCount: number;
  csvContent: string;
  tsvContent: string;
}> {
  const overview = await getMonthlyFinanceOverview(
    ctx.organizationId,
    monthKey,
    undefined,
    store,
  );
  const rows = overview.receitaSaudeRows;

  const headers = [
    "Data do Pagamento",
    "Valor Recebido (R$)",
    "CPF do Pagador",
    "Nome do Pagador",
    "CPF do Beneficiário",
    "Nome do Beneficiário",
    "Descrição",
    "Forma de Pagamento",
    "Já Lançado no Receita Saúde",
  ];

  let missingCpfCount = 0;
  const matrix = rows.map((r) => {
    if (!r.payerCpfFormatted || !r.patientCpfFormatted) {
      missingCpfCount++;
    }
    return [
      formatDateKeyBr(r.paidDate ?? r.dueDate),
      (r.amountCents / 100).toFixed(2).replace(".", ","),
      r.payerCpfFormatted ?? "",
      r.payerName,
      r.patientCpfFormatted ?? "",
      r.patientName,
      r.description,
      r.paymentMethod ? PAYMENT_METHOD_LABELS[r.paymentMethod] : "",
      r.receitaSaudeLaunched ? "Sim" : "Não",
    ];
  });

  const csvLines = [
    headers.map(escapeCsvCell).join(";"),
    ...matrix.map((cols) => cols.map(escapeCsvCell).join(";")),
  ];
  const tsvLines = [
    headers.join("\t"),
    ...matrix.map((cols) =>
      cols.map((c) => c.replace(/\t|\r|\n/g, " ")).join("\t"),
    ),
  ];

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "RECEITA_SAUDE_EXPORTED",
      resourceType: "organization",
      resourceId: ctx.organizationId,
      metadata: {
        monthKey,
        rowCount: rows.length,
        missingCpfCount,
      },
    },
    store,
  );

  return {
    monthKey,
    rowCount: rows.length,
    missingCpfCount,
    csvContent: `\uFEFF${csvLines.join("\r\n")}`,
    tsvContent: tsvLines.join("\n"),
  };
}

// =============================================================================
// Official Client-Side PDF Documents (Receipt & CFP Attendance Declaration)
// =============================================================================

export async function buildPaymentReceiptDocument(
  ctx: FinanceActorContext,
  entryId: string,
  store: MentalistyStore = getStore(),
): Promise<PaymentReceiptDocument> {
  assertValidUuid(entryId);
  const entry = await store.getDoc<FinancialEntryDoc>(
    `organizations/${ctx.organizationId}/financial_entries/${entryId}`,
  );
  if (!entry || entry.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError();
  }
  if (entry.status !== "PAID" || !entry.paidDate) {
    throw new InvalidFinanceOperationError(
      "O recibo só pode ser emitido para lançamentos marcados como pagos.",
    );
  }

  const [orgDoc, settingsDoc, userDoc, profileDoc, patientDoc] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<UserDoc>(`users/${ctx.userId}`),
    store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${ctx.userId}`),
    store.getDoc<PatientDoc>(
      `organizations/${ctx.organizationId}/patients/${entry.patientId}`,
    ),
  ]);

  const hydrated = hydrateFinancialEntry(
    entry,
    patientDoc ?? undefined,
    getTodayDateKey(),
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "RECEIPT_GENERATED",
      resourceType: "financial_entry",
      resourceId: entryId,
      metadata: {
        patientId: entry.patientId,
        amountCents: entry.amountCents,
      },
    },
    store,
  );

  return {
    receiptCode: `REC-${entry.id.slice(0, 8).toUpperCase()}`,
    issuedAt: new Date().toISOString(),
    organizationName: orgDoc?.name ?? "Consultório de Psicologia",
    psychologistName: resolvePsychologistDisplayName({
      userName: userDoc?.name,
      userEmail: userDoc?.email,
      pixRecipientName: settingsDoc?.pixRecipientName,
      organizationName: orgDoc?.name,
    }),
    psychologistCrp: profileDoc?.crpNumber ?? "CRP não informado",
    psychologistTaxRegime:
      profileDoc?.taxRegime ?? (profileDoc?.cnpj ? "PJ" : "PF"),
    psychologistCpfFormatted: profileDoc?.cpfDigits
      ? formatCpf(profileDoc.cpfDigits)
      : null,
    psychologistCnpj: profileDoc?.cnpj ?? null,
    payerName: hydrated.payerName,
    payerCpfFormatted: hydrated.payerCpfFormatted,
    beneficiaryName: hydrated.patientName,
    beneficiaryCpfFormatted: hydrated.patientCpfFormatted,
    payerDiffersFromBeneficiary: !hydrated.payerIsPatient,
    description: hydrated.description,
    amountCents: hydrated.amountCents,
    paidDate: entry.paidDate,
    paymentMethodLabel: entry.paymentMethod
      ? PAYMENT_METHOD_LABELS[entry.paymentMethod]
      : "Pagamento confirmado",
  };
}

export async function buildAttendanceDeclarationDocument(
  ctx: FinanceActorContext,
  sessionId: string,
  store: MentalistyStore = getStore(),
): Promise<AttendanceDeclarationDocument> {
  assertValidUuid(sessionId);
  const session = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!session || session.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError("Sessão não encontrada neste consultório.");
  }
  if (session.status !== "COMPLETED") {
    throw new InvalidFinanceOperationError(
      "A Declaração de Comparecimento só pode ser emitida para sessões marcadas como Realizadas.",
    );
  }

  const [orgDoc, settingsDoc, userDoc, profileDoc, patientDoc] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<UserDoc>(`users/${ctx.userId}`),
    store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${ctx.userId}`),
    store.getDoc<PatientDoc>(
      `organizations/${ctx.organizationId}/patients/${session.patientId}`,
    ),
  ]);

  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ATTENDANCE_DECLARATION_GENERATED",
      resourceType: "session",
      resourceId: sessionId,
      metadata: {
        patientId: session.patientId,
      },
    },
    store,
  );

  return {
    issuedAt: new Date().toISOString(),
    organizationName: orgDoc?.name ?? "Consultório de Psicologia",
    psychologistName: resolvePsychologistDisplayName({
      userName: userDoc?.name,
      userEmail: userDoc?.email,
      pixRecipientName: settingsDoc?.pixRecipientName,
      organizationName: orgDoc?.name,
    }),
    psychologistCrp: profileDoc?.crpNumber ?? "CRP não informado",
    patientName: patientDoc?.fullName ?? "Paciente",
    patientSocialName: patientDoc?.socialName ?? null,
    sessionDateKey: formatDateKeyInTz(start, DEFAULT_TIMEZONE),
    startTime: formatTimeInTz(start, DEFAULT_TIMEZONE),
    endTime: formatTimeInTz(end, DEFAULT_TIMEZONE),
    modality: session.modality,
  };
}
