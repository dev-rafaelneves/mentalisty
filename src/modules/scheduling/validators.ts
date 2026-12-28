import { z } from "zod";
import { isValidHttpsUrl } from "@/lib/security";

export const SESSION_STATUSES = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW_CHARGED",
  "NO_SHOW_WAIVED",
  "CANCELED",
  "RESCHEDULED",
] as const;

export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const ACTIVE_OCCUPYING_STATUSES: ReadonlySet<SessionStatus> = new Set([
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW_CHARGED",
  "NO_SHOW_WAIVED",
]);

export const SESSION_STATUS_META: Record<
  SessionStatus,
  {
    label: string;
    shortLabel: string;
    tone: "neutral" | "sage" | "success" | "warning" | "danger";
    chargeable: boolean;
  }
> = {
  SCHEDULED: {
    label: "Agendada",
    shortLabel: "Agendada",
    tone: "neutral",
    chargeable: false,
  },
  CONFIRMED: {
    label: "Confirmada",
    shortLabel: "Confirmada",
    tone: "sage",
    chargeable: false,
  },
  COMPLETED: {
    label: "Realizada",
    shortLabel: "Realizada",
    tone: "success",
    chargeable: true,
  },
  NO_SHOW_CHARGED: {
    label: "Falta (Cobrada)",
    shortLabel: "Falta cobrada",
    tone: "warning",
    chargeable: true,
  },
  NO_SHOW_WAIVED: {
    label: "Falta (Não cobrada)",
    shortLabel: "Falta isenta",
    tone: "neutral",
    chargeable: false,
  },
  CANCELED: {
    label: "Cancelada",
    shortLabel: "Cancelada",
    tone: "danger",
    chargeable: false,
  },
  RESCHEDULED: {
    label: "Remarcada",
    shortLabel: "Remarcada",
    tone: "neutral",
    chargeable: false,
  },
};

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}$/;

const optionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .refine(
    (val) => !val || isValidHttpsUrl(val),
    "Informe uma URL segura iniciando com https://",
  );

export const createSessionSchema = z
  .object({
    patientId: z.string().uuid("Selecione um paciente válido"),
    date: z.string().regex(DATE_REGEX, "Informe uma data válida (AAAA-MM-DD)"),
    startTime: z.string().regex(TIME_REGEX, "Informe um horário válido (HH:MM)"),
    durationMin: z.coerce
      .number()
      .int()
      .min(15, "Mínimo de 15 minutos")
      .max(240, "Máximo de 240 minutos"),
    modality: z.enum(["ONLINE", "IN_PERSON"]),
    telehealthUrl: optionalUrlSchema,
    priceBrl: z.string().trim().min(1, "Informe o valor da sessão"),
    recurrence: z.enum(["NONE", "WEEKLY", "BIWEEKLY"]).default("NONE"),
    occurrencesCount: z.coerce
      .number()
      .int()
      .min(2, "Mínimo de 2 sessões na série")
      .max(52, "Máximo de 52 sessões por série")
      .optional(),
    endsOn: z
      .string()
      .trim()
      .optional()
      .or(z.literal(""))
      .refine((v) => !v || DATE_REGEX.test(v), "Data final inválida"),
  })
  .superRefine((data, ctx) => {
    if (data.recurrence !== "NONE") {
      if (!data.occurrencesCount && !data.endsOn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["occurrencesCount"],
          message: "Informe a quantidade de sessões ou a data final da série",
        });
      }
      if (data.endsOn && data.endsOn < data.date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endsOn"],
          message: "A data final deve ser igual ou posterior à data inicial",
        });
      }
    }
  });

export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const updateSessionSchema = z.object({
  date: z.string().regex(DATE_REGEX, "Data inválida"),
  startTime: z.string().regex(TIME_REGEX, "Horário inválido"),
  durationMin: z.coerce.number().int().min(15).max(240),
  modality: z.enum(["ONLINE", "IN_PERSON"]),
  telehealthUrl: optionalUrlSchema,
  priceBrl: z.string().trim().min(1, "Informe o valor"),
  scope: z.enum(["SINGLE", "THIS_AND_FOLLOWING"]).default("SINGLE"),
});

export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;

export const rescheduleSessionSchema = z.object({
  newDate: z.string().regex(DATE_REGEX, "Informe a nova data"),
  newStartTime: z.string().regex(TIME_REGEX, "Informe o novo horário"),
  durationMin: z.coerce.number().int().min(15).max(240).optional(),
  modality: z.enum(["ONLINE", "IN_PERSON"]).optional(),
  telehealthUrl: optionalUrlSchema,
});

export type RescheduleSessionInput = z.infer<typeof rescheduleSessionSchema>;

export const sessionStatusChangeSchema = z.object({
  status: z.enum(SESSION_STATUSES),
});

export const cancelSessionSchema = z.object({
  scope: z.enum(["SINGLE", "THIS_AND_FOLLOWING"]).default("SINGLE"),
});
