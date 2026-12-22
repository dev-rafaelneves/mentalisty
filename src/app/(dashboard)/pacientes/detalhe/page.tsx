"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { PatientDetailTabs } from "@/components/patient-detail-tabs";
import { Button, Card, CardBody } from "@/components/ui/primitives";
import {
  getPatientById,
  type PatientDetail,
} from "@/modules/patients/service";

function PatientDetailContent() {
  const { workspace } = useAuth();
  const searchParams = useSearchParams();
  const patientId = searchParams.get("id") ?? "";

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadPatient = useCallback(async () => {
    if (!workspace || !patientId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    try {
      const detail = await getPatientById(
        {
          userId: workspace.user.id,
          organizationId: workspace.organization.id,
        },
        patientId,
        { auditAnamnesisRead: true },
      );
      setPatient(detail);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [workspace, patientId]);

  useEffect(() => {
    loadPatient();
  }, [loadPatient]);

  if (!workspace) return null;

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Carregando ficha do paciente...
      </div>
    );
  }

  if (notFound || !patient) {
    return (
      <Card>
        <CardBody className="py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-800">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-2xl font-semibold text-foreground">
            Paciente não encontrado
          </h1>
          <p className="text-sm text-muted-foreground">
            Verifique se o link está correto ou volte para a lista de pacientes.
          </p>
          <Link href="/pacientes">
            <Button variant="outline">Voltar para pacientes</Button>
          </Link>
        </CardBody>
      </Card>
    );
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
        key={`${patient.id}-${patient.updatedAt.toISOString()}`}
        userId={workspace.user.id}
        organizationId={workspace.organization.id}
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
        onReload={loadPatient}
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

export default function PatientDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted-foreground">
          Carregando...
        </div>
      }
    >
      <PatientDetailContent />
    </Suspense>
  );
}
