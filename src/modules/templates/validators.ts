import { z } from "zod";

export const EVOLUTION_RECORD_TYPES = [
  "SESSION_EVOLUTION",
  "INITIAL_EVALUATION",
  "REFERRAL",
  "DISCHARGE_SUMMARY",
  "OTHER",
] as const;

export const ANAMNESIS_QUESTION_TYPES = [
  "long_text",
  "short_text",
  "yes_no",
  "single_choice",
] as const;

export const ANAMNESIS_AUDIENCES = [
  "ADULT",
  "CHILD_TEEN",
  "COUPLE",
  "CUSTOM",
] as const;

export const EVOLUTION_APPROACHES = [
  "SOAP",
  "TCC",
  "PSICANALISE",
  "FENOMENOLOGIA",
  "TRIAGEM",
  "ENCERRAMENTO",
  "CUSTOM",
] as const;

export function slugifyTemplateId(prefix: string, label: string): string {
  const clean = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}_${clean || "item"}_${rand}`;
}

export const anamnesisQuestionSchema = z
  .object({
    id: z.string().trim().min(1, "ID da pergunta obrigatório").max(80),
    label: z
      .string()
      .trim()
      .min(3, "A pergunta deve ter ao menos 3 caracteres")
      .max(260, "Máximo de 260 caracteres"),
    type: z.enum(ANAMNESIS_QUESTION_TYPES).default("long_text"),
    placeholder: z.string().trim().max(200).optional().or(z.literal("")),
    required: z.boolean().default(false),
    options: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === "single_choice") {
      const cleaned = (val.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (cleaned.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Perguntas de "Escolha única" precisam ter ao menos 2 opções.',
          path: ["options"],
        });
      }
    }
  });

export const anamnesisTemplateSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z
    .string()
    .trim()
    .min(2, "Informe o nome do modelo (mín. 2 caracteres)")
    .max(90, "Máximo de 90 caracteres"),
  audience: z.enum(ANAMNESIS_AUDIENCES),
  description: z.string().trim().max(240).nullable().optional(),
  isDefault: z.boolean().default(false),
  questions: z
    .array(anamnesisQuestionSchema)
    .min(1, "O modelo precisa ter ao menos 1 pergunta.")
    .max(30, "Máximo de 30 perguntas por modelo."),
});

export const saveAnamnesisTemplatesSchema = z
  .array(anamnesisTemplateSchema)
  .min(1, "Mantenha ao menos 1 modelo de anamnese ativo.")
  .max(15, "Máximo de 15 modelos de anamnese por consultório.");

export const evolutionTemplateSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z
    .string()
    .trim()
    .min(2, "Informe o nome do modelo (mín. 2 caracteres)")
    .max(90, "Máximo de 90 caracteres"),
  approach: z.enum(EVOLUTION_APPROACHES),
  description: z.string().trim().max(240).nullable().optional(),
  defaultRecordType: z
    .enum(EVOLUTION_RECORD_TYPES)
    .default("SESSION_EVOLUTION"),
  defaultProcedures: z.string().trim().max(280).nullable().optional(),
  contentTemplate: z
    .string()
    .trim()
    .min(10, "Escreva ao menos 10 caracteres na estrutura do modelo.")
    .max(10000, "Máximo de 10.000 caracteres"),
  isFavorite: z.boolean().optional().default(false),
});

export const saveEvolutionTemplatesSchema = z
  .array(evolutionTemplateSchema)
  .min(1, "Mantenha ao menos 1 modelo de evolução.")
  .max(20, "Máximo de 20 modelos de evolução por consultório.");

export type AnamnesisQuestionInput = z.infer<typeof anamnesisQuestionSchema>;
export type AnamnesisTemplateInput = z.infer<typeof anamnesisTemplateSchema>;
export type EvolutionTemplateInput = z.infer<typeof evolutionTemplateSchema>;
