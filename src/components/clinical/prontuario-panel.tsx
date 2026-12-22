"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eye,
  FileCheck2,
  FilePenLine,
  FilePlus2,
  Loader2,
  Lock,
  Plus,
  Printer,
  ShieldCheck,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Input,
  Textarea,
} from "@/components/ui/primitives";
import {
  ClinicalFormattingToolbar,
  ClinicalRichText,
} from "@/components/clinical/clinical-text";
import type {
  AnamnesisQuestionItem,
  ClinicalRecordType,
} from "@/lib/firebase/types";
import { openProntuarioPrintWindow } from "@/modules/clinical/print-prontuario";
import {
  addClinicalEvolutionAddendum,
  buildProntuarioExport,
  createClinicalEvolutionDraft,
  finalizeClinicalEvolution,
  updateClinicalEvolutionDraft,
  verifyEvolutionIntegrity,
  type ClinicalEvolutionItem,
  type ClinicalSessionOption,
} from "@/modules/clinical/service";
import {
  CLINICAL_RECORD_TYPE_META,
  CLINICAL_RECORD_TYPES,
  formatEvolutionDateBr,
} from "@/modules/clinical/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";

interface DraftEditorState {
  evolutionId: string | null;
  evolutionDate: string;
  recordType: ClinicalRecordType;
  sessionId: string;
  title: string;
  procedures: string;
  content: string;
}

