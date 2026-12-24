"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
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
  EvolutionTemplateDoc,
} from "@/lib/firebase/types";
import { EVOLUTION_APPROACH_META } from "@/modules/templates/presets";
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
  evolutionTemplates = [],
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
  evolutionTemplates?: EvolutionTemplateDoc[];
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
  const [pendingTemplate, setPendingTemplate] =
    useState<EvolutionTemplateDoc | null>(null);
  const [appliedTemplateName, setAppliedTemplateName] = useState<string | null>(
    null,
  );

  const sortedEvolutionTemplates = useMemo(() => {
    return [...evolutionTemplates].sort(
      (a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)),
    );
  }, [evolutionTemplates]);

  const quickFavoriteTemplates = useMemo(() => {
    const favs = sortedEvolutionTemplates.filter((t) => t.isFavorite);
    return favs.length > 0 ? favs.slice(0, 4) : sortedEvolutionTemplates.slice(0, 3);
  }, [sortedEvolutionTemplates]);

  function applyEvolutionTemplate(
    tpl: EvolutionTemplateDoc,
    mode: "replace" | "append",
  ) {
    setDraft((prev) => {
      const nextContent =
        mode === "append" && prev.content.trim()
          ? `${prev.content.trimEnd()}\n\n${tpl.contentTemplate}`
          : tpl.contentTemplate;
      const nextProcedures = prev.procedures.trim()
        ? prev.procedures
        : (tpl.defaultProcedures ?? "");
      const nextRecordType =
        !prev.content.trim() && prev.recordType === "SESSION_EVOLUTION"
          ? tpl.defaultRecordType
          : prev.recordType;

      return {
        ...prev,
        content: nextContent,
        procedures: nextProcedures,
        recordType: nextRecordType,
      };
    });
    setAutosaveStatus("dirty");
    setConfirmFinalize(false);
    setPendingTemplate(null);
    setAppliedTemplateName(tpl.name);
    setPreviewMode(false);
  }

  function requestApplyTemplate(tpl: EvolutionTemplateDoc) {
    if (draft.content.trim().length > 0) {
      setPendingTemplate(tpl);
      return;
    }
    applyEvolutionTemplate(tpl, "replace");
  }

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
    setPendingTemplate(null);
    setAppliedTemplateName(null);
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
    setPendingTemplate(null);
    setAppliedTemplateName(null);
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
      setAddendumError(
        "Escreva ao menos 5 caracteres para registrar o adendo.",
      );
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
      {/* CFP Official Record Header (Eucalyptus identity) */}
      <Card className="overflow-hidden border-l-4 border-l-primary">
        <div className="bg-editorial-atmosphere border-b border-border/70 px-5 py-5 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                  Documento Oficial
                </span>
                <Badge tone="success">CFP Res. nº 01/2009</Badge>
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground inline-flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-primary shrink-0" />
                Prontuário Psicológico
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl leading-relaxed">
                Registro objetivo, sucinto e técnico (demanda, procedimentos e
                evolução clínica). Após finalizar, o texto original fica{" "}
                <strong className="text-foreground">travado e imutável</strong>{" "}
                nas regras do banco, com suporte a adendos datados.{" "}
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
        </div>

        <CardBody className="pt-4 space-y-3.5">
          {/* Export Prontuário bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-border bg-surface-muted/40 px-4 py-3">
            <label className="inline-flex items-center gap-2.5 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnamnesisExport}
                onChange={(e) => setIncludeAnamnesisExport(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary shrink-0"
              />
              <span>
                Incluir Anamnese Inicial na exportação{" "}
                <span className="text-muted-foreground">
                  (Anotações Privadas e rascunhos são sempre excluídos)
                </span>
              </span>
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={handleExportProntuario}
              className="shrink-0"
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
        <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-2xs">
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
            <div className="border-t border-border px-4 py-3.5 space-y-3 bg-surface-muted/20">
              {anamnesisSummaryPairs.map((pair, idx) => (
                <div key={idx} className="text-xs leading-relaxed">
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

      {/* Distraction-Free Clinical Notebook Editor */}
      {editorOpen ? (
        <Card className="overflow-hidden rounded-3xl border-primary/35 shadow-[var(--shadow-elevated)]">
          <div className="bg-editorial-atmosphere border-b border-border/80 px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                  Caderno Clínico · Rascunho
                </p>
                <h3 className="font-serif text-lg sm:text-xl font-semibold text-foreground mt-0.5">
                  {draft.evolutionId
                    ? "Editando rascunho de evolução"
                    : "Nova evolução no Prontuário Psicológico"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Salvamento automático ativo enquanto você escreve · editável
                  livremente até a finalização.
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
          </div>

          <CardBody className="pt-5 space-y-5">
            {editorError ? (
              <AlertBanner tone="danger">{editorError}</AlertBanner>
            ) : null}

            {/* Quick "Usar modelo" bar (Official Prontuário only) */}
            {sortedEvolutionTemplates.length > 0 ? (
              <div className="rounded-2xl border border-border/80 bg-surface-muted/40 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground mr-1">
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      Usar modelo:
                    </span>
                    {quickFavoriteTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        disabled={finalizing}
                        onClick={() => requestApplyTemplate(tpl)}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {tpl.isFavorite ? (
                          <Star
                            className="h-3 w-3 text-terracotta shrink-0"
                            fill="currentColor"
                          />
                        ) : null}
                        <span>{tpl.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Escolher outro modelo de evolução"
                      value=""
                      disabled={finalizing}
                      onChange={(e) => {
                        const found = sortedEvolutionTemplates.find(
                          (t) => t.id === e.target.value,
                        );
                        if (found) requestApplyTemplate(found);
                      }}
                      className="h-8 rounded-xl border border-border bg-surface px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                    >
                      <option value="">Todos os modelos ({sortedEvolutionTemplates.length})...</option>
                      {sortedEvolutionTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} ({EVOLUTION_APPROACH_META[tpl.approach].shortLabel})
                        </option>
                      ))}
                    </select>
                    <Link
                      href="/configuracoes"
                      className="text-[11px] font-medium text-primary hover:underline whitespace-nowrap"
                    >
                      Gerenciar
                    </Link>
                  </div>
                </div>

                {appliedTemplateName && !pendingTemplate ? (
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Modelo <strong>{appliedTemplateName}</strong> aplicado —
                    fique à vontade para ajustar livremente antes de finalizar.
                  </p>
                ) : null}

                {pendingTemplate ? (
                  <div className="rounded-xl border border-amber-300/90 bg-amber-50/75 dark:border-amber-800/70 dark:bg-amber-950/35 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                      Já existe texto escrito neste rascunho. Como deseja aplicar
                      o modelo <strong>{pendingTemplate.name}</strong>?
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          applyEvolutionTemplate(pendingTemplate, "append")
                        }
                      >
                        Anexar ao final
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          applyEvolutionTemplate(pendingTemplate, "replace")
                        }
                      >
                        Substituir texto
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setPendingTemplate(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="evo_date">Data do registro *</FieldLabel>
                <Input
                  id="evo_date"
                  type="date"
                  required
                  value={draft.evolutionDate}
                  onChange={(e) => updateField("evolutionDate", e.target.value)}
                  className="font-mono"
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
                  className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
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
                  className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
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

            <div className="grid gap-3.5 sm:grid-cols-2">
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
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <FieldLabel htmlFor="evo_content" className="mb-0">
                  Descrição técnica e evolução clínica *
                </FieldLabel>
                <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(false)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      !previewMode
                        ? "bg-surface text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Pencil className="h-3 w-3" />
                    Escrever
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(true)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      previewMode
                        ? "bg-surface text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    Pré-visualizar
                  </button>
                </div>
              </div>

              {previewMode ? (
                <div className="min-h-[240px] rounded-2xl border border-border bg-surface-muted/25 p-5">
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
                    tone="official"
                  />
                  <Textarea
                    ref={textareaRef}
                    id="evo_content"
                    rows={10}
                    value={draft.content}
                    onChange={(e) => updateField("content", e.target.value)}
                    className="rounded-t-none rounded-b-2xl font-sans text-[15px] leading-[1.75] px-4 py-3.5"
                    placeholder="Registre de forma técnica e objetiva a evolução da sessão, intervenções realizadas e encaminhamentos (Res. CFP nº 01/2009)..."
                  />
                </div>
              )}
            </div>

            {confirmFinalize ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/80 dark:border-amber-800/70 dark:bg-amber-950/35 p-4 space-y-3">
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
              <div className="sticky bottom-0 z-10 -mx-5 sm:static sm:mx-0 flex flex-wrap items-center justify-between gap-2 bg-surface/95 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none px-5 sm:px-0 py-3 sm:py-0 sm:pt-3 border-t border-border/80">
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
        <div className="inline-flex rounded-xl border border-border bg-surface p-1 gap-1 shadow-2xs">
          {(
            [
              { id: "ALL", label: "Todas", count: evolutions.length },
              { id: "FINALIZED", label: "Finalizadas", count: finalizedCount },
              { id: "DRAFT", label: "Rascunhos", count: draftCount },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filterStatus === tab.id
                  ? "bg-accent text-accent-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Editorial Clinical Timeline */}
      {filteredEvolutions.length === 0 ? (
        <Card>
          <CardBody className="py-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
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
        <div className="relative space-y-4 sm:pl-7 sm:before:content-[''] sm:before:absolute sm:before:left-2.5 sm:before:top-4 sm:before:bottom-4 sm:before:w-px sm:before:bg-border">
          {filteredEvolutions.map((evo) => {
            const linkedSession = evo.sessionId
              ? sessionMap.get(evo.sessionId)
              : null;
            const isFinalized = evo.status === "FINALIZED";
            const isVerified = verifiedIds[evo.id];

            return (
              <div key={evo.id} className="relative">
                {/* Timeline Marker Node */}
                <span
                  aria-hidden="true"
                  className={`hidden sm:flex absolute -left-7 top-6 h-5 w-5 items-center justify-center rounded-full border-2 border-background ${
                    isFinalized
                      ? "bg-primary text-primary-foreground"
                      : "bg-amber-400 text-amber-950 dark:bg-amber-500"
                  }`}
                >
                  {isFinalized ? (
                    <Lock className="h-2.5 w-2.5" />
                  ) : (
                    <FilePenLine className="h-2.5 w-2.5" />
                  )}
                </span>

                <Card
                  className={
                    isFinalized
                      ? "border-border"
                      : "border-amber-300/80 bg-amber-50/20 dark:border-amber-800/60 dark:bg-amber-950/20"
                  }
                >
                  <CardBody className="pt-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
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
                              Sessão{" "}
                              <span className="font-mono">
                                {formatEvolutionDateBr(linkedSession.dateKey)}{" "}
                                {linkedSession.startTime}
                              </span>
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
                      <div className="rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2 text-xs text-foreground leading-relaxed">
                        <span className="font-semibold text-primary">
                          Procedimentos técnicos:{" "}
                        </span>
                        {evo.procedures}
                      </div>
                    ) : null}

                    <div className="rounded-2xl border border-border/75 bg-surface-muted/15 px-4 py-3.5">
                      {evo.content.trim() ? (
                        <ClinicalRichText text={evo.content} />
                      ) : (
                        <p className="text-xs text-muted-foreground italic">
                          Rascunho sem conteúdo ainda.
                        </p>
                      )}
                    </div>

                    {/* Refined CFP Finalization Stamp + SHA-256 Integrity Pill */}
                    {isFinalized ? (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 text-[11px] text-muted-foreground border-t border-border/70">
                        <span className="leading-relaxed">
                          Assinado por{" "}
                          <strong className="text-foreground">
                            {evo.authorNameSnapshot}
                          </strong>{" "}
                          <span className="font-mono">
                            (CRP {evo.authorCrpSnapshot ?? "não informado"})
                          </span>{" "}
                          em{" "}
                          <span className="font-mono">
                            {evo.finalizedAt
                              ? new Date(evo.finalizedAt).toLocaleString(
                                  "pt-BR",
                                  {
                                    dateStyle: "short",
                                    timeStyle: "short",
                                  },
                                )
                              : ""}
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={() => void handleVerifyHash(evo)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                            isVerified === true
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : isVerified === false
                                ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                                : "border-border bg-surface-muted/50 text-primary hover:bg-accent"
                          }`}
                          title="Clique para verificar a assinatura SHA-256 deste registro"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          {isVerified === true
                            ? `Íntegro · ${evo.contentSha256?.slice(0, 12)}`
                            : isVerified === false
                              ? "Alerta de integridade"
                              : `SHA-256 · ${evo.contentSha256?.slice(0, 12)}`}
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Última atualização em{" "}
                        <span className="font-mono">
                          {new Date(evo.updatedAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </span>
                        .
                      </p>
                    )}

                    {/* Chronological Addendums List (Terracotta Editorial Highlight) */}
                    {evo.addendums.length > 0 ? (
                      <div className="space-y-2.5 rounded-2xl border border-amber-200/80 border-l-4 border-l-terracotta bg-amber-50/40 dark:border-amber-800/60 dark:border-l-terracotta dark:bg-amber-950/25 p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-900 dark:text-amber-200">
                          Adendos cronológicos ({evo.addendums.length})
                        </p>
                        <div className="space-y-2.5">
                          {evo.addendums.map((ad) => (
                            <div
                              key={ad.id}
                              className="rounded-xl border border-amber-200/60 bg-surface dark:border-amber-900/50 p-3.5 space-y-1.5"
                            >
                              <p className="text-[11px] text-amber-900 dark:text-amber-300">
                                <strong className="font-mono">
                                  {new Date(ad.createdAt).toLocaleString(
                                    "pt-BR",
                                    {
                                      dateStyle: "short",
                                      timeStyle: "short",
                                    },
                                  )}
                                </strong>{" "}
                                · {ad.authorNameSnapshot} (CRP{" "}
                                {ad.authorCrpSnapshot}) ·{" "}
                                <span className="font-mono opacity-80">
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
                        className="rounded-2xl border border-primary/30 bg-surface-muted/40 p-4 space-y-3"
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
                          <AlertBanner tone="danger">
                            {addendumError}
                          </AlertBanner>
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
