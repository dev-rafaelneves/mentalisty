import { z } from "zod";
import { auditLog } from "@/lib/audit";
import { escapeCsvCell } from "@/lib/security";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  ClinicExpenseDoc,
  ExpenseCategory,
  FinancialEntryDoc,
  OrganizationDoc,
  OrganizationSettingsDoc,
  PsychologistProfileDoc,
  PsychologistTaxRegime,
  UserDoc,
} from "@/lib/firebase/types";
import { createUuid } from "@/lib/id";
import {
  formatCpf,
  parseBrlToCents,
  resolvePsychologistDisplayName,
} from "@/lib/validators";
import {
  FinanceNotFoundError,
  InvalidFinanceOperationError,
  type FinanceActorContext,
} from "./service";
import { DATE_KEY_REGEX, MONTH_KEY_REGEX, shiftMonthKey } from "./validators";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "RENT_SUBLEASE",
  "UTILITIES_INTERNET",
  "CRP_COUNCIL",
  "SUPERVISION_TRAINING",
  "SOFTWARE_TOOLS",
  "OFFICE_SUPPLIES",
  "ACCOUNTING_SERVICES",
  "MARKETING",
  "OTHER",
];

export const EXPENSE_CATEGORY_META: Record<
  ExpenseCategory,
  {
    label: string;
    shortLabel: string;
    defaultDeductible: boolean;
    hint: string;
  }
> = {
  RENT_SUBLEASE: {
    label: "Aluguel / Sublocação de Sala",
    shortLabel: "Aluguel / Sala",
    defaultDeductible: true,
    hint: "Aluguel, condomínio, sublocação por período ou coworking clínico.",
  },
  UTILITIES_INTERNET: {
    label: "Energia, Água, Telefone e Internet",
    shortLabel: "Internet / Contas",
    defaultDeductible: true,
    hint: "Contas indispensáveis ao funcionamento do consultório/teleconsulta.",
  },
  CRP_COUNCIL: {
    label: "Anuidade CRP / Conselhos e Taxas",
    shortLabel: "CRP / Taxas",
    defaultDeductible: true,
    hint: "Anuidade do Conselho Regional de Psicologia e contribuições obrigatórias.",
  },
  SUPERVISION_TRAINING: {
    label: "Supervisão Clínica / Congressos",
    shortLabel: "Supervisão / Formação",
    defaultDeductible: true,
    hint: "Supervisão clínica, seminários e eventos técnicos vinculados à atividade.",
  },
  SOFTWARE_TOOLS: {
    label: "Softwares, Prontuário e Ferramentas",
    shortLabel: "Softwares / TI",
    defaultDeductible: true,
    hint: "Plataformas de teleconsulta, prontuário eletrônico e assinatura digital.",
  },
  OFFICE_SUPPLIES: {
    label: "Material de Expediente e Insumos",
    shortLabel: "Material / Insumos",
    defaultDeductible: true,
    hint: "Papelaria, testes psicológicos, livros técnicos e insumos de consumo.",
  },
  ACCOUNTING_SERVICES: {
    label: "Contabilidade e Serviços de Apoio",
    shortLabel: "Contabilidade",
    defaultDeductible: true,
    hint: "Honorários contábeis, limpeza do consultório e serviços terceirizados.",
  },
  MARKETING: {
    label: "Marketing e Divulgação",
    shortLabel: "Marketing",
    defaultDeductible: false,
    hint: "Anúncios, site ou identidade visual (confirme dedutibilidade com seu contador).",
  },
  OTHER: {
    label: "Outras Despesas do Consultório",
    shortLabel: "Outras",
    defaultDeductible: false,
    hint: "Demais gastos operacionais do consultório.",
  },
};

