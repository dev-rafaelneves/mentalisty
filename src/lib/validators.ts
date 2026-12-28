import { z } from "zod";
import { isValidHttpsUrl } from "@/lib/security";

export const CRP_REGEX = /^\d{2}\/\d{4,7}$/;

export function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Strips formatting from a legacy numeric OR new alphanumeric CNPJ (IN RFB nº 2.229/2024).
 */
export function normalizeCnpjAlphanumeric(value: string): string {
  return value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 14);
}

/**
 * Official Receita Federal Alphanumeric & Numeric CNPJ validation (IN RFB nº 2.229/2024).
 * Positions 1–12 accept 0–9 and A–Z; positions 13–14 are numeric check digits computed via
 * Modulo 11 using ASCII(char) - 48. 100% backwards-compatible with legacy numeric CNPJs.
 */
export function isValidCnpj(raw: string): boolean {
  const clean = normalizeCnpjAlphanumeric(raw);
  if (clean.length !== 14) return false;
  if (!/^[0-9A-Z]{12}\d{2}$/.test(clean)) return false;
  if (/^(\d)\1{13}$/.test(clean)) return false;

  const charVal = (c: string) => c.charCodeAt(0) - 48;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum1 = 0;
  for (let i = 0; i < 12; i++) {
    sum1 += charVal(clean[i]) * weights1[i];
  }
  const rem1 = sum1 % 11;
  const dv1 = rem1 < 2 ? 0 : 11 - rem1;
  if (dv1 !== Number(clean[12])) return false;

  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum2 = 0;
  for (let i = 0; i < 13; i++) {
    sum2 += charVal(clean[i]) * weights2[i];
  }
  const rem2 = sum2 % 11;
  const dv2 = rem2 < 2 ? 0 : 11 - rem2;
  return dv2 === Number(clean[13]);
}

export function formatCnpj(raw: string): string {
  const c = normalizeCnpjAlphanumeric(raw);
  if (c.length !== 14) return raw.trim().toUpperCase();
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}

export function maskCnpjInput(raw: string): string {
  const rawClean = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 14);
  // Enforce digits-only on last 2 check-digit positions
  const prefix = rawClean.slice(0, 12);
  const dv = rawClean.slice(12, 14).replace(/[^0-9]/g, "");
  const c = `${prefix}${dv}`;
  if (c.length <= 2) return c;
  if (c.length <= 5) return `${c.slice(0, 2)}.${c.slice(2)}`;
  if (c.length <= 8) return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5)}`;
  if (c.length <= 12) {
    return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8)}`;
  }
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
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

export function maskCpfInput(raw: string): string {
  const d = normalizeDigits(raw).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function maskPhoneBrInput(raw: string): string {
  let d = normalizeDigits(raw);
  if (d.length >= 12 && d.startsWith("55")) {
    d = d.slice(2);
  }
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function looksLikeEmailHandle(
  name: string | null | undefined,
  email?: string | null,
): boolean {
  const trimmed = name?.trim() ?? "";
  if (!trimmed) return true;
  if (trimmed.includes("@")) return true;
  const emailPrefix = email?.split("@")[0]?.trim().toLowerCase();
  if (emailPrefix && trimmed.toLowerCase() === emailPrefix) {
    return true;
  }
  // Single token mixing letters and digits (e.g. "rneves530", "psico_2026")
  if (!/\s/.test(trimmed) && /[a-z]/i.test(trimmed) && /\d/.test(trimmed)) {
    return true;
  }
  return false;
}

export function resolvePsychologistDisplayName(params: {
  userName?: string | null;
  userEmail?: string | null;
  pixRecipientName?: string | null;
  organizationName?: string | null;
}): string {
  const rawUser = params.userName?.trim() ?? "";
  if (rawUser && !looksLikeEmailHandle(rawUser, params.userEmail)) {
    return rawUser;
  }

  const pixName = params.pixRecipientName?.trim() ?? "";
  if (pixName && !looksLikeEmailHandle(pixName, params.userEmail)) {
    return pixName;
  }

  const orgClean =
    params.organizationName
      ?.trim()
      .replace(/^Consult[oó]rio\s+(?:de\s+Psicologia\s+)?/i, "")
      .trim() ?? "";
  if (orgClean && !looksLikeEmailHandle(orgClean, params.userEmail)) {
    return orgClean;
  }

  return rawUser || "Psicólogo(a)";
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

export const PSYCHOLOGIST_TAX_REGIMES = ["PF", "PF_PFAE", "PJ"] as const;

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
  taxRegime: z.enum(PSYCHOLOGIST_TAX_REGIMES).optional(),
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
    .or(z.literal(""))
    .refine(
      (val) => !val || isValidCnpj(val),
      "CNPJ inválido (aceita formato numérico ou alfanumérico IN RFB 2.229/2024)",
    ),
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
      (val) => !val || isValidHttpsUrl(val),
      "Informe uma URL segura iniciando com https://",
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
