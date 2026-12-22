import { z } from "zod";
import type { ClinicalRecordType } from "@/lib/firebase/types";

export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const CLINICAL_RECORD_TYPE_META: Record<
  ClinicalRecordType,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  SESSION_EVOLUTION: {
    label: "Evolução de Sessão",
    shortLabel: "Evolução",
    description: "Registro técnico objetivo do atendimento realizado.",
  },
  INITIAL_EVALUATION: {
    label: "Avaliação / Demanda Inicial",
    shortLabel: "Avaliação",
    description: "Síntese da demanda inicial, objetivos e plano terapêutico.",
  },
  REFERRAL: {
    label: "Encaminhamento",
    shortLabel: "Encaminhamento",
    description: "Registro de encaminhamento multiprofissional ou de rede.",
  },
  DISCHARGE_SUMMARY: {
    label: "Síntese / Alta / Encerramento",
    shortLabel: "Encerramento",
    description: "Registro conclusivo do acompanhamento psicológico.",
  },
  OTHER: {
    label: "Outro Registro Clínico",
    shortLabel: "Registro",
    description: "Intercorrência relevante, contato familiar ou falta justificada.",
  },
};

export const CLINICAL_RECORD_TYPES: ClinicalRecordType[] = [
  "SESSION_EVOLUTION",
  "INITIAL_EVALUATION",
  "REFERRAL",
  "DISCHARGE_SUMMARY",
  "OTHER",
];

export const PRIVATE_NOTE_SUGGESTED_TAGS = [
  "Hipótese clínica",
  "Fala literal",
  "Próxima sessão",
  "Supervisão",
  "Transferência",
  "Reflexão",
] as const;

export const createEvolutionSchema = z.object({
  patientId: z.string().uuid("Paciente inválido."),
  sessionId: z.string().uuid().nullable().optional(),
  evolutionDate: z
    .string()
    .regex(DATE_KEY_REGEX, "Informe uma data válida (AAAA-MM-DD)."),
  recordType: z
    .enum([
      "SESSION_EVOLUTION",
      "INITIAL_EVALUATION",
      "REFERRAL",
      "DISCHARGE_SUMMARY",
      "OTHER",
    ])
    .default("SESSION_EVOLUTION"),
  title: z
    .string()
    .trim()
    .max(160, "Título deve ter no máximo 160 caracteres.")
    .default(""),
  procedures: z
    .string()
    .trim()
    .max(2000, "Procedimentos devem ter no máximo 2.000 caracteres.")
    .optional()
    .nullable(),
  content: z
    .string()
    .max(25_000, "Conteúdo excede o limite de 25.000 caracteres.")
    .default(""),
});

export type CreateEvolutionInput = z.infer<typeof createEvolutionSchema>;

export const updateEvolutionSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  evolutionDate: z
    .string()
    .regex(DATE_KEY_REGEX, "Informe uma data válida (AAAA-MM-DD).")
    .optional(),
  recordType: z
    .enum([
      "SESSION_EVOLUTION",
      "INITIAL_EVALUATION",
      "REFERRAL",
      "DISCHARGE_SUMMARY",
      "OTHER",
    ])
    .optional(),
  title: z
    .string()
    .trim()
    .max(160, "Título deve ter no máximo 160 caracteres.")
    .optional(),
  procedures: z
    .string()
    .trim()
    .max(2000, "Procedimentos devem ter no máximo 2.000 caracteres.")
    .optional()
    .nullable(),
  content: z
    .string()
    .max(25_000, "Conteúdo excede o limite de 25.000 caracteres.")
    .optional(),
});

export type UpdateEvolutionInput = z.infer<typeof updateEvolutionSchema>;

export const createAddendumSchema = z.object({
  content: z
    .string()
    .trim()
    .min(5, "O adendo precisa ter pelo menos 5 caracteres.")
    .max(10_000, "O adendo deve ter no máximo 10.000 caracteres."),
});

export type CreateAddendumInput = z.infer<typeof createAddendumSchema>;

export const createPrivateNoteSchema = z.object({
  patientId: z.string().uuid("Paciente inválido."),
  sessionId: z.string().uuid().nullable().optional(),
  noteDate: z
    .string()
    .regex(DATE_KEY_REGEX, "Informe uma data válida (AAAA-MM-DD)."),
  title: z
    .string()
    .trim()
    .max(160, "Título deve ter no máximo 160 caracteres.")
    .default(""),
  content: z
    .string()
    .max(30_000, "Anotação excede o limite de 30.000 caracteres.")
    .default(""),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(10, "Use no máximo 10 etiquetas.")
    .default([]),
});

export type CreatePrivateNoteInput = z.infer<typeof createPrivateNoteSchema>;

export const updatePrivateNoteSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  noteDate: z
    .string()
    .regex(DATE_KEY_REGEX, "Informe uma data válida (AAAA-MM-DD).")
    .optional(),
  title: z
    .string()
    .trim()
    .max(160, "Título deve ter no máximo 160 caracteres.")
    .optional(),
  content: z
    .string()
    .max(30_000, "Anotação excede o limite de 30.000 caracteres.")
    .optional(),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(10, "Use no máximo 10 etiquetas.")
    .optional(),
});

export type UpdatePrivateNoteInput = z.infer<typeof updatePrivateNoteSchema>;

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed.slice(0, 40));
    if (clean.length >= 10) break;
  }
  return clean;
}

export function formatEvolutionDateBr(dateKey: string): string {
  if (!DATE_KEY_REGEX.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split("-");
  return `${d}/${m}/${y}`;
}