export const createClinicExpenseSchema = z.object({
  paidDate: z
    .string()
    .regex(DATE_KEY_REGEX, "Informe uma data de pagamento válida."),
  category: z.enum([
    "RENT_SUBLEASE",
    "UTILITIES_INTERNET",
    "CRP_COUNCIL",
    "SUPERVISION_TRAINING",
    "SOFTWARE_TOOLS",
    "OFFICE_SUPPLIES",
    "ACCOUNTING_SERVICES",
    "MARKETING",
    "OTHER",
  ]),
  description: z
    .string()
    .trim()
    .min(2, "Informe uma descrição para a despesa (mín. 2 caracteres).")
    .max(160, "Máximo de 160 caracteres."),
  amountBrl: z.string().trim().min(1, "Informe o valor da despesa."),
  deductible: z.boolean().default(true),
  isRecurringFixed: z.boolean().default(false),
  supplierName: z.string().trim().max(120).optional().or(z.literal("")),
  receiptRef: z.string().trim().max(80).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export type CreateClinicExpenseInput = z.infer<
  typeof createClinicExpenseSchema
>;

export interface ExpenseMonthlySummary {
  totalExpensesCents: number;
  deductibleExpensesCents: number;
  nonDeductibleExpensesCents: number;
  activeCount: number;
  fixedCount: number;
  archivedCount: number;
}

export interface AnnualMonthRow {
  monthKey: string; // YYYY-MM
  monthNumber: number; // 1..12
  monthLabel: string;
  monthShort: string;
  grossReceivedCents: number;
  receivedCount: number;
  receitaSaudeLaunchedCount: number;
  totalExpensesCents: number;
  deductibleExpensesCents: number;
  nonDeductibleExpensesCents: number;
  taxableBaseCents: number; // max(0, grossReceivedCents - deductibleExpensesCents)
  netResultCents: number; // grossReceivedCents - totalExpensesCents
}

export interface AnnualCategoryBreakdown {
  category: ExpenseCategory;
  label: string;
  shortLabel: string;
  count: number;
  deductibleCents: number;
  nonDeductibleCents: number;
  totalCents: number;
}

export interface AnnualFinanceReport {
  year: number;
  generatedAt: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string;
  psychologistTaxRegime?: PsychologistTaxRegime;
  psychologistCpfFormatted: string | null;
  psychologistCnpj: string | null;
  months: AnnualMonthRow[];
  totals: {
    grossReceivedCents: number;
    receivedCount: number;
    receitaSaudeLaunchedCount: number;
    totalExpensesCents: number;
    deductibleExpensesCents: number;
    nonDeductibleExpensesCents: number;
    taxableBaseCents: number;
    netResultCents: number;
  };
  byCategory: AnnualCategoryBreakdown[];
}

const MONTH_LABELS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const MONTH_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function clampDateToMonth(targetMonthKey: string, sourceDateKey: string): string {
  const [y, m] = targetMonthKey.split("-").map(Number);
  const sourceDay = Number(sourceDateKey.split("-")[2] || "1");
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const clampedDay = Math.min(Math.max(1, sourceDay), lastDayOfMonth);
  return `${targetMonthKey}-${String(clampedDay).padStart(2, "0")}`;
}

function buildExpenseDedupeKey(expense: {
  category: ExpenseCategory;
  description: string;
  amountCents: number;
}): string {
  return `${expense.category}::${expense.description.trim().toLowerCase()}::${expense.amountCents}`;
}

function assertValidExpenseId(id: string): void {
  if (!UUID_REGEX.test(id)) {
    throw new FinanceNotFoundError("Despesa não encontrada neste consultório.");
  }
}

export async function listClinicExpensesForMonth(
  organizationId: string,
  monthKey: string,
  options?: { includeArchived?: boolean },
  store: MentalistyStore = getStore(),
): Promise<{
  expenses: ClinicExpenseDoc[];
  summary: ExpenseMonthlySummary;
}> {
  const all = await store.listCollection<ClinicExpenseDoc>(
    `organizations/${organizationId}/clinic_expenses`,
  );

  const monthAll = all
    .filter((e) => e.competenceMonth === monthKey || e.paidDate.startsWith(monthKey))
    .sort((a, b) => {
      if (a.paidDate !== b.paidDate) return b.paidDate.localeCompare(a.paidDate);
      return b.createdAt.localeCompare(a.createdAt);
    });

  let totalExpensesCents = 0;
  let deductibleExpensesCents = 0;
  let nonDeductibleExpensesCents = 0;
  let activeCount = 0;
  let fixedCount = 0;
  let archivedCount = 0;

  for (const exp of monthAll) {
    if (exp.archivedAt) {
      archivedCount++;
      continue;
    }
    activeCount++;
    totalExpensesCents += exp.amountCents;
    if (exp.deductible) {
      deductibleExpensesCents += exp.amountCents;
    } else {
      nonDeductibleExpensesCents += exp.amountCents;
    }
    if (exp.isRecurringFixed) {
      fixedCount++;
    }
  }

  const expenses = options?.includeArchived
    ? monthAll
    : monthAll.filter((e) => !e.archivedAt);

  return {
    expenses,
    summary: {
      totalExpensesCents,
      deductibleExpensesCents,
      nonDeductibleExpensesCents,
      activeCount,
      fixedCount,
      archivedCount,
    },
  };
}

export async function createClinicExpense(
  ctx: FinanceActorContext,
  rawInput: CreateClinicExpenseInput,
  store: MentalistyStore = getStore(),
): Promise<ClinicExpenseDoc> {
  const input = createClinicExpenseSchema.parse(rawInput);
  const amountCents = parseBrlToCents(input.amountBrl);
  if (amountCents <= 0) {
    throw new InvalidFinanceOperationError(
      "Informe um valor maior que R$ 0,00 para a despesa.",
    );
  }

  const id = createUuid();
  const nowIso = new Date().toISOString();
  const competenceMonth = input.paidDate.slice(0, 7);

  const doc: ClinicExpenseDoc = {
    id,
    organizationId: ctx.organizationId,
    authorUserId: ctx.userId,
    competenceMonth,
    paidDate: input.paidDate,
    category: input.category,
    description: input.description,
    amountCents,
    deductible: input.deductible,
    isRecurringFixed: input.isRecurringFixed,
    supplierName: input.supplierName?.trim() || null,
    receiptRef: input.receiptRef?.trim() || null,
    notes: input.notes?.trim() || null,
    archivedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.setDoc<ClinicExpenseDoc>(
    `organizations/${ctx.organizationId}/clinic_expenses/${id}`,
    doc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EXPENSE_CREATED",
      resourceType: "clinic_expense",
      resourceId: id,
      metadata: {
        category: doc.category,
        competenceMonth,
        amountCents,
        deductible: doc.deductible,
        isRecurringFixed: doc.isRecurringFixed,
      },
    },
    store,
  );

  return doc;
}

export async function updateClinicExpense(
  ctx: FinanceActorContext,
  expenseId: string,
  rawInput: CreateClinicExpenseInput,
  store: MentalistyStore = getStore(),
): Promise<ClinicExpenseDoc> {
  assertValidExpenseId(expenseId);
  const existing = await store.getDoc<ClinicExpenseDoc>(
    `organizations/${ctx.organizationId}/clinic_expenses/${expenseId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError("Despesa não encontrada neste consultório.");
  }

  const input = createClinicExpenseSchema.parse(rawInput);
  const amountCents = parseBrlToCents(input.amountBrl);
  if (amountCents <= 0) {
    throw new InvalidFinanceOperationError(
      "Informe um valor maior que R$ 0,00 para a despesa.",
    );
  }

  const nowIso = new Date().toISOString();
  const competenceMonth = input.paidDate.slice(0, 7);

  const patch: Partial<ClinicExpenseDoc> = {
    competenceMonth,
    paidDate: input.paidDate,
    category: input.category,
    description: input.description,
    amountCents,
    deductible: input.deductible,
    isRecurringFixed: input.isRecurringFixed,
    supplierName: input.supplierName?.trim() || null,
    receiptRef: input.receiptRef?.trim() || null,
    notes: input.notes?.trim() || null,
    updatedAt: nowIso,
  };

  await store.updateDoc<ClinicExpenseDoc>(
    `organizations/${ctx.organizationId}/clinic_expenses/${expenseId}`,
    patch,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EXPENSE_UPDATED",
      resourceType: "clinic_expense",
      resourceId: expenseId,
      metadata: {
        category: input.category,
        competenceMonth,
        amountCents,
        deductible: input.deductible,
      },
    },
    store,
  );

  return {
    ...existing,
    ...patch,
  };
}

export async function archiveClinicExpense(
  ctx: FinanceActorContext,
  expenseId: string,
  archived: boolean,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidExpenseId(expenseId);
  const existing = await store.getDoc<ClinicExpenseDoc>(
    `organizations/${ctx.organizationId}/clinic_expenses/${expenseId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new FinanceNotFoundError("Despesa não encontrada neste consultório.");
  }

  const nowIso = new Date().toISOString();
  await store.updateDoc<ClinicExpenseDoc>(
    `organizations/${ctx.organizationId}/clinic_expenses/${expenseId}`,
    {
      archivedAt: archived ? nowIso : null,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EXPENSE_ARCHIVED",
      resourceType: "clinic_expense",
      resourceId: expenseId,
      metadata: { archived },
    },
    store,
  );
}

/**
 * Repeats active recurring fixed expenses (`isRecurringFixed: true`) from the
 * immediately preceding month into `targetMonthKey`, safely skipping duplicates.
 */
export async function repeatFixedExpensesFromPreviousMonth(
  ctx: FinanceActorContext,
  targetMonthKey: string,
  store: MentalistyStore = getStore(),
): Promise<{
  previousMonthKey: string;
  createdCount: number;
  skippedCount: number;
  createdExpenses: ClinicExpenseDoc[];
}> {
  if (!MONTH_KEY_REGEX.test(targetMonthKey)) {
    throw new InvalidFinanceOperationError("Mês de destino inválido.");
  }

  const previousMonthKey = shiftMonthKey(targetMonthKey, -1);
  const all = await store.listCollection<ClinicExpenseDoc>(
    `organizations/${ctx.organizationId}/clinic_expenses`,
  );

  const prevFixed = all.filter(
    (e) =>
      !e.archivedAt &&
      e.isRecurringFixed &&
      (e.competenceMonth === previousMonthKey ||
        e.paidDate.startsWith(previousMonthKey)),
  );

  if (prevFixed.length === 0) {
    return {
      previousMonthKey,
      createdCount: 0,
      skippedCount: 0,
      createdExpenses: [],
    };
  }

  const existingTargetKeys = new Set(
    all
      .filter(
        (e) =>
          !e.archivedAt &&
          (e.competenceMonth === targetMonthKey ||
            e.paidDate.startsWith(targetMonthKey)),
      )
      .map(buildExpenseDedupeKey),
  );

  const nowIso = new Date().toISOString();
  const createdExpenses: ClinicExpenseDoc[] = [];
  let skippedCount = 0;

  for (const src of prevFixed) {
    const key = buildExpenseDedupeKey(src);
    if (existingTargetKeys.has(key)) {
      skippedCount++;
      continue;
    }

    const id = createUuid();
    const nextDate = clampDateToMonth(targetMonthKey, src.paidDate);
    const cloned: ClinicExpenseDoc = {
      id,
      organizationId: ctx.organizationId,
      authorUserId: ctx.userId,
      competenceMonth: targetMonthKey,
      paidDate: nextDate,
      category: src.category,
      description: src.description,
      amountCents: src.amountCents,
      deductible: src.deductible,
      isRecurringFixed: true,
      supplierName: src.supplierName,
      receiptRef: null,
      notes: src.notes,
      archivedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await store.setDoc<ClinicExpenseDoc>(
      `organizations/${ctx.organizationId}/clinic_expenses/${id}`,
      cloned,
    );
    existingTargetKeys.add(key);
    createdExpenses.push(cloned);
  }

  if (createdExpenses.length > 0) {
    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "EXPENSE_FIXED_REPEATED",
        resourceType: "organization",
        resourceId: ctx.organizationId,
        metadata: {
          previousMonthKey,
          targetMonthKey,
          createdCount: createdExpenses.length,
          skippedCount,
        },
      },
      store,
    );
  }

  return {
    previousMonthKey,
    createdCount: createdExpenses.length,
    skippedCount,
    createdExpenses,
  };
}

// =============================================================================
// Annual IRPF / Accountant Summary & Exports
// =============================================================================

export async function getAnnualFinanceReport(
  ctx: FinanceActorContext,
  year: number,
  store: MentalistyStore = getStore(),
): Promise<AnnualFinanceReport> {
  const yearPrefix = `${year}-`;

  const [allEntries, allExpenses, orgDoc, settingsDoc, userDoc, profileDoc] =
    await Promise.all([
      store.listCollection<FinancialEntryDoc>(
        `organizations/${ctx.organizationId}/financial_entries`,
      ),
      store.listCollection<ClinicExpenseDoc>(
        `organizations/${ctx.organizationId}/clinic_expenses`,
      ),
      store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
      store.getDoc<OrganizationSettingsDoc>(
        `organizations/${ctx.organizationId}/settings/default`,
      ),
      store.getDoc<UserDoc>(`users/${ctx.userId}`),
      store.getDoc<PsychologistProfileDoc>(
        `psychologist_profiles/${ctx.userId}`,
      ),
    ]);

  const months: AnnualMonthRow[] = Array.from({ length: 12 }, (_, idx) => {
    const monthNumber = idx + 1;
    const monthKey = `${year}-${String(monthNumber).padStart(2, "0")}`;
    return {
      monthKey,
      monthNumber,
      monthLabel: MONTH_LABELS_PT[idx],
      monthShort: MONTH_SHORT_PT[idx],
      grossReceivedCents: 0,
      receivedCount: 0,
      receitaSaudeLaunchedCount: 0,
      totalExpensesCents: 0,
      deductibleExpensesCents: 0,
      nonDeductibleExpensesCents: 0,
      taxableBaseCents: 0,
      netResultCents: 0,
    };
  });

  // Cash-basis received revenue (same basis as Receita Saúde / Carnê-Leão)
  for (const entry of allEntries) {
    if (entry.status !== "PAID") continue;
    const effectiveDate = entry.paidDate || entry.dueDate;
    if (!effectiveDate.startsWith(yearPrefix)) continue;
    const mIdx = Number(effectiveDate.slice(5, 7)) - 1;
    if (mIdx < 0 || mIdx > 11) continue;
    const row = months[mIdx];
    row.grossReceivedCents += entry.amountCents;
    row.receivedCount++;
    if (entry.receitaSaudeLaunched) {
      row.receitaSaudeLaunchedCount++;
    }
  }

  const categoryTotals = new Map<ExpenseCategory, AnnualCategoryBreakdown>();

  for (const exp of allExpenses) {
    if (exp.archivedAt) continue;
    if (!exp.paidDate.startsWith(yearPrefix)) continue;
    const mIdx = Number(exp.paidDate.slice(5, 7)) - 1;
    if (mIdx < 0 || mIdx > 11) continue;
    const row = months[mIdx];
    row.totalExpensesCents += exp.amountCents;
    if (exp.deductible) {
      row.deductibleExpensesCents += exp.amountCents;
    } else {
      row.nonDeductibleExpensesCents += exp.amountCents;
    }

    const meta = EXPENSE_CATEGORY_META[exp.category] ?? EXPENSE_CATEGORY_META.OTHER;
    const existing = categoryTotals.get(exp.category) ?? {
      category: exp.category,
      label: meta.label,
      shortLabel: meta.shortLabel,
      count: 0,
      deductibleCents: 0,
      nonDeductibleCents: 0,
      totalCents: 0,
    };
    existing.count++;
    existing.totalCents += exp.amountCents;
    if (exp.deductible) {
      existing.deductibleCents += exp.amountCents;
    } else {
      existing.nonDeductibleCents += exp.amountCents;
    }
    categoryTotals.set(exp.category, existing);
  }

  let grossReceivedCents = 0;
  let receivedCount = 0;
  let receitaSaudeLaunchedCount = 0;
  let totalExpensesCents = 0;
  let deductibleExpensesCents = 0;
  let nonDeductibleExpensesCents = 0;
  let taxableBaseCents = 0;
  let netResultCents = 0;

  for (const row of months) {
    row.taxableBaseCents = Math.max(
      0,
      row.grossReceivedCents - row.deductibleExpensesCents,
    );
    row.netResultCents = row.grossReceivedCents - row.totalExpensesCents;

    grossReceivedCents += row.grossReceivedCents;
    receivedCount += row.receivedCount;
    receitaSaudeLaunchedCount += row.receitaSaudeLaunchedCount;
    totalExpensesCents += row.totalExpensesCents;
    deductibleExpensesCents += row.deductibleExpensesCents;
    nonDeductibleExpensesCents += row.nonDeductibleExpensesCents;
    taxableBaseCents += row.taxableBaseCents;
    netResultCents += row.netResultCents;
  }

  const byCategory = Array.from(categoryTotals.values()).sort(
    (a, b) => b.totalCents - a.totalCents,
  );

  return {
    year,
    generatedAt: new Date().toISOString(),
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
    months,
    totals: {
      grossReceivedCents,
      receivedCount,
      receitaSaudeLaunchedCount,
      totalExpensesCents,
      deductibleExpensesCents,
      nonDeductibleExpensesCents,
      taxableBaseCents,
      netResultCents,
    },
    byCategory,
  };
}

function centsToCsvBrl(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export async function exportAnnualFinanceCsv(
  ctx: FinanceActorContext,
  year: number,
  store: MentalistyStore = getStore(),
): Promise<{
  year: number;
  csvContent: string;
  report: AnnualFinanceReport;
}> {
  const report = await getAnnualFinanceReport(ctx, year, store);

  const monthHeaders = [
    "Competência",
    "Mês",
    "Receita Bruta Recebida (R$)",
    "Qtd. Recebimentos",
    "Lançados Receita Saúde",
    "Despesas Dedutíveis Livro-Caixa (R$)",
    "Outras Despesas Não Dedutíveis (R$)",
    "Total de Despesas (R$)",
    "Base Estimada Carnê-Leão (R$)",
    "Resultado Líquido Real (R$)",
  ];

  const lines: string[] = [
    [
      `Relatório Anual Livro-Caixa & IRPF ${year}`,
      report.organizationName,
      `${report.psychologistName} (CRP ${report.psychologistCrp})`,
    ]
      .map(escapeCsvCell)
      .join(";"),
    "",
    monthHeaders.map(escapeCsvCell).join(";"),
    ...report.months.map((m) =>
      [
        m.monthKey,
        m.monthLabel,
        centsToCsvBrl(m.grossReceivedCents),
        String(m.receivedCount),
        `${m.receitaSaudeLaunchedCount}/${m.receivedCount}`,
        centsToCsvBrl(m.deductibleExpensesCents),
        centsToCsvBrl(m.nonDeductibleExpensesCents),
        centsToCsvBrl(m.totalExpensesCents),
        centsToCsvBrl(m.taxableBaseCents),
        centsToCsvBrl(m.netResultCents),
      ]
        .map(escapeCsvCell)
        .join(";"),
    ),
    [
      `TOTAL ${year}`,
      "Anual Consolidado",
      centsToCsvBrl(report.totals.grossReceivedCents),
      String(report.totals.receivedCount),
      `${report.totals.receitaSaudeLaunchedCount}/${report.totals.receivedCount}`,
      centsToCsvBrl(report.totals.deductibleExpensesCents),
      centsToCsvBrl(report.totals.nonDeductibleExpensesCents),
      centsToCsvBrl(report.totals.totalExpensesCents),
      centsToCsvBrl(report.totals.taxableBaseCents),
      centsToCsvBrl(report.totals.netResultCents),
    ]
      .map(escapeCsvCell)
      .join(";"),
  ];

  if (report.byCategory.length > 0) {
    lines.push("");
    lines.push(
      [
        "Categoria de Despesa (Carnê-Leão)",
        "Qtd. Lançamentos",
        "Dedutível Livro-Caixa (R$)",
        "Não Dedutível (R$)",
        "Total na Categoria (R$)",
      ]
        .map(escapeCsvCell)
        .join(";"),
    );
    for (const cat of report.byCategory) {
      lines.push(
        [
          cat.label,
          String(cat.count),
          centsToCsvBrl(cat.deductibleCents),
          centsToCsvBrl(cat.nonDeductibleCents),
          centsToCsvBrl(cat.totalCents),
        ]
          .map(escapeCsvCell)
          .join(";"),
      );
    }
  }

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ANNUAL_REPORT_EXPORTED",
      resourceType: "organization",
      resourceId: ctx.organizationId,
      metadata: {
        year,
        format: "CSV",
        grossReceivedCents: report.totals.grossReceivedCents,
        deductibleExpensesCents: report.totals.deductibleExpensesCents,
      },
    },
    store,
  );

  return {
    year,
    csvContent: `\uFEFF${lines.join("\r\n")}`,
    report,
  };
}

export async function auditAnnualReportPdfExport(
  ctx: FinanceActorContext,
  report: AnnualFinanceReport,
  store: MentalistyStore = getStore(),
): Promise<void> {
  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ANNUAL_REPORT_EXPORTED",
      resourceType: "organization",
      resourceId: ctx.organizationId,
      metadata: {
        year: report.year,
        format: "PDF",
        grossReceivedCents: report.totals.grossReceivedCents,
        deductibleExpensesCents: report.totals.deductibleExpensesCents,
      },
    },
    store,
  );
}
