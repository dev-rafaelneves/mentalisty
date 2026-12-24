"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  PatientDetailTabs,
  type PatientDetailTabKey,
} from "@/components/patient-detail-tabs";
import { Button, Card, CardBody } from "@/components/ui/primitives";
import { auditLog } from "@/lib/audit";
import type {
  CfpDocumentDoc,
  ClinicalAssessmentDoc,
  TherapeuticContractDoc,
} from "@/lib/firebase/types";
import { listPatientAssessments } from "@/modules/assessments/service";
import { listPatientCfpDocuments } from "@/modules/clinical/cfp-documents";
import { listPatientContracts } from "@/modules/contracts/service";
import {
  listPatientClinicalEvolutions,
  listPatientPrivateNotes,
  listPatientSessionsForClinical,
  type ClinicalEvolutionItem,
  type ClinicalSessionOption,
  type PrivateNoteItem,
} from "@/modules/clinical/service";
import {
  getPatientById,
  type PatientDetail,
} from "@/modules/patients/service";

function resolveInitialTab(
  tabParam: string | null,
  sessionIdParam: string | null,
): PatientDetailTabKey {
  if (
    tabParam === "prontuario" ||
    tabParam === "privadas" ||
    tabParam === "escalas" ||
    tabParam === "documentos" ||
    tabParam === "anamnese" ||
    tabParam === "cadastro"
  ) {
    return tabParam;
  }
  if (sessionIdParam) return "prontuario";
  return "prontuario";
}

