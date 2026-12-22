import { z } from "zod";
import type {
  BillingPackageType,
  FinancialEntryStatus,
  PaymentMethod,
} from "@/lib/firebase/types";

export const MONTH_KEY_REGEX = /^\d{4}-\d{2}$/;
export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export type FinancialDisplayStatus = FinancialEntryStatus | "OVERDUE";

export const FINANCIAL_STATUS_META: Record<
  FinancialDisplayStatus,
  {
    label: string;
    tone: "warning" | "danger" | "success" | "neutral";
  }
> = {
  PENDING: { label: "Pendente", tone: "warning" },
  OVERDUE: { label: "Em atraso", tone: "danger" },
  PAID: { label: "Pago", tone: "success" },
  WAIVED: { label: "Isento / Cancelado", tone: "neutral" },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  PIX: "Pix",
  TRANSFER: "Transferência",
  CASH: "Dinheiro",
  CARD: "Cartão",
  OTHER: "Outro",
};

export const PAYMENT_METHODS: PaymentMethod[] = [
  "PIX",
  "TRANSFER",
  "CASH",
  "CARD",
  "OTHER",
];

export const PACKAGE_TYPE_LABELS: Record<BillingPackageType, string> = {
  SESSION_PACKAGE: "Pacote de sessões",
  MONTHLY_PLAN: "Mensalidade",
};

export const createBillingPackageSchema = z.object({
  patientId: z.string().uuid("Selecione um paciente válido."),
  type: z.enum(["SESSION_PACKAGE", "MONTHLY_PLAN"]),
  title: z
    .string()
    .trim()
    .min(2, "Informe um nome para o pacote/mensalidade.")
    .max(120, "Máximo de 120 caracteres."),
  referenceMonth: z
    .string()
    .regex(MONTH_KEY_REGEX, "Mês de referência inválido (AAAA-MM).")
    .optional()
    .or(z.literal("")),
  totalSessions: z
    .number()
    .int()
    .min(1, "Informe ao menos 1 sessão.")
    .max(52, "Máximo de 52 sessões por pacote.")
    .nullable()
    .optional(),
  totalPriceBrl: z.string().trim().min(1, "Informe o valor total."),
  dueDate: z.string().regex(DATE_KEY_REGEX, "Data de vencimento inválida."),
  startsOn: z
    .string()
    .regex(DATE_KEY_REGEX, "Data inicial inválida.")
    .optional(),
  expiresOn: z
    .string()
    .regex(DATE_KEY_REGEX, "Data final inválida.")
    .optional()
    .or(z.literal("")),
});

export type CreateBillingPackageInput = z.infer<
  typeof createBillingPackageSchema
>;

export const createManualFinancialEntrySchema = z.object({
  patientId: z.string().uuid("Selecione um paciente válido."),
  description: z
    .string()
    .trim()
    .min(2, "Informe uma descrição para a cobrança.")
    .max(180, "Máximo de 180 caracteres."),
  dueDate: z.string().regex(DATE_KEY_REGEX, "Data de vencimento inválida."),
  amountBrl: z.string().trim().min(1, "Informe o valor."),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export type CreateManualFinancialEntryInput = z.infer<
  typeof createManualFinancialEntrySchema
>;

export const markEntryPaidSchema = z.object({
  paidDate: z.string().regex(DATE_KEY_REGEX, "Data de pagamento inválida."),
  paymentMethod: z.enum(["PIX", "TRANSFER", "CASH", "CARD", "OTHER"]),
  notes: z.string().trim().max(500).optional().nullable(),
});

export type MarkEntryPaidInput = z.infer<typeof markEntryPaidSchema>;

export function resolveDisplayStatus(
  status: FinancialEntryStatus,
  dueDate: string,
  todayDateKey: string,
): FinancialDisplayStatus {
  if (status === "PENDING" && dueDate < todayDateKey) {
    return "OVERDUE";
  }
  return status;
}

export function formatMonthLabelPtBr(monthKey: string): string {
  if (!MONTH_KEY_REGEX.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, 15));
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function formatDateKeyBr(dateKey: string): string {
  if (!DATE_KEY_REGEX.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split("-");
  return `${d}/${m}/${y}`;
}
