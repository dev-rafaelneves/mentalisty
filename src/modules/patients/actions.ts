"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSessionContext } from "@/lib/session";
import {
  createPatient,
  createPatientIntakeToken,
  savePatientAnamnesisByPsychologist,
  updatePatient,
  updatePatientStatus,
} from "./service";
import {
  anamnesisAnswersSchema,
  patientFormSchema,
  patientStatusUpdateSchema,
} from "./validators";

export interface PatientActionState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[]>;
}

function parsePatientFormData(formData: FormData) {
  return {
    fullName: String(formData.get("fullName") ?? ""),
    socialName: String(formData.get("socialName") ?? ""),
    birthDate: String(formData.get("birthDate") ?? ""),
    cpf: String(formData.get("cpf") ?? ""),
    email: String(formData.get("email") ?? ""),
    phoneWhatsapp: String(formData.get("phoneWhatsapp") ?? ""),
    emergencyContactName: String(formData.get("emergencyContactName") ?? ""),
    emergencyContactPhone: String(formData.get("emergencyContactPhone") ?? ""),
    emergencyContactRelation: String(
      formData.get("emergencyContactRelation") ?? "",
    ),
    payerIsPatient: formData.get("payerIsPatient") === "on" || formData.get("payerIsPatient") === "true",
    payerName: String(formData.get("payerName") ?? ""),
    payerCpf: String(formData.get("payerCpf") ?? ""),
    billingMode: String(formData.get("billingMode") ?? "PER_SESSION"),
    defaultSessionPriceBrl: String(
      formData.get("defaultSessionPriceBrl") ?? "",
    ),
    defaultModality: String(formData.get("defaultModality") ?? "ONLINE"),
    telehealthUrl: String(formData.get("telehealthUrl") ?? ""),
  };
}

export async function createPatientAction(
  _prevState: PatientActionState,
  formData: FormData,
): Promise<PatientActionState> {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const parsed = patientFormSchema.safeParse(parsePatientFormData(formData));

  if (!parsed.success) {
    return {
      status: "error",
      message: "Verifique os campos destacados antes de salvar.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { id } = await createPatient(
    {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    parsed.data,
  );

  revalidatePath("/pacientes");
  revalidatePath("/painel");
  redirect(`/pacientes/${id}`);
}

export async function updatePatientAction(
  patientId: string,
  _prevState: PatientActionState,
  formData: FormData,
): Promise<PatientActionState> {
  const ctx = await requireSessionContext({ redirectOnUnauth: false });
  const parsed = patientFormSchema.safeParse(parsePatientFormData(formData));

  if (!parsed.success) {
    return {
      status: "error",
      message: "Corrija os campos inválidos para salvar as alterações.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  await updatePatient(
    {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    patientId,
    parsed.data,
  );

  revalidatePath("/pacientes");
  revalidatePath(`/pacientes/${patientId}`);
  revalidatePath("/painel");

  return {
    status: "success",
    message: "Ficha do paciente atualizada com segurança.",
  };
}

export async function updatePatientStatusAction(
  patientId: string,
  nextStatus: "ACTIVE" | "PAUSED" | "ARCHIVED",
): Promise<{ ok: boolean; message: string }> {
  const ctx = await requireSessionContext({ redirectOnUnauth: false });
  const parsed = patientStatusUpdateSchema.safeParse({ status: nextStatus });

  if (!parsed.success) {
    return { ok: false, message: "Status inválido." };
  }

  await updatePatientStatus(
    {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    patientId,
    parsed.data.status,
  );

  revalidatePath("/pacientes");
  revalidatePath(`/pacientes/${patientId}`);
  revalidatePath("/painel");

  return {
    ok: true,
    message:
      parsed.data.status === "ARCHIVED"
        ? "Paciente arquivado (prontuário preservado conforme Res. CFP 01/2009)."
        : "Status do paciente atualizado.",
  };
}

export async function saveAnamnesisAction(
  patientId: string,
  _prevState: PatientActionState,
  formData: FormData,
): Promise<PatientActionState> {
  const ctx = await requireSessionContext({ redirectOnUnauth: false });

  const rawAnswers: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("q_")) {
      rawAnswers[key.slice(2)] = String(value ?? "");
    }
  }

  const parsed = anamnesisAnswersSchema.safeParse(rawAnswers);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Verifique o tamanho das respostas da anamnese.",
    };
  }

  await savePatientAnamnesisByPsychologist(
    {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    patientId,
    parsed.data,
  );

  revalidatePath(`/pacientes/${patientId}`);
  revalidatePath("/painel");

  return {
    status: "success",
    message: "Anamnese salva e criptografada (AES-256-GCM).",
  };
}

export async function generateIntakeLinkAction(patientId: string): Promise<{
  ok: boolean;
  url?: string;
  expiresAt?: string;
  patientName?: string;
  phoneWhatsapp?: string | null;
  error?: string;
}> {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const result = await createPatientIntakeToken(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      patientId,
      { expiresInDays: 7 },
    );

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.BETTER_AUTH_URL ||
      "http://localhost:3000";

    revalidatePath(`/pacientes/${patientId}`);

    return {
      ok: true,
      url: `${baseUrl.replace(/\/$/, "")}/anamnese/${result.rawToken}`,
      expiresAt: result.expiresAt.toISOString(),
      patientName: result.patientName,
      phoneWhatsapp: result.phoneWhatsapp,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Não foi possível gerar o link de anamnese.",
    };
  }
}
