"use server";

import { revalidatePath } from "next/cache";
import { requireSessionContext } from "@/lib/session";
import {
  cancelSession,
  changeSessionStatus,
  createSessionOrSeries,
  InvalidSessionOperationError,
  markWhatsAppReminderSent,
  rescheduleSession,
  ScheduleConflictError,
  SessionNotFoundError,
  updateSession,
} from "./service";
import {
  cancelSessionSchema,
  createSessionSchema,
  rescheduleSessionSchema,
  sessionStatusChangeSchema,
  type SessionStatus,
  updateSessionSchema,
} from "./validators";

export interface SchedulingActionResult {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function handleDomainError(err: unknown): SchedulingActionResult {
  if (
    err instanceof ScheduleConflictError ||
    err instanceof InvalidSessionOperationError ||
    err instanceof SessionNotFoundError
  ) {
    return { ok: false, error: err.message };
  }
  console.error("[scheduling:action] Unexpected error:", err);
  return {
    ok: false,
    error: "Não foi possível concluir a operação na agenda. Tente novamente.",
  };
}

export async function createSessionAction(
  payload: Record<string, unknown>,
): Promise<SchedulingActionResult> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const parsed = createSessionSchema.safeParse(payload);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Verifique os campos do agendamento.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const result = await createSessionOrSeries(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      parsed.data,
    );

    revalidatePath("/agenda");
    revalidatePath("/painel");

    return {
      ok: true,
      message:
        result.createdCount > 1
          ? `Série criada com ${result.createdCount} sessões na agenda.`
          : "Sessão agendada com sucesso.",
    };
  } catch (err) {
    return handleDomainError(err);
  }
}

export async function updateSessionAction(
  sessionId: string,
  payload: Record<string, unknown>,
): Promise<SchedulingActionResult> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const parsed = updateSessionSchema.safeParse(payload);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Verifique os dados informados.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const res = await updateSession(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      sessionId,
      parsed.data,
    );

    revalidatePath("/agenda");
    revalidatePath("/painel");

    return {
      ok: true,
      message:
        res.updatedCount > 1
          ? `${res.updatedCount} sessões da série foram atualizadas.`
          : "Sessão atualizada com sucesso.",
    };
  } catch (err) {
    return handleDomainError(err);
  }
}

export async function changeSessionStatusAction(
  sessionId: string,
  status: SessionStatus,
): Promise<SchedulingActionResult> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const parsed = sessionStatusChangeSchema.safeParse({ status });
    if (!parsed.success) {
      return { ok: false, error: "Status inválido." };
    }

    await changeSessionStatus(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      sessionId,
      parsed.data.status,
    );

    revalidatePath("/agenda");
    revalidatePath("/painel");

    return { ok: true, message: "Status da sessão atualizado." };
  } catch (err) {
    return handleDomainError(err);
  }
}

export async function rescheduleSessionAction(
  sessionId: string,
  payload: Record<string, unknown>,
): Promise<SchedulingActionResult> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const parsed = rescheduleSessionSchema.safeParse(payload);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Informe uma nova data e horário válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    await rescheduleSession(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      sessionId,
      parsed.data,
    );

    revalidatePath("/agenda");
    revalidatePath("/painel");

    return {
      ok: true,
      message: "Sessão remarcada com histórico preservado.",
    };
  } catch (err) {
    return handleDomainError(err);
  }
}

export async function cancelSessionAction(
  sessionId: string,
  scope: "SINGLE" | "THIS_AND_FOLLOWING",
): Promise<SchedulingActionResult> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const parsed = cancelSessionSchema.safeParse({ scope });
    if (!parsed.success) {
      return { ok: false, error: "Escopo de cancelamento inválido." };
    }

    const res = await cancelSession(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      sessionId,
      parsed.data.scope,
    );

    revalidatePath("/agenda");
    revalidatePath("/painel");

    return {
      ok: true,
      message:
        res.canceledCount > 1
          ? `${res.canceledCount} sessões futuras da série foram canceladas.`
          : "Sessão cancelada.",
    };
  } catch (err) {
    return handleDomainError(err);
  }
}

export async function markWhatsAppReminderSentAction(
  sessionId: string,
): Promise<{ ok: boolean; sentAt?: string }> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const { sentAt } = await markWhatsAppReminderSent(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      sessionId,
    );

    revalidatePath("/agenda");
    return { ok: true, sentAt: sentAt.toISOString() };
  } catch {
    return { ok: false };
  }
}
