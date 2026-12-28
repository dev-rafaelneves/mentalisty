import { z } from "zod";
import { isValidHttpsUrl } from "@/lib/security";
import { isValidCpf } from "@/lib/validators";

export const LGPD_CURRENT_CONSENT_VERSION = "1.0";

/**
 * Computes whether a YYYY-MM-DD birthDate corresponds to a minor (< 18 years old)
 * for LGPD Art. 14 and CFP Code of Ethics Art. 8 legal guardian consent enforcement.
 */
export function isMinorFromBirthDate(
  birthDate: string | null | undefined,
  referenceDate: Date = new Date(),
): boolean {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate.trim())) {
    return false;
  }
  const [yStr, mStr, dStr] = birthDate.trim().split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return false;

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth() + 1;
  const refDay = referenceDate.getUTCDate();

  let age = refYear - y;
  if (refMonth < m || (refMonth === m && refDay < d)) {
    age -= 1;
  }
  return age >= 0 && age < 18;
}

const optionalCpfSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .refine((val) => !val || isValidCpf(val), "CPF inválido");

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .refine(
    (val) => !val || /^\d{4}-\d{2}-\d{2}$/.test(val),
    "Use uma data válida (AAAA-MM-DD)",
  );

const optionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .refine(
    (val) => !val || isValidHttpsUrl(val),
    "Informe uma URL segura iniciando com https://",
  );

export const patientFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Informe o nome completo do paciente")
      .max(180, "Máximo de 180 caracteres"),
    socialName: z.string().trim().max(180).optional().or(z.literal("")),
    birthDate: optionalDateSchema,
    cpf: optionalCpfSchema,
    email: z
      .string()
      .trim()
      .email("E-mail inválido")
      .max(180)
      .optional()
      .or(z.literal("")),
    phoneWhatsapp: z.string().trim().max(20).optional().or(z.literal("")),
    emergencyContactName: z.string().trim().max(150).optional().or(z.literal("")),
    emergencyContactPhone: z.string().trim().max(20).optional().or(z.literal("")),
    emergencyContactRelation: z.string().trim().max(80).optional().or(z.literal("")),
    payerIsPatient: z.boolean().default(true),
    payerName: z.string().trim().max(180).optional().or(z.literal("")),
    payerCpf: optionalCpfSchema,
    billingMode: z.enum(["PER_SESSION", "PACKAGE_MONTHLY"]).default("PER_SESSION"),
    defaultSessionPriceBrl: z.string().trim().optional().or(z.literal("")),
    defaultModality: z.enum(["ONLINE", "IN_PERSON"]).default("ONLINE"),
    telehealthUrl: optionalUrlSchema,
  })
  .superRefine((data, ctx) => {
    if (!data.payerIsPatient && !data.payerName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payerName"],
        message: "Informe o nome do responsável financeiro",
      });
    }
  });

export type PatientFormInput = z.infer<typeof patientFormSchema>;

export const patientStatusUpdateSchema = z.object({
  status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]),
});

export const anamnesisAnswersSchema = z.record(
  z.string().min(1).max(80),
  z.string().trim().max(4000),
);

export const publicIntakeSubmissionSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Informe seu nome completo")
      .max(180, "Máximo de 180 caracteres"),
    socialName: z.string().trim().max(180).optional().or(z.literal("")),
    birthDate: optionalDateSchema,
    cpf: optionalCpfSchema,
    email: z
      .string()
      .trim()
      .email("E-mail inválido")
      .max(180)
      .optional()
      .or(z.literal("")),
    phoneWhatsapp: z
      .string()
      .trim()
      .min(10, "Informe um WhatsApp válido com DDD")
      .max(20),
    emergencyContactName: z.string().trim().max(150).optional().or(z.literal("")),
    emergencyContactPhone: z.string().trim().max(20).optional().or(z.literal("")),
    emergencyContactRelation: z.string().trim().max(80).optional().or(z.literal("")),
    payerIsPatient: z.boolean().default(true),
    payerName: z.string().trim().max(180).optional().or(z.literal("")),
    payerCpf: optionalCpfSchema,
    legalGuardianName: z.string().trim().max(180).optional().or(z.literal("")),
    legalGuardianRelation: z.string().trim().max(80).optional().or(z.literal("")),
    legalGuardianCpf: optionalCpfSchema,
    legalGuardianConsentAccepted: z.boolean().optional(),
    answers: anamnesisAnswersSchema,
    lgpdConsentAccepted: z.literal(true, {
      errorMap: () => ({
        message:
          "É necessário ler e aceitar o Termo de Privacidade e Sigilo (LGPD) para enviar.",
      }),
    }),
  })
  .superRefine((data, ctx) => {
    if (!data.payerIsPatient && !data.payerName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payerName"],
        message: "Informe o nome do responsável financeiro",
      });
    }
    if (isMinorFromBirthDate(data.birthDate)) {
      if (!data.legalGuardianName || data.legalGuardianName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["legalGuardianName"],
          message:
            "Para menores de 18 anos (LGPD Art. 14), informe o nome completo do responsável legal.",
        });
      }
      if (
        !data.legalGuardianRelation ||
        data.legalGuardianRelation.trim().length < 2
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["legalGuardianRelation"],
          message:
            "Informe o vínculo do responsável legal (ex.: Mãe, Pai, Tutor).",
        });
      }
      if (!data.legalGuardianConsentAccepted) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["legalGuardianConsentAccepted"],
          message:
            "É obrigatório o consentimento expresso do responsável legal para atendimento de menor de 18 anos (LGPD Art. 14 / CFP Art. 8º).",
        });
      }
    }
  });

export type PublicIntakeSubmissionInput = z.infer<
  typeof publicIntakeSubmissionSchema
>;