export function ProntuarioPanel({
  userId,
  organizationId,
  patientId,
  initialSessionId,
  evolutions,
  sessions,
  anamnesisQuestions,
  anamnesisAnswers,
  onReload,
}: {
  userId: string;
  organizationId: string;
  patientId: string;
  initialSessionId?: string | null;
  evolutions: ClinicalEvolutionItem[];
  sessions: ClinicalSessionOption[];
  anamnesisQuestions: AnamnesisQuestionItem[];
  anamnesisAnswers: Record<string, string> | null;
  onReload: () => Promise<void>;
}) {
  const todayKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );

  const [filterStatus, setFilterStatus] = useState<
    "ALL" | "FINALIZED" | "DRAFT"
  >("ALL");
  const [showAnamnesisRef, setShowAnamnesisRef] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [draft, setDraft] = useState<DraftEditorState>({
    evolutionId: null,
    evolutionDate: todayKey,
    recordType: "SESSION_EVOLUTION",
    sessionId: "",
    title: "",
    procedures: "",
    content: "",
  });

  const [autosaveStatus, setAutosaveStatus] = useState<
    "idle" | "dirty" | "saving" | "saved" | "error"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);

  // Addendums state
  const [openAddendumForId, setOpenAddendumForId] = useState<string | null>(
    null,
  );
  const [addendumText, setAddendumText] = useState("");
  const [savingAddendum, setSavingAddendum] = useState(false);
  const [addendumError, setAddendumError] = useState<string | null>(null);

  // Integrity check feedback per evolution
  const [verifiedIds, setVerifiedIds] = useState<Record<string, boolean>>({});

  // Export PDF state
  const [includeAnamnesisExport, setIncludeAnamnesisExport] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const initializedFromSessionRef = useRef<string | null>(null);
  const savingLockRef = useRef(false);

  const sessionMap = useMemo(
    () => new Map(sessions.map((s) => [s.id, s])),
    [sessions],
  );

  // Auto-open or highlight when arriving from Agenda's "Escrever evolução" button (?sessionId=...)
  useEffect(() => {
    if (!initialSessionId) return;
    if (initializedFromSessionRef.current === initialSessionId) return;
    initializedFromSessionRef.current = initialSessionId;

    const existingForSession = evolutions.find(
      (e) => e.sessionId === initialSessionId,
    );
    if (existingForSession) {
      if (existingForSession.status === "DRAFT") {
        setDraft({
          evolutionId: existingForSession.id,
          evolutionDate: existingForSession.evolutionDate,
          recordType: existingForSession.recordType,
          sessionId: existingForSession.sessionId ?? "",
          title: existingForSession.title,
          procedures: existingForSession.procedures ?? "",
          content: existingForSession.content,
        });
        setEditorOpen(true);
        setAutosaveStatus("saved");
      } else {
        setOpenAddendumForId(existingForSession.id);
      }
      return;
    }

    const linkedSession = sessionMap.get(initialSessionId);
    setDraft({
      evolutionId: null,
      evolutionDate: linkedSession?.dateKey ?? todayKey,
      recordType: "SESSION_EVOLUTION",
      sessionId: initialSessionId,
      title: linkedSession
        ? `Sessão de ${formatEvolutionDateBr(linkedSession.dateKey)} (${linkedSession.startTime})`
        : "",
      procedures: "",
      content: "",
    });
    setEditorOpen(true);
    setAutosaveStatus("idle");
  }, [initialSessionId, evolutions, sessionMap, todayKey]);

  const persistDraft = useCallback(
    async (
      current: DraftEditorState,
      options?: { isManual?: boolean },
    ): Promise<string | null> => {
      if (savingLockRef.current) return current.evolutionId;
      // Don't auto-create completely blank drafts on mere modal open
      if (
        !current.evolutionId &&
        !current.content.trim() &&
        !current.title.trim() &&
        !current.procedures.trim()
      ) {
        if (!options?.isManual) return null;
      }

      savingLockRef.current = true;
      setAutosaveStatus("saving");
      setEditorError(null);

      try {
        const ctx = { userId, organizationId };
        if (!current.evolutionId) {
          const created = await createClinicalEvolutionDraft(ctx, {
            patientId,
            sessionId: current.sessionId || null,
            evolutionDate: current.evolutionDate,
            recordType: current.recordType,
            title: current.title,
            procedures: current.procedures || null,
            content: current.content,
          });
          setDraft((prev) => ({ ...prev, evolutionId: created.id }));
          setLastSavedAt(
            new Date().toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          );
          setAutosaveStatus("saved");
          await onReload();
          return created.id;
        }

        await updateClinicalEvolutionDraft(
          ctx,
          current.evolutionId,
          {
            sessionId: current.sessionId || null,
            evolutionDate: current.evolutionDate,
            recordType: current.recordType,
            title: current.title,
            procedures: current.procedures || null,
            content: current.content,
          },
          { skipAudit: !options?.isManual },
        );

        setLastSavedAt(
          new Date().toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
        setAutosaveStatus("saved");
        if (options?.isManual) {
          await onReload();
        }
        return current.evolutionId;
      } catch (err) {
        setAutosaveStatus("error");
        setEditorError(
          err instanceof Error
            ? err.message
            : "Não foi possível salvar o rascunho.",
        );
        return null;
      } finally {
        savingLockRef.current = false;
      }
    },
    [userId, organizationId, patientId, onReload],
  );

  // Debounced autosave (1.2s after last keystroke while editor is open & dirty)
  useEffect(() => {
    if (!editorOpen || autosaveStatus !== "dirty") return;
    const timer = setTimeout(() => {
      void persistDraft(draft, { isManual: false });
    }, 1200);
    return () => clearTimeout(timer);
  }, [editorOpen, autosaveStatus, draft, persistDraft]);

  function openNewEvolution() {
    setGlobalNotice(null);
    setEditorError(null);
    setConfirmFinalize(false);
    setPreviewMode(false);
    setDraft({
      evolutionId: null,
      evolutionDate: todayKey,
      recordType: "SESSION_EVOLUTION",
      sessionId: "",
      title: "",
      procedures: "",
      content: "",
    });
    setAutosaveStatus("idle");
    setLastSavedAt(null);
    setEditorOpen(true);
  }

  function openExistingDraft(evo: ClinicalEvolutionItem) {
    setGlobalNotice(null);
    setEditorError(null);
    setConfirmFinalize(false);
    setPreviewMode(false);
    setDraft({
      evolutionId: evo.id,
      evolutionDate: evo.evolutionDate,
      recordType: evo.recordType,
      sessionId: evo.sessionId ?? "",
      title: evo.title,
      procedures: evo.procedures ?? "",
      content: evo.content,
    });
    setAutosaveStatus("saved");
    setLastSavedAt(
      new Date(evo.updatedAt).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
    setEditorOpen(true);
  }

  function updateField<K extends keyof DraftEditorState>(
    key: K,
    value: DraftEditorState[K],
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setAutosaveStatus("dirty");
    setConfirmFinalize(false);
  }

  async function handleFinalize() {
    setEditorError(null);
    setGlobalNotice(null);

    if (draft.content.trim().length < 10) {
      setEditorError(
        "Escreva ao menos 10 caracteres no registro clínico antes de finalizar.",
      );
      setConfirmFinalize(false);
      return;
    }

    setFinalizing(true);
    try {
      const savedId = await persistDraft(draft, { isManual: true });
      if (!savedId) {
        setFinalizing(false);
        return;
      }

      await finalizeClinicalEvolution({ userId, organizationId }, savedId);
      setEditorOpen(false);
      setConfirmFinalize(false);
      setGlobalNotice(
        "Evolução finalizada e travada com carimbo de data/hora, CRP e hash SHA-256 (CFP Res. nº 01/2009).",
      );
      await onReload();
    } catch (err) {
      setEditorError(
        err instanceof Error
          ? err.message
          : "Não foi possível finalizar a evolução.",
      );
    } finally {
      setFinalizing(false);
    }
  }

  async function handleSubmitAddendum(
    e: React.FormEvent,
    evolutionId: string,
  ) {
    e.preventDefault();
    setAddendumError(null);
    setGlobalNotice(null);

    if (addendumText.trim().length < 5) {
      setAddendumError("Escreva ao menos 5 caracteres para registrar o adendo.");
      return;
    }

    setSavingAddendum(true);
    try {
      await addClinicalEvolutionAddendum(
        { userId, organizationId },
        evolutionId,
        { content: addendumText },
      );
      setAddendumText("");
      setOpenAddendumForId(null);
      setGlobalNotice(
        "Adendo registrado cronologicamente sem alterar o texto original.",
      );
      await onReload();
    } catch (err) {
      setAddendumError(
        err instanceof Error ? err.message : "Erro ao salvar adendo.",
      );
    } finally {
      setSavingAddendum(false);
    }
  }

  async function handleVerifyHash(evo: ClinicalEvolutionItem) {
    const valid = await verifyEvolutionIntegrity(evo);
    setVerifiedIds((prev) => ({ ...prev, [evo.id]: valid }));
  }

  async function handleExportProntuario() {
    setExportError(null);
    setExporting(true);
    try {
      const exportDoc = await buildProntuarioExport(
        { userId, organizationId },
        patientId,
        { includeAnamnesis: includeAnamnesisExport },
      );
      const opened = openProntuarioPrintWindow(exportDoc);
      if (!opened) {
        setExportError(
          "Não foi possível preparar a impressão neste navegador. Tente novamente ou use Ctrl+P.",
        );
      } else {
        const count = exportDoc.evolutions.length;
        setGlobalNotice(
          `Prontuário preparado para impressão/PDF (${count} ${count === 1 ? "evolução finalizada" : "evoluções finalizadas"} · Anotações Privadas excluídas).`,
        );
      }
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Não foi possível exportar o prontuário.",
      );
    } finally {
      setExporting(false);
    }
  }

  const finalizedCount = evolutions.filter(
    (e) => e.status === "FINALIZED",
  ).length;
  const draftCount = evolutions.filter((e) => e.status === "DRAFT").length;

  const filteredEvolutions = evolutions.filter((e) => {
    if (filterStatus === "ALL") return true;
    return e.status === filterStatus;
  });

  const anamnesisSummaryPairs = useMemo(() => {
    if (!anamnesisAnswers) return [];
    return anamnesisQuestions
      .map((q) => ({ label: q.label, value: anamnesisAnswers[q.id]?.trim() }))
      .filter((item): item is { label: string; value: string } =>
        Boolean(item.value),
      );
  }, [anamnesisQuestions, anamnesisAnswers]);

  return (
    <div className="space-y-5">
      {/* CFP Official Record Header */}
      <Card>
        <CardBody className="pt-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-primary" />
                  Prontuário Psicológico (Documento Oficial)
                </h2>
                <Badge tone="success">CFP Res. nº 01/2009</Badge>
              </div>
              <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                Registro objetivo, sucinto e técnico (demanda, procedimentos e
                evolução clínica). Após finalizar, o texto original fica{" "}
                <strong>travado e imutável</strong> nas regras do banco, com
                suporte a adendos datados.{" "}
                <em>Anotações Privadas nunca entram neste documento.</em>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openNewEvolution}
              >
                <FilePlus2 className="h-4 w-4" />
                Nova evolução
              </Button>
            </div>
          </div>

          {/* Export Prontuário bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-surface-muted/40 px-4 py-3">
            <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnamnesisExport}
                onChange={(e) => setIncludeAnamnesisExport(e.target.checked)}
              />
              Incluir Anamnese Inicial na exportação (Anotações Privadas e
              rascunhos são sempre excluídos)
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={handleExportProntuario}
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              Imprimir / Salvar PDF ({finalizedCount})
            </Button>
          </div>

          {exportError ? (
            <AlertBanner tone="danger">{exportError}</AlertBanner>
          ) : null}
          {globalNotice ? (
            <AlertBanner tone="success">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {globalNotice}
              </span>
            </AlertBanner>
          ) : null}
        </CardBody>
      </Card>

      {/* Collapsible Initial Anamnesis Quick Context */}
      {anamnesisSummaryPairs.length > 0 ? (
        <div className="rounded-xl border border-border bg-surface overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAnamnesisRef((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-surface-muted/40 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
              <ClipboardList className="h-4 w-4 text-primary" />
              Referência rápida: Anamnese Inicial ({anamnesisSummaryPairs.length}{" "}
              {anamnesisSummaryPairs.length === 1 ? "resposta" : "respostas"})
            </span>
            {showAnamnesisRef ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          {showAnamnesisRef ? (
            <div className="border-t border-border px-4 py-3 space-y-2.5 bg-surface-muted/20">
              {anamnesisSummaryPairs.map((pair, idx) => (
                <div key={idx} className="text-xs">
                  <p className="font-semibold text-foreground">{pair.label}</p>
                  <p className="text-muted-foreground mt-0.5 whitespace-pre-wrap">
                    {pair.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Draft Evolution Editor */}
      {editorOpen ? (
        <Card className="border-primary/40 shadow-sm">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  {draft.evolutionId
                    ? "Editando rascunho de evolução"
                    : "Nova evolução no Prontuário Psicológico"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Rascunhos são salvos automaticamente enquanto você digita e
                  podem ser editados livremente até a finalização.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {autosaveStatus === "saving" ? (
                  <Badge tone="neutral">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Salvando rascunho...
                  </Badge>
                ) : autosaveStatus === "saved" ? (
                  <Badge tone="success">
                    Rascunho salvo{lastSavedAt ? ` às ${lastSavedAt}` : ""}
                  </Badge>
                ) : autosaveStatus === "dirty" ? (
                  <Badge tone="warning">Alterações pendentes...</Badge>
                ) : null}
              </div>
            </div>
          </CardHeader>

          <CardBody className="space-y-4">
            {editorError ? (
              <AlertBanner tone="danger">{editorError}</AlertBanner>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="evo_date">Data do registro *</FieldLabel>
                <Input
                  id="evo_date"
                  type="date"
                  required
                  value={draft.evolutionDate}
                  onChange={(e) => updateField("evolutionDate", e.target.value)}
                />
              </div>

              <div>
                <FieldLabel htmlFor="evo_type">Tipo de registro</FieldLabel>
                <select
                  id="evo_type"
                  value={draft.recordType}
                  onChange={(e) =>
                    updateField(
                      "recordType",
                      e.target.value as ClinicalRecordType,
                    )
                  }
                  className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                >
                  {CLINICAL_RECORD_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {CLINICAL_RECORD_TYPE_META[rt].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel htmlFor="evo_session">
                  Sessão vinculada (opcional)
                </FieldLabel>
                <select
                  id="evo_session"
                  value={draft.sessionId}
                  onChange={(e) => updateField("sessionId", e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                >
                  <option value="">Registro avulso (sem sessão)</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatEvolutionDateBr(s.dateKey)} às {s.startTime} ·{" "}
                      {s.statusLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="evo_title">
                  Título resumido (opcional)
                </FieldLabel>
                <Input
                  id="evo_title"
                  value={draft.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  placeholder="Ex: Evolução clínica — manejo de ansiedade"
                />
              </div>

              <div>
                <FieldLabel htmlFor="evo_procedures">
                  Procedimentos técnicos adotados (CFP — opcional)
                </FieldLabel>
                <Input
                  id="evo_procedures"
                  value={draft.procedures}
                  onChange={(e) => updateField("procedures", e.target.value)}
                  placeholder="Ex: Escuta clínica, psicoeducação, reestruturação cognitiva"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <FieldLabel htmlFor="evo_content" className="mb-0">
                  Descrição técnica e evolução clínica *
                </FieldLabel>
                <button
                  type="button"
                  onClick={() => setPreviewMode((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {previewMode ? "Voltar ao editor" : "Pré-visualizar"}
                </button>
              </div>

              {previewMode ? (
                <div className="min-h-[180px] rounded-lg border border-border bg-surface-muted/30 p-4">
                  {draft.content.trim() ? (
                    <ClinicalRichText text={draft.content} />
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      Nenhum texto escrito ainda.
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <ClinicalFormattingToolbar
                    textareaRef={textareaRef}
                    value={draft.content}
                    onChange={(next) => updateField("content", next)}
                    disabled={finalizing}
                  />
                  <Textarea
                    ref={textareaRef}
                    id="evo_content"
                    rows={8}
                    value={draft.content}
                    onChange={(e) => updateField("content", e.target.value)}
                    className="rounded-t-none font-sans leading-relaxed"
                    placeholder="Registre de forma técnica e objetiva a evolução da sessão, intervenções realizadas e encaminhamentos (Res. CFP nº 01/2009)..."
                  />
                </div>
              )}
            </div>

            {confirmFinalize ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 dark:border-amber-800/70 dark:bg-amber-950/35 p-4 space-y-3">
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-200 inline-flex items-center gap-1.5">
                  <Lock className="h-4 w-4" />
                  Confirmar finalização e travamento definitivo?
                </p>
                <p className="text-xs text-amber-900 dark:text-amber-200/85 leading-relaxed">
                  Ao finalizar, o texto original desta evolução será{" "}
                  <strong>permanentemente travado</strong> no Firestore (com
                  data/hora, seu CRP e assinatura SHA-256). Caso precise
                  retificar ou complementar no futuro, você poderá registrar um{" "}
                  <strong>Adendo</strong> datado.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={finalizing}
                    onClick={() => setConfirmFinalize(false)}
                  >
                    Continuar editando
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={finalizing}
                    onClick={handleFinalize}
                  >
                    {finalizing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    {finalizing
                      ? "Finalizando..."
                      : "Sim, finalizar e travar agora"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    if (autosaveStatus === "dirty") {
                      await persistDraft(draft, { isManual: true });
                    }
                    setEditorOpen(false);
                  }}
                >
                  Fechar editor
                </Button>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={autosaveStatus === "saving" || finalizing}
                    onClick={() => void persistDraft(draft, { isManual: true })}
                  >
                    Salvar rascunho
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={autosaveStatus === "saving" || finalizing}
                    onClick={() => {
                      if (draft.content.trim().length < 10) {
                        setEditorError(
                          "Escreva ao menos 10 caracteres no registro clínico antes de finalizar.",
                        );
                        return;
                      }
                      setEditorError(null);
                      setConfirmFinalize(true);
                    }}
                  >
                    <Lock className="h-4 w-4" />
                    Finalizar evolução
                  </Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-border bg-surface p-1 gap-1">
          {(
            [
              { id: "ALL", label: `Todas (${evolutions.length})` },
              { id: "FINALIZED", label: `Finalizadas (${finalizedCount})` },
              { id: "DRAFT", label: `Rascunhos (${draftCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filterStatus === tab.id
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Evolutions Timeline */}
      {filteredEvolutions.length === 0 ? (
        <Card>
          <CardBody className="py-10 text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <FilePenLine className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-lg font-semibold text-foreground">
                Nenhuma evolução clínica registrada
              </p>
              <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                Clique em &ldquo;Nova evolução&rdquo; para iniciar um rascunho
                com salvamento automático ou abra direto de uma sessão na
                Agenda.
              </p>
            </div>
            {!editorOpen ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openNewEvolution}
              >
                <Plus className="h-4 w-4" />
                Escrever primeira evolução
              </Button>
            ) : null}
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredEvolutions.map((evo) => {
            const linkedSession = evo.sessionId
              ? sessionMap.get(evo.sessionId)
              : null;
            const isFinalized = evo.status === "FINALIZED";
            const isVerified = verifiedIds[evo.id];

            return (
              <Card
                key={evo.id}
                className={
                  isFinalized
                    ? "border-border"
                    : "border-amber-300/80 bg-amber-50/20 dark:border-amber-800/60 dark:bg-amber-950/20"
                }
              >
                <CardBody className="pt-5 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {formatEvolutionDateBr(evo.evolutionDate)}
                        </span>
                        <Badge tone="sage">
                          {CLINICAL_RECORD_TYPE_META[evo.recordType].shortLabel}
                        </Badge>
                        {isFinalized ? (
                          <Badge tone="success">
                            <Lock className="h-3 w-3" />
                            Finalizada · Imutável
                          </Badge>
                        ) : (
                          <Badge tone="warning">Rascunho editável</Badge>
                        )}
                        {linkedSession ? (
                          <Badge tone="neutral">
                            Sessão {formatEvolutionDateBr(linkedSession.dateKey)}{" "}
                            às {linkedSession.startTime}
                          </Badge>
                        ) : null}
                      </div>
                      <h3 className="font-serif text-lg font-semibold text-foreground">
                        {evo.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isFinalized ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openExistingDraft(evo)}
                        >
                          <FilePenLine className="h-3.5 w-3.5" />
                          Continuar editando
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setAddendumError(null);
                            setAddendumText("");
                            setOpenAddendumForId((curr) =>
                              curr === evo.id ? null : evo.id,
                            );
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar adendo
                        </Button>
                      )}
                    </div>
                  </div>

                  {evo.procedures ? (
                    <div className="rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-xs text-foreground">
                      <span className="font-semibold">
                        Procedimentos técnicos:{" "}
                      </span>
                      {evo.procedures}
                    </div>
                  ) : null}

                  <div className="rounded-lg border border-border/70 bg-surface p-3.5">
                    {evo.content.trim() ? (
                      <ClinicalRichText text={evo.content} />
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        Rascunho sem conteúdo ainda.
                      </p>
                    )}
                  </div>

                  {/* Finalization Stamp + SHA-256 Integrity Check */}
                  {isFinalized ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground border-t border-border/60">
                      <span>
                        Assinado por{" "}
                        <strong className="text-foreground">
                          {evo.authorNameSnapshot}
                        </strong>{" "}
                        (CRP {evo.authorCrpSnapshot ?? "não informado"}) em{" "}
                        {evo.finalizedAt
                          ? new Date(evo.finalizedAt).toLocaleString("pt-BR", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })
                          : ""}
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleVerifyHash(evo)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline cursor-pointer"
                        title="Clique para verificar a assinatura SHA-256 deste registro"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {isVerified === true
                          ? `Integridade verificada (${evo.contentSha256?.slice(0, 12)})`
                          : isVerified === false
                            ? "Alerta de integridade"
                            : `SHA-256: ${evo.contentSha256?.slice(0, 12)}`}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Última atualização em{" "}
                      {new Date(evo.updatedAt).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                      .
                    </p>
                  )}

                  {/* Chronological Addendums List */}
                  {evo.addendums.length > 0 ? (
                    <div className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/40 dark:border-amber-800/60 dark:bg-amber-950/25 p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                        Adendos cronológicos ({evo.addendums.length})
                      </p>
                      <div className="space-y-2.5">
                        {evo.addendums.map((ad) => (
                          <div
                            key={ad.id}
                            className="rounded-lg border border-amber-200/60 bg-surface dark:border-amber-900/50 p-3 space-y-1.5"
                          >
                            <p className="text-[11px] text-amber-900 dark:text-amber-300">
                              <strong>
                                {new Date(ad.createdAt).toLocaleString("pt-BR", {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                })}
                              </strong>{" "}
                              · {ad.authorNameSnapshot} (CRP{" "}
                              {ad.authorCrpSnapshot}) ·{" "}
                              <span className="font-mono">
                                {ad.contentSha256.slice(0, 10)}
                              </span>
                            </p>
                            <ClinicalRichText text={ad.content} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Inline Addendum Form */}
                  {openAddendumForId === evo.id && isFinalized ? (
                    <form
                      onSubmit={(e) => void handleSubmitAddendum(e, evo.id)}
                      className="rounded-xl border border-primary/30 bg-surface-muted/40 p-4 space-y-3"
                    >
                      <div>
                        <FieldLabel htmlFor={`ad_${evo.id}`}>
                          Novo adendo / retificação (append-only)
                        </FieldLabel>
                        <Textarea
                          id={`ad_${evo.id}`}
                          rows={3}
                          value={addendumText}
                          onChange={(e) => setAddendumText(e.target.value)}
                          placeholder="Registre o complemento ou retificação clínica. O texto original da evolução permanece intacto."
                        />
                      </div>
                      {addendumError ? (
                        <AlertBanner tone="danger">{addendumError}</AlertBanner>
                      ) : null}
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setOpenAddendumForId(null)}
                        >
                          Cancelar
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={savingAddendum}
                        >
                          {savingAddendum ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : null}
                          Salvar adendo imutável
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
