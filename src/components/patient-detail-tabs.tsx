"use client";

import { useMemo, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import {
  Activity,
  Archive,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileBadge2,
  FileCheck2,
  FileLock2,
  FileSignature,
  Link2,
  Loader2,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import {
  PatientForm,
  type PatientFormDefaults,
} from "@/components/patient-form";
import { PatientAssessmentsPanel } from "@/components/assessments/patient-assessments-panel";
import { CfpDocumentsPanel } from "@/components/clinical/cfp-documents-panel";
import { PatientContractsSection } from "@/components/contracts/patient-contracts-section";
import { ProntuarioPanel } from "@/components/clinical/prontuario-panel";
import { PrivateNotesPanel } from "@/components/clinical/private-notes-panel";
import { AnamnesisQuestionField } from "@/components/templates/anamnesis-question-field";
import type {
  AnamnesisQuestionItem,
  AnamnesisTemplateDoc,
  CfpDocumentDoc,
  ClinicalAssessmentDoc,
  EvolutionTemplateDoc,
  TherapeuticContractDoc,
} from "@/lib/firebase/types";
import { createTherapeuticContractForPatient } from "@/modules/contracts/service";
import { formatPhoneBr } from "@/lib/validators";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import {
  findAnamnesisTemplateById,
  pickDefaultAnamnesisTemplate,
} from "@/modules/templates/presets";
import type {
  ClinicalEvolutionItem,
  ClinicalSessionOption,
  PrivateNoteItem,
} from "@/modules/clinical/service";
import {
  createPatientIntakeToken,
  savePatientAnamnesisByPsychologist,
  updatePatient,
  updatePatientStatus,
} from "@/modules/patients/service";
import { anamnesisAnswersSchema } from "@/modules/patients/validators";

const STATUS_META = {
  ACTIVE: { label: "Ativo", tone: "success" as const },
  PAUSED: { label: "Pausado", tone: "warning" as const },
  ARCHIVED: { label: "Arquivado (CFP)", tone: "neutral" as const },
};

function getPatientInitials(fullName: string, socialName: string | null): string {
  const source = (socialName || fullName).trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildIntakeSharePayload(
  rawToken: string,
  expiresAtIso: string,
  displayName: string,
  phoneWhatsapp: string | null,
) {
  const baseUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://mentalisty.web.app";
  const url = `${baseUrl}/anamnese?token=${encodeURIComponent(rawToken)}`;
  const msg = `Olá ${displayName}! Para agilizar nosso início, peço que preencha seus dados e a anamnese inicial neste link seguro (válido por 7 dias): ${url}`;
  return {
    url,
    expiresAt: expiresAtIso,
    whatsappUrl: buildWhatsAppUrl(phoneWhatsapp ?? "", msg),
  };
}

export type PatientDetailTabKey =
  | "prontuario"
  | "privadas"
  | "escalas"
  | "documentos"
  | "anamnese"
  | "cadastro";

export function PatientDetailTabs({
  userId,
  organizationId,
  patientId,
  initialTab = "prontuario",
  initialSessionId = null,
  status,
  fullName,
  socialName,
  phoneWhatsapp,
  lgpdConsentAt,
  lgpdConsentVersion,
  archivedAt,
  formDefaults,
  anamnesisQuestions,
  anamnesisTemplates,
  evolutionTemplates,
  anamnesis,
  activeIntakeToken,
  activeIntakeExpiresAt,
  evolutions,
  privateNotes,
  cfpDocuments,
  contracts,
  assessments,
  clinicalSessions,
  showArchivedNotes,
  onToggleShowArchivedNotes,
  onTabOpened,
  onReloadPatient,
  onReloadClinical,
}: {
  userId: string;
  organizationId: string;
  patientId: string;
  initialTab?: PatientDetailTabKey;
  initialSessionId?: string | null;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  fullName: string;
  socialName: string | null;
  phoneWhatsapp: string | null;
  lgpdConsentAt: string | null;
  lgpdConsentVersion: string | null;
  archivedAt: string | null;
  formDefaults: PatientFormDefaults;
  anamnesisQuestions: AnamnesisQuestionItem[];
  anamnesisTemplates: AnamnesisTemplateDoc[];
  evolutionTemplates: EvolutionTemplateDoc[];
  anamnesis: {
    templateId: string | null;
    templateName: string | null;
    answers: Record<string, string>;
    filledBy: "PATIENT_LINK" | "PSYCHOLOGIST";
    submittedAt: string | null;
    updatedAt: string;
  } | null;
  activeIntakeToken: string | null;
  activeIntakeExpiresAt: string | null;
  evolutions: ClinicalEvolutionItem[];
  privateNotes: PrivateNoteItem[];
  cfpDocuments: CfpDocumentDoc[];
  contracts: TherapeuticContractDoc[];
  assessments: ClinicalAssessmentDoc[];
  clinicalSessions: ClinicalSessionOption[];
  showArchivedNotes: boolean;
  onToggleShowArchivedNotes: (next: boolean) => void;
  onTabOpened?: (tab: PatientDetailTabKey) => void;
  onReloadPatient: () => Promise<void>;
  onReloadClinical: () => Promise<void>;
}) {
  const { workspace } = useAuth();
  const emailVerified = workspace?.user.emailVerified ?? false;
  const [activeTab, setActiveTab] = useState<PatientDetailTabKey>(initialTab);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const defaultAnamnesisTemplate = useMemo(
    () => pickDefaultAnamnesisTemplate(anamnesisTemplates),
    [anamnesisTemplates],
  );
  const [selectedIntakeTemplateId, setSelectedIntakeTemplateId] = useState<string>(
    defaultAnamnesisTemplate.id,
  );
  const [selectedAnamnesisTemplateId, setSelectedAnamnesisTemplateId] =
    useState<string>(anamnesis?.templateId ?? defaultAnamnesisTemplate.id);
  const [includeContractInIntake, setIncludeContractInIntake] = useState(false);

  const [generatingLink, setGeneratingLink] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<{
    url: string;
    expiresAt: string;
    whatsappUrl: string;
    templateName?: string;
    justGenerated?: boolean;
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const activeAnamnesisQuestions = useMemo(() => {
    if (anamnesis) {
      return anamnesisQuestions;
    }
    return findAnamnesisTemplateById(
      anamnesisTemplates,
      selectedAnamnesisTemplateId,
    ).questions;
  }, [
    anamnesis,
    anamnesisQuestions,
    anamnesisTemplates,
    selectedAnamnesisTemplateId,
  ]);

  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const q of anamnesisQuestions) {
      init[q.id] = anamnesis?.answers[q.id] ?? "";
    }
    return init;
  });
  const [savingAnamnesis, setSavingAnamnesis] = useState(false);
  const [anamnesisNotice, setAnamnesisNotice] = useState<string | null>(null);
  const [anamnesisError, setAnamnesisError] = useState<string | null>(null);

  const firstDisplayName = socialName || fullName.split(" ")[0];
  const formattedPhone = formatPhoneBr(phoneWhatsapp);

  const existingActiveLink = useMemo(() => {
    if (!activeIntakeToken || !activeIntakeExpiresAt) return null;
    return buildIntakeSharePayload(
      activeIntakeToken,
      activeIntakeExpiresAt,
      firstDisplayName,
      phoneWhatsapp,
    );
  }, [activeIntakeToken, activeIntakeExpiresAt, firstDisplayName, phoneWhatsapp]);

  const currentIntakeLink = generatedLink ?? existingActiveLink;

  async function handleStatusChange(nextStatus: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    setStatusNotice(null);
    setStatusBusy(true);
    try {
      await updatePatientStatus({ userId, organizationId }, patientId, nextStatus);
      setStatusNotice(
        nextStatus === "ARCHIVED"
          ? "Paciente arquivado (prontuário preservado conforme Res. CFP 01/2009)."
          : nextStatus === "PAUSED"
            ? "Atendimento do paciente marcado como pausado."
            : "Paciente reativado com sucesso.",
      );
      await onReloadPatient();
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleGenerateLink() {
    if (!emailVerified) {
      setLinkError(
        "Confirme seu e-mail profissional (no banner acima ou em Configurações > Segurança) antes de gerar links públicos para pacientes.",
      );
      return;
    }
    setLinkError(null);
    setLinkCopied(false);
    setGeneratingLink(true);
    try {
      let linkedContractToken: string | null = null;
      if (includeContractInIntake) {
        const createdContract = await createTherapeuticContractForPatient(
          { userId, organizationId },
          patientId,
        );
        linkedContractToken = createdContract.rawToken;
      }

      const result = await createPatientIntakeToken(
        { userId, organizationId },
        patientId,
        {
          expiresInDays: 7,
          templateId: selectedIntakeTemplateId,
          linkedContractToken,
        },
      );

      const payload = buildIntakeSharePayload(
        result.rawToken,
        result.expiresAt.toISOString(),
        firstDisplayName,
        phoneWhatsapp,
      );

      setGeneratedLink({
        ...payload,
        templateName: linkedContractToken
          ? `${result.templateName} + Contrato Terapêutico`
          : result.templateName,
        justGenerated: true,
      });
      await Promise.all([onReloadPatient(), onReloadClinical()]);
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : "Não foi possível gerar o link.",
      );
    } finally {
      setGeneratingLink(false);
    }
  }

  async function handleCopyLink(url: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const tempInput = document.createElement("textarea");
        tempInput.value = url;
        tempInput.style.position = "fixed";
        tempInput.style.opacity = "0";
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    } catch {
      setLinkError("Não foi possível copiar automaticamente. Selecione o link abaixo e pressione Ctrl+C.");
    }
  }

  async function handleSaveAnamnesis(e: React.FormEvent) {
    e.preventDefault();
    setAnamnesisError(null);
    setAnamnesisNotice(null);

    const parsed = anamnesisAnswersSchema.safeParse(answers);
    if (!parsed.success) {
      setAnamnesisError("Verifique o tamanho das respostas da anamnese.");
      return;
    }

    setSavingAnamnesis(true);
    try {
      const chosenTemplate = findAnamnesisTemplateById(
        anamnesisTemplates,
        selectedAnamnesisTemplateId,
      );
      await savePatientAnamnesisByPsychologist(
        { userId, organizationId },
        patientId,
        parsed.data,
        anamnesis
          ? {
              templateId: anamnesis.templateId,
              templateName: anamnesis.templateName,
              questionsSnapshot: anamnesisQuestions,
            }
          : {
              templateId: chosenTemplate.id,
              templateName: chosenTemplate.name,
              questionsSnapshot: chosenTemplate.questions,
            },
      );
      setAnamnesisNotice("Anamnese salva com segurança no consultório.");
      await onReloadPatient();
    } catch (err) {
      setAnamnesisError(
        err instanceof Error ? err.message : "Erro ao salvar anamnese.",
      );
    } finally {
      setSavingAnamnesis(false);
    }
  }

  const statusInfo = STATUS_META[status];
  const initials = getPatientInitials(fullName, socialName);
  const finalizedEvolutionsCount = evolutions.filter(
    (e) => e.status === "FINALIZED",
  ).length;
  const draftEvolutionsCount = evolutions.length - finalizedEvolutionsCount;
  const activePrivateNotesCount = privateNotes.filter(
    (n) => !n.archivedAt,
  ).length;

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="bg-editorial-atmosphere border-b border-border/70 px-5 py-5 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground font-serif text-base font-semibold ring-1 ring-primary/15">
                {initials}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                    {socialName ? `${socialName} (${fullName})` : fullName}
                  </h1>
                  <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                  {lgpdConsentAt ? (
                    <Badge tone="success">
                      <ShieldCheck className="h-3 w-3" />
                      LGPD v{lgpdConsentVersion ?? "1.0"} aceito
                    </Badge>
                  ) : (
                    <Badge tone="warning">Aguardando termo LGPD</Badge>
                  )}
                  {contracts.some((c) => c.status === "SIGNED") ? (
                    <Badge tone="success">
                      <FileSignature className="h-3 w-3" />
                      Contrato assinado
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {formattedPhone ? (
                    <>
                      WhatsApp:{" "}
                      <span className="font-mono text-xs sm:text-sm text-foreground/90">
                        {formattedPhone}
                      </span>
                    </>
                  ) : (
                    "Sem WhatsApp informado"
                  )}
                  {lgpdConsentAt
                    ? ` · Consentimento em ${new Date(lgpdConsentAt).toLocaleDateString("pt-BR")}`
                    : ""}
                  {archivedAt
                    ? ` · Arquivado em ${new Date(archivedAt).toLocaleDateString("pt-BR")}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
              {phoneWhatsapp ? (
                <a
                  href={buildWhatsAppUrl(
                    phoneWhatsapp,
                    `Olá ${firstDisplayName}, tudo bem?`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button type="button" variant="outline" size="sm">
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </Button>
                </a>
              ) : null}

              {status !== "ACTIVE" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={statusBusy}
                  onClick={() => handleStatusChange("ACTIVE")}
                >
                  <PlayCircle className="h-4 w-4" />
                  Reativar
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={statusBusy}
                  onClick={() => handleStatusChange("PAUSED")}
                >
                  <PauseCircle className="h-4 w-4" />
                  Pausar
                </Button>
              )}

              {status !== "ARCHIVED" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={statusBusy}
                  onClick={() => handleStatusChange("ARCHIVED")}
                >
                  <Archive className="h-4 w-4" />
                  Arquivar
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <CardBody className="pt-5 space-y-4">
          {statusNotice ? <AlertBanner tone="success">{statusNotice}</AlertBanner> : null}

          {status === "ARCHIVED" ? (
            <AlertBanner tone="neutral" title="Paciente arquivado (Resolução CFP nº 01/2009)">
              Seguindo a exigência legal de guarda mínima de 5 anos para documentos psicológicos,
              pacientes não são excluídos permanentemente. Você pode reativar a ficha a qualquer momento.
            </AlertBanner>
          ) : null}

          {/* Public Intake Link Generator */}
          <div className="rounded-2xl border border-border bg-surface-muted/45 p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground inline-flex items-center gap-1.5">
                  <Link2 className="h-4 w-4 text-primary shrink-0" />
                  Link público de Cadastro + Anamnese Inicial (LGPD)
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  O paciente preenche no celular sem precisar criar conta. Uso único, validade de 7 dias;
                  assim que ele envia, os dados e o aceite LGPD entram automaticamente nesta ficha.
                </p>
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeContractInIntake}
                    onChange={(e) => setIncludeContractInIntake(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-border accent-primary"
                  />
                  <span>
                    Incluir <strong>Contrato Terapêutico Digital</strong> ao final
                    da Anamnese
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                {anamnesisTemplates.length > 1 ? (
                  <select
                    aria-label="Modelo de anamnese para o link público"
                    value={selectedIntakeTemplateId}
                    onChange={(e) => setSelectedIntakeTemplateId(e.target.value)}
                    className="h-9 max-w-[220px] rounded-xl border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                  >
                    {anamnesisTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                ) : null}

                <Button
                  type="button"
                  variant={currentIntakeLink ? "outline" : "primary"}
                  size="sm"
                  disabled={generatingLink || !emailVerified}
                  title={
                    !emailVerified
                      ? "Confirme seu e-mail profissional para gerar links públicos"
                      : undefined
                  }
                  onClick={handleGenerateLink}
                  className="shrink-0"
                >
                  {generatingLink ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : currentIntakeLink ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  {generatingLink
                    ? "Gerando..."
                    : currentIntakeLink
                      ? "Gerar novo link"
                      : "Gerar link de anamnese"}
                </Button>
              </div>
            </div>

            {linkError ? <AlertBanner tone="danger">{linkError}</AlertBanner> : null}

            {currentIntakeLink ? (
              <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/35 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-emerald-950 dark:text-emerald-200 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    {generatedLink?.justGenerated
                      ? `Novo link seguro gerado${generatedLink.templateName ? ` (${generatedLink.templateName})` : ""}`
                      : "Link ativo aguardando resposta do paciente"}{" "}
                    (válido até{" "}
                    <span className="font-mono">
                      {new Date(currentIntakeLink.expiresAt).toLocaleDateString("pt-BR")}
                    </span>
                    )
                  </p>
                  <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                    Gerar um novo invalida o anterior
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={currentIntakeLink.url}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="URL pública de anamnese"
                    className="flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
                  />
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyLink(currentIntakeLink.url)}
                    >
                      {linkCopied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {linkCopied ? "Copiado!" : "Copiar"}
                    </Button>
                    <a
                      href={currentIntakeLink.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button type="button" variant="outline" size="sm">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir
                      </Button>
                    </a>
                    <a
                      href={currentIntakeLink.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button type="button" variant="primary" size="sm">
                        <MessageCircle className="h-3.5 w-3.5" />
                        Enviar no WhatsApp
                      </Button>
                    </a>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </CardBody>
      </Card>

      <Tabs.Root
        value={activeTab}
        onValueChange={(next) => {
          const tab = next as PatientDetailTabKey;
          setActiveTab(tab);
          onTabOpened?.(tab);
        }}
        className="space-y-6"
      >
        <Tabs.List className="flex w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-border bg-surface p-1.5 shadow-2xs">
          <Tabs.Trigger
            value="prontuario"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4 shrink-0" />
            <span>Prontuário</span>
            <Badge tone={finalizedEvolutionsCount > 0 ? "success" : "neutral"}>
              {finalizedEvolutionsCount}
              {draftEvolutionsCount > 0 ? ` + ${draftEvolutionsCount} rasc.` : ""}
            </Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="privadas"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-amber-100 data-[state=active]:text-amber-950 data-[state=active]:ring-1 data-[state=active]:ring-amber-400/50 dark:data-[state=active]:bg-amber-950/60 dark:data-[state=active]:text-amber-200 dark:data-[state=active]:ring-amber-700/60 cursor-pointer"
          >
            <FileLock2 className="h-4 w-4 shrink-0" />
            <span>Anotações Privadas</span>
            <Badge tone="warning">{activePrivateNotesCount}</Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="escalas"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
          >
            <Activity className="h-4 w-4 shrink-0" />
            <span>Escalas</span>
            <Badge
              tone={
                assessments.some((a) => a.riskAlertTriggered)
                  ? "danger"
                  : assessments.some((a) => a.status === "COMPLETED")
                    ? "sage"
                    : "neutral"
              }
            >
              {assessments.filter((a) => a.status === "COMPLETED").length}
            </Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="documentos"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
          >
            <FileBadge2 className="h-4 w-4 shrink-0" />
            <span>Contrato &amp; Docs CFP</span>
            <Badge
              tone={
                contracts.some((c) => c.status === "SIGNED") ||
                cfpDocuments.some((d) => d.status === "FINALIZED")
                  ? "success"
                  : "neutral"
              }
            >
              {contracts.length + cfpDocuments.length}
            </Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="anamnese"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            <span>Anamnese</span>
            {anamnesis ? (
              <Badge tone="success">Preenchida</Badge>
            ) : null}
          </Tabs.Trigger>

          <Tabs.Trigger
            value="cadastro"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
          >
            <UserRound className="h-4 w-4 shrink-0" />
            <span>Ficha &amp; Receita Saúde</span>
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="prontuario">
          <ProntuarioPanel
            userId={userId}
            organizationId={organizationId}
            patientId={patientId}
            initialSessionId={initialSessionId}
            evolutions={evolutions}
            sessions={clinicalSessions}
            anamnesisQuestions={anamnesisQuestions}
            anamnesisAnswers={anamnesis?.answers ?? null}
            evolutionTemplates={evolutionTemplates}
            onReload={onReloadClinical}
          />
        </Tabs.Content>

        <Tabs.Content value="privadas">
          <PrivateNotesPanel
            userId={userId}
            organizationId={organizationId}
            patientId={patientId}
            notes={privateNotes}
            sessions={clinicalSessions}
            showArchived={showArchivedNotes}
            onToggleShowArchived={onToggleShowArchivedNotes}
            onReload={onReloadClinical}
          />
        </Tabs.Content>

        <Tabs.Content value="escalas">
          <PatientAssessmentsPanel
            userId={userId}
            organizationId={organizationId}
            patientId={patientId}
            patientDisplayName={firstDisplayName}
            phoneWhatsapp={phoneWhatsapp}
            assessments={assessments}
            onReload={onReloadClinical}
          />
        </Tabs.Content>

        <Tabs.Content value="documentos">
          <div className="space-y-6">
            <PatientContractsSection
              userId={userId}
              organizationId={organizationId}
              patientId={patientId}
              patientDisplayName={firstDisplayName}
              phoneWhatsapp={phoneWhatsapp}
              contracts={contracts}
              onReload={async () => {
                await Promise.all([onReloadPatient(), onReloadClinical()]);
              }}
            />
            <CfpDocumentsPanel
              userId={userId}
              organizationId={organizationId}
              patientId={patientId}
              patientName={fullName}
              documents={cfpDocuments}
              sessions={clinicalSessions}
              onReload={onReloadClinical}
            />
          </div>
        </Tabs.Content>

        <Tabs.Content value="anamnese">
          <Card className="overflow-hidden">
            <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                    Entrevista Inicial
                  </p>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
                    Anamnese Inicial
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {anamnesis
                      ? `Preenchida ${
                          anamnesis.filledBy === "PATIENT_LINK"
                            ? "pelo paciente via link público"
                            : "pelo psicólogo"
                        }${anamnesis.templateName ? ` · Modelo: ${anamnesis.templateName}` : ""} · Atualizada em ${new Date(anamnesis.updatedAt).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}.`
                      : "Ainda não preenchida. Envie o link público acima ou escolha um modelo para registrar diretamente abaixo."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!anamnesis && anamnesisTemplates.length > 1 ? (
                    <select
                      aria-label="Escolher modelo de anamnese"
                      value={selectedAnamnesisTemplateId}
                      onChange={(e) =>
                        setSelectedAnamnesisTemplateId(e.target.value)
                      }
                      className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                    >
                      {anamnesisTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          Modelo: {tpl.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              </div>
            </CardHeader>

            <CardBody className="pt-5">
              <form onSubmit={handleSaveAnamnesis} className="space-y-5">
                {anamnesisError ? (
                  <AlertBanner tone="danger">{anamnesisError}</AlertBanner>
                ) : null}
                {anamnesisNotice ? (
                  <AlertBanner tone="success">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      {anamnesisNotice}
                    </span>
                  </AlertBanner>
                ) : null}

                {activeAnamnesisQuestions.map((question) => (
                  <AnamnesisQuestionField
                    key={question.id}
                    question={question}
                    idPrefix="q"
                    value={answers[question.id] ?? ""}
                    onChange={(nextVal) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [question.id]: nextVal,
                      }))
                    }
                  />
                ))}

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={savingAnamnesis}>
                    {savingAnamnesis ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    {savingAnamnesis ? "Salvando..." : "Salvar anamnese"}
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>
        </Tabs.Content>

        <Tabs.Content value="cadastro">
          <PatientForm
            defaults={formDefaults}
            submitLabel="Salvar alterações da ficha"
            onSave={async (input) => {
              await updatePatient({ userId, organizationId }, patientId, input);
              await onReloadPatient();
            }}
          />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
