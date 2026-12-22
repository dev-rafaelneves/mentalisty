import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PatientDetailTabs } from "@/components/patient-detail-tabs";
import { requireSessionContext } from "@/lib/session";
import {
  getPatientById,
  PatientNotFoundError,
} from "@/modules/patients/service";

export default async function PatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const { id } = await params;

  let patient;
  try {
    patient = await getPatientById(
      {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      id,
      { auditAnamnesisRead: true },
    );
  } catch (error) {
    if (error instanceof PatientNotFoundError) {
      notFound();
    }
    throw error;
  }

  const priceFormatted =
    patient.defaultSessionPriceCents !== null
      ? (patient.defaultSessionPriceCents / 100).toFixed(2).replace(".", ",")
      : "";

  return (
    <div className="space-y-4">
      <Link
        href="/pacientes"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Voltar para pacientes
      </Link>

      <PatientDetailTabs
        patientId={patient.id}
        status={patient.status}
        fullName={patient.fullName}
        socialName={patient.socialName}
        phoneWhatsapp={patient.phoneWhatsapp}
        lgpdConsentAt={patient.lgpdConsentAt?.toISOString() ?? null}
        lgpdConsentVersion={patient.lgpdConsentVersion}
        archivedAt={patient.archivedAt?.toISOString() ?? null}
        activeIntakeExpiresAt={
          patient.activeIntakeToken?.expiresAt.toISOString() ?? null
        }
        anamnesisQuestions={patient.anamnesisQuestions}
        anamnesis={
          patient.anamnesis
            ? {
                answers: patient.anamnesis.answers,
                filledBy: patient.anamnesis.filledBy,
                submittedAt: patient.anamnesis.submittedAt?.toISOString() ?? null,
                updatedAt: patient.anamnesis.updatedAt.toISOString(),
              }
            : null
        }
        formDefaults={{
          fullName: patient.fullName,
          socialName: patient.socialName ?? "",
          birthDate: patient.birthDate ?? "",
          cpfMasked: patient.cpfMasked,
          email: patient.email ?? "",
          phoneWhatsapp: patient.phoneWhatsapp ?? "",
          emergencyContactName: patient.emergencyContactName ?? "",
          emergencyContactPhone: patient.emergencyContactPhone ?? "",
          emergencyContactRelation: patient.emergencyContactRelation ?? "",
          payerIsPatient: patient.payerIsPatient,
          payerName: patient.payerName ?? "",
          payerCpfMasked: patient.payerCpfMasked,
          billingMode: patient.billingMode,
          defaultSessionPriceBrl: priceFormatted,
          defaultModality: patient.defaultModality,
          telehealthUrl: patient.telehealthUrl ?? "",
        }}
      />
    </div>
  );
}