function PatientDetailContent() {
  const { workspace } = useAuth();
  const searchParams = useSearchParams();
  const patientId = searchParams.get("id") ?? "";
  const sessionIdParam = searchParams.get("sessionId");
  const tabParam = searchParams.get("tab");

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [evolutions, setEvolutions] = useState<ClinicalEvolutionItem[]>([]);
  const [privateNotes, setPrivateNotes] = useState<PrivateNoteItem[]>([]);
  const [cfpDocuments, setCfpDocuments] = useState<CfpDocumentDoc[]>([]);
  const [contracts, setContracts] = useState<TherapeuticContractDoc[]>([]);
  const [assessments, setAssessments] = useState<ClinicalAssessmentDoc[]>([]);
  const [clinicalSessions, setClinicalSessions] = useState<
    ClinicalSessionOption[]
  >([]);
  const [showArchivedNotes, setShowArchivedNotes] = useState(false);

  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const auditedTabsRef = useRef<Set<PatientDetailTabKey>>(new Set());

  const initialTab = resolveInitialTab(tabParam, sessionIdParam);

  const loadClinicalData = useCallback(
    async (options?: { includeArchived?: boolean; auditRecordRead?: boolean }) => {
      if (!workspace || !patientId) return;
      const ctx = {
        userId: workspace.user.id,
        organizationId: workspace.organization.id,
      };
      const [evos, notes, docs, contractList, assessmentList, sessions] =
        await Promise.all([
          listPatientClinicalEvolutions(ctx, patientId, {
            auditRead: options?.auditRecordRead ?? false,
          }),
          listPatientPrivateNotes(ctx, patientId, {
            includeArchived: options?.includeArchived ?? showArchivedNotes,
            auditRead: false,
          }),
          listPatientCfpDocuments(workspace.organization.id, patientId),
          listPatientContracts(ctx, patientId),
          listPatientAssessments(ctx, patientId),
          listPatientSessionsForClinical(workspace.organization.id, patientId),
        ]);
      setEvolutions(evos);
      setPrivateNotes(notes);
      setCfpDocuments(docs);
      setContracts(contractList);
      setAssessments(assessmentList);
      setClinicalSessions(sessions);
    },
    [workspace, patientId, showArchivedNotes],
  );

  const loadPatient = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!workspace || !patientId) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const isSilent = options?.silent ?? false;
      if (!isSilent) {
        setLoading(true);
        setNotFound(false);
        auditedTabsRef.current = new Set();
      }

      try {
        const ctx = {
          userId: workspace.user.id,
          organizationId: workspace.organization.id,
        };
        const detail = await getPatientById(ctx, patientId, {
          auditAnamnesisRead: !isSilent && initialTab === "anamnese",
        });
        setPatient(detail);

        const [evos, notes, docs, contractList, assessmentList, sessions] =
          await Promise.all([
            listPatientClinicalEvolutions(ctx, patientId, {
              auditRead: !isSilent && initialTab === "prontuario",
            }),
            listPatientPrivateNotes(ctx, patientId, {
              includeArchived: showArchivedNotes,
              auditRead: !isSilent && initialTab === "privadas",
            }),
            listPatientCfpDocuments(workspace.organization.id, patientId),
            listPatientContracts(ctx, patientId),
            listPatientAssessments(ctx, patientId),
            listPatientSessionsForClinical(workspace.organization.id, patientId),
          ]);
        setEvolutions(evos);
        setPrivateNotes(notes);
        setCfpDocuments(docs);
        setContracts(contractList);
        setAssessments(assessmentList);
        setClinicalSessions(sessions);
        if (!isSilent) {
          auditedTabsRef.current.add(initialTab);
        }
      } catch {
        if (!isSilent) {
          setNotFound(true);
        }
      } finally {
        if (!isSilent) {
          setLoading(false);
        }
      }
    },
    [workspace, patientId, initialTab, showArchivedNotes],
  );

  const reloadPatientSilently = useCallback(
    () => loadPatient({ silent: true }),
    [loadPatient],
  );

  useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  const handleToggleArchivedNotes = useCallback(
    (next: boolean) => {
      setShowArchivedNotes(next);
      void loadClinicalData({ includeArchived: next, auditRecordRead: false });
    },
    [loadClinicalData],
  );

  const handleTabOpened = useCallback(
    (tab: PatientDetailTabKey) => {
      if (!workspace || !patientId) return;
      if (auditedTabsRef.current.has(tab)) return;
      auditedTabsRef.current.add(tab);

      if (tab === "prontuario") {
        void auditLog({
          organizationId: workspace.organization.id,
          actorUserId: workspace.user.id,
          action: "CLINICAL_RECORD_VIEWED",
          resourceType: "patient",
          resourceId: patientId,
          metadata: { evolutionsCount: evolutions.length },
        });
      } else if (tab === "privadas") {
        void auditLog({
          organizationId: workspace.organization.id,
          actorUserId: workspace.user.id,
          action: "PRIVATE_NOTE_VIEWED",
          resourceType: "patient",
          resourceId: patientId,
          metadata: { notesCount: privateNotes.length },
        });
      } else if (tab === "anamnese") {
        void auditLog({
          organizationId: workspace.organization.id,
          actorUserId: workspace.user.id,
          action: "ANAMNESIS_VIEWED",
          resourceType: "patient",
          resourceId: patientId,
        });
      }
    },
    [workspace, patientId, evolutions.length, privateNotes.length],
  );

  if (!workspace) return null;

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Carregando ficha clínica do paciente...
      </div>
    );
  }

  if (notFound || !patient) {
    return (
      <Card>
        <CardBody className="py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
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
        key={patient.id}
        userId={workspace.user.id}
        organizationId={workspace.organization.id}
        patientId={patient.id}
        initialTab={initialTab}
        initialSessionId={sessionIdParam}
        status={patient.status}
        fullName={patient.fullName}
        socialName={patient.socialName}
        phoneWhatsapp={patient.phoneWhatsapp}
        lgpdConsentAt={patient.lgpdConsentAt?.toISOString() ?? null}
        lgpdConsentVersion={patient.lgpdConsentVersion}
        archivedAt={patient.archivedAt?.toISOString() ?? null}
        activeIntakeToken={patient.activeIntakeToken?.token ?? null}
        activeIntakeExpiresAt={
          patient.activeIntakeToken?.expiresAt.toISOString() ?? null
        }
        anamnesisQuestions={patient.anamnesisQuestions}
        anamnesisTemplates={patient.anamnesisTemplates}
        evolutionTemplates={workspace.settings.evolutionTemplates}
        anamnesis={
          patient.anamnesis
            ? {
                templateId: patient.anamnesis.templateId,
                templateName: patient.anamnesis.templateName,
                answers: patient.anamnesis.answers,
                filledBy: patient.anamnesis.filledBy,
                submittedAt: patient.anamnesis.submittedAt?.toISOString() ?? null,
                updatedAt: patient.anamnesis.updatedAt.toISOString(),
              }
            : null
        }
        evolutions={evolutions}
        privateNotes={privateNotes}
        cfpDocuments={cfpDocuments}
        contracts={contracts}
        assessments={assessments}
        clinicalSessions={clinicalSessions}
        showArchivedNotes={showArchivedNotes}
        onToggleShowArchivedNotes={handleToggleArchivedNotes}
        onTabOpened={handleTabOpened}
        onReloadPatient={reloadPatientSilently}
        onReloadClinical={() =>
          loadClinicalData({
            includeArchived: showArchivedNotes,
            auditRecordRead: false,
          })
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
