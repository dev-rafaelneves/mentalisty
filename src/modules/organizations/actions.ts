"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSessionContext } from "@/lib/session";
import { onboardingSchema } from "@/lib/validators";
import { saveOnboardingAndSettings } from "./service";

export interface OnboardingActionState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[]>;
}

function extractOnboardingPayload(formData: FormData) {
  return {
    organizationName: String(formData.get("organizationName") ?? ""),
    crpNumber: String(formData.get("crpNumber") ?? ""),
    cpf: String(formData.get("cpf") ?? ""),
    cnpj: String(formData.get("cnpj") ?? ""),
    phoneWhatsapp: String(formData.get("phoneWhatsapp") ?? ""),
    specialtyApproach: String(formData.get("specialtyApproach") ?? ""),
    defaultSessionDurationMin: formData.get("defaultSessionDurationMin") ?? 50,
    defaultSessionPriceBrl: String(
      formData.get("defaultSessionPriceBrl") ?? "150,00",
    ),
    defaultTelehealthUrl: String(formData.get("defaultTelehealthUrl") ?? ""),
    cancellationPolicyNote: String(
      formData.get("cancellationPolicyNote") ?? "",
    ),
    pixKey: String(formData.get("pixKey") ?? ""),
    pixRecipientName: String(formData.get("pixRecipientName") ?? ""),
    whatsappReminderTemplate: String(
      formData.get("whatsappReminderTemplate") ?? "",
    ),
    whatsappBillingTemplate: String(
      formData.get("whatsappBillingTemplate") ?? "",
    ),
  };
}

export async function completeOnboardingAction(
  _prevState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const parsed = onboardingSchema.safeParse(extractOnboardingPayload(formData));

  if (!parsed.success) {
    return {
      status: "error",
      message: "Verifique os campos destacados antes de continuar.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  await saveOnboardingAndSettings(
    {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    parsed.data,
    { markOnboardingCompleted: true },
  );

  revalidatePath("/painel");
  revalidatePath("/configuracoes");
  revalidatePath("/onboarding");
  redirect("/painel");
}

export async function updateWorkspaceSettingsAction(
  _prevState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const ctx = await requireSessionContext({ redirectOnUnauth: false });
  const parsed = onboardingSchema.safeParse(extractOnboardingPayload(formData));

  if (!parsed.success) {
    return {
      status: "error",
      message: "Corrija os campos inválidos para salvar as alterações.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  await saveOnboardingAndSettings(
    {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    parsed.data,
    { markOnboardingCompleted: true },
  );

  revalidatePath("/painel");
  revalidatePath("/configuracoes");

  return {
    status: "success",
    message: "Configurações do consultório salvas com segurança.",
  };
}
