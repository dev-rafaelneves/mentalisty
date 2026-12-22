"use client";

import { useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileCheck2,
  FileLock2,
  Link2,
  Loader2,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Textarea,
} from "@/components/ui/primitives";
import {
  PatientForm,
  type PatientFormDefaults,
} from "@/components/patient-form";
import { ProntuarioPanel } from "@/components/clinical/prontuario-panel";
import { PrivateNotesPanel } from "@/components/clinical/private-notes-panel";
import type { AnamnesisQuestionItem } from "@/lib/firebase/types";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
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

export type PatientDetailTabKey =
  | "prontuario"
  | "privadas"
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
  anamnesis,
  activeIntakeExpiresAt,
  evolutions,
  privateNotes,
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
  anamnesis: {
    answers: Record<string, string>;
    filledBy: "PATIENT_LINK" | "PSYCHOLOGIST";
    submittedAt: string | null;
    updatedAt: string;
  } | null;
  activeIntakeExpiresAt: string | null;
  evolutions: ClinicalEvolutionItem[];
  privateNotes: PrivateNoteItem[];
  clinicalSessions: ClinicalSessionOption[];
  showArchivedNotes: boolean;
  onToggleShowArchivedNotes: (next: boolean) => void;
  onTabOpened?: (tab: PatientDetailTabKey) => void;
  onReloadPatient: () => Promise<void>;
  onReloadClinical: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<PatientDetailTabKey>(initialTab);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [generatingLink, setGeneratingLink] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<{
    url: string;
    expiresAt: string;
    whatsappUrl: string;
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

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

  async function handleStatusChange(nextStatus: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    setStatusNotice(null);
    setStatusBusy(true);
    try {
      await updatePatientStatus({ userId, organizationId }, patientId, nextStatus);
      setStatusNotice(
        nextStatus === "ARCHIVED"
          ? "Paciente arquivado (prontuário preservado conforme Res. CFP 01/2009)."
          : "Status do paciente atualizado.",
      );
      await onReloadPatient();
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleGenerateLink() {
    setLinkError(null);
    setLinkCopied(false);
    setGeneratingLink(true);
    try {
      const result = await createPatientIntakeToken(
        { userId, organizationId },
        patientId,
        { expiresInDays: 7 },
      );

      const baseUrl =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_APP_URL || "https://mentalisty.web.app";
      const url = `${baseUrl}/anamnese?token=${encodeURIComponent(result.rawToken)}`;
      const displayName = socialName || fullName.split(" ")[0];
      const msg = `Olá ${displayName}! Para agilizar nosso início, peço que preencha seus dados e a anamnese inicial neste link seguro (válido por 7 dias): ${url}`;

      setGeneratedLink({
        url,
        expiresAt: result.expiresAt.toISOString(),
        whatsappUrl: buildWhatsAppUrl(phoneWhatsapp ?? "", msg),
      });
      await onReloadPatient();
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : "Não foi possível gerar o link.",
      );
    } finally {
      setGeneratingLink(false);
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
      await savePatientAnamnesisByPsychologist(
        { userId, organizationId },
        patientId,
        parsed.data,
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
  const finalizedEvolutionsCount = evolutions.filter(
    (e) => e.status === "FINALIZED",
  ).length;
  const draftEvolutionsCount = evolutions.length - finalizedEvolutionsCount;
  const activePrivateNotesCount = privateNotes.filter(
    (n) => !n.archivedAt,
  ).length;

  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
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
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {phoneWhatsapp ? `WhatsApp: ${phoneWhatsapp}` : "Sem WhatsApp informado"}
                {lgpdConsentAt
                  ? ` · Consentimento em ${new Date(lgpdConsentAt).toLocaleDateString("pt-BR")}`
                  : ""}
                {archivedAt
                  ? ` · Arquivado em ${new Date(archivedAt).toLocaleDateString("pt-BR")}`
                  : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {phoneWhatsapp ? (
                <a
                  href={buildWhatsAppUrl(
                    phoneWhatsapp,
                    `Olá ${socialName || fullName.split(" ")[0]}, tudo bem?`,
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

          {statusNotice ? <AlertBanner tone="success">{statusNotice}</AlertBanner> : null}

          {status === "ARCHIVED" ? (
            <AlertBanner tone="neutral" title="Paciente arquivado (Resolução CFP nº 01/2009)">
              Seguindo a exigência legal de guarda mínima de 5 anos para documentos psicológicos,
              pacientes não são excluídos permanentemente. Você pode reativar a ficha a qualquer momento.
            </AlertBanner>
          ) : null}

          {/* Public Intake Link Generator */}
          <div className="rounded-xl border border-border bg-surface-muted/50 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground inline-flex items-center gap-1.5">
                  <Link2 className="h-4 w-4 text-primary" />
                  Link público de Cadastro + Anamnese Inicial (LGPD)
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  O paciente preenche no celular sem precisar criar conta. Uso único, validade de 7 dias;
                  assim que ele envia, as respostas são importadas para esta ficha privada.
                </p>
                {activeIntakeExpiresAt && !generatedLink ? (
                  <p className="text-xs text-primary mt-1">
                    Existe um link ativo aguardando resposta (expira em{" "}
                    {new Date(activeIntakeExpiresAt).toLocaleDateString("pt-BR")}). Gerar um novo
                    invalidará o anterior.
                  </p>
                ) : null}
              </div>

              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={generatingLink}
                onClick={handleGenerateLink}
              >
                {generatingLink ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                {generatedLink ? "Gerar novo link" : "Gerar link de anamnese"}
              </Button>
            </div>

            {linkError ? <AlertBanner tone="danger">{linkError}</AlertBanner> : null}

            {generatedLink ? (
              <div className="rounded-lg border border-emerald-200 bg-white p-3 space-y-2.5">
                <p className="text-xs font-medium text-emerald-900">
                  Link seguro gerado (válido até{" "}
                  {new Date(generatedLink.expiresAt).toLocaleDateString("pt-BR")}):
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={generatedLink.url}
                    aria-label="URL pública de anamnese"
                    className="flex-1 rounded-lg border border-border bg-surface-muted/60 px-3 py-1.5 text-xs font-mono text-foreground"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(generatedLink.url);
                        setLinkCopied(true);
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {linkCopied ? "Copiado!" : "Copiar"}
                    </Button>
                    <a
                      href={generatedLink.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button type="button" size="sm">
                        <MessageCircle className="h-3.5 w-3.5" />
                        Enviar no WhatsApp
                        <ExternalLink className="h-3 w-3" />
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
        <Tabs.List className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1">
          <Tabs.Trigger
            value="prontuario"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4" />
            Prontuário Psicológico
            <Badge tone={finalizedEvolutionsCount > 0 ? "success" : "neutral"}>
              {finalizedEvolutionsCount}
              {draftEvolutionsCount > 0 ? ` + ${draftEvolutionsCount} rasc.` : ""}
            </Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="privadas"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-amber-100 data-[state=active]:text-amber-950 cursor-pointer"
          >
            <FileLock2 className="h-4 w-4" />
            Anotações Privadas
            <Badge tone="warning">{activePrivateNotesCount}</Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="anamnese"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
          >
            <ClipboardList className="h-4 w-4" />
            Anamnese Inicial
            {anamnesis ? (
              <Badge tone="success" className="ml-1">
                Preenchida
              </Badge>
            ) : null}
          </Tabs.Trigger>

          <Tabs.Trigger
            value="cadastro"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
          >
            <UserRound className="h-4 w-4" />
            Ficha Cadastral &amp; Receita Saúde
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

        <Tabs.Content value="anamnese">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-foreground">
                    Anamnese Inicial
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {anamnesis
                      ? `Preenchida ${
                          anamnesis.filledBy === "PATIENT_LINK"
                            ? "pelo paciente via link público"
                            : "pelo psicólogo"
                        } · Atualizada em ${new Date(anamnesis.updatedAt).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}.`
                      : "Ainda não preenchida. Envie o link público acima ou registre diretamente abaixo."}
                  </p>
                </div>
                <Badge tone="sage">Sigilo Clínico</Badge>
              </div>
            </CardHeader>

            <CardBody>
              <form onSubmit={handleSaveAnamnesis} className="space-y-4">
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

                {anamnesisQuestions.map((question) => (
                  <div key={question.id}>
                    <FieldLabel htmlFor={`q_${question.id}`}>
                      {question.label}
                      {question.required ? " *" : ""}
                    </FieldLabel>
                    <Textarea
                      id={`q_${question.id}`}
                      value={answers[question.id] ?? ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [question.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        question.placeholder || "Registre as observações iniciais..."
                      }
                    />
                  </div>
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
