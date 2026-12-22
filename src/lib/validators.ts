import { z } from "zod";

export const CRP_REGEX = /^\d{2}\/\d{4,7}$/;

export function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function isValidCpf(raw: string): boolean {
  const digits = normalizeDigits(raw);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(digits[10]);
}

export function formatCpf(raw: string): string {
  const d = normalizeDigits(raw).slice(0, 11);
  if (d.length !== 11) return raw;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatPhoneBr(raw: string | null | undefined): string {
  if (!raw) return "";
  let d = normalizeDigits(raw);
  if (d.length >= 12 && d.startsWith("55")) {
    d = d.slice(2);
  }
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return raw;
}

export function parseBrlToCents(raw: string | number): number {
  if (typeof raw === "number") {
    return Math.round(raw * 100);
  }
  const cleaned = raw
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const parsed = Number.parseFloat(cleaned);
  if (Number.isNaN(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

export function formatCentsToBrl(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export const onboardingSchema = z.object({
  organizationName: z
    .string()
    .trim()
    .min(2, "Informe o nome do seu consultório (mín. 2 caracteres)")
    .max(120, "Máximo de 120 caracteres"),
  crpNumber: z
    .string()
    .trim()
    .regex(CRP_REGEX, "Use o formato XX/XXXXX (ex: 06/123456)"),
  cpf: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((val) => !val || isValidCpf(val), "CPF inválido"),
  cnpj: z
    .string()
    .trim()
    .max(18)
    .optional()
    .or(z.literal("")),
  phoneWhatsapp: z
    .string()
    .trim()
    .min(10, "Informe um WhatsApp válido com DDD")
    .max(20),
  specialtyApproach: z.string().trim().max(100).optional().or(z.literal("")),
  defaultSessionDurationMin: z.coerce
    .number()
    .int()
    .min(15, "Mínimo de 15 minutos")
    .max(240, "Máximo de 240 minutos"),
  defaultSessionPriceBrl: z.string().trim().min(1, "Informe o valor padrão"),
  defaultTelehealthUrl: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine(
      (val) => !val || /^https?:\/\/.+/.test(val),
      "Informe uma URL iniciando com https://",
    ),
  cancellationPolicyNote: z.string().trim().max(500).optional().or(z.literal("")),
  pixKey: z.string().trim().max(160).optional().or(z.literal("")),
  pixRecipientName: z.string().trim().max(150).optional().or(z.literal("")),
  whatsappReminderTemplate: z
    .string()
    .trim()
    .min(10, "Template de lembrete muito curto")
    .max(1000),
  whatsappBillingTemplate: z
    .string()
    .trim()
    .min(10, "Template de cobrança muito curto")
    .max(1000),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
