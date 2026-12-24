"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileBadge2,
  FileCheck2,
  FileText,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
  Textarea,
} from "@/components/ui/primitives";
import type { CfpDocumentDoc, CfpDocumentType } from "@/lib/firebase/types";
import {
  auditCfpDocumentExport,
  CFP_DOCUMENT_TYPE_META,
  createCfpDocumentDraft,
  finalizeCfpDocument,
  updateCfpDocumentDraft,
  verifyCfpDocumentIntegrity,
} from "@/modules/clinical/cfp-documents";
import { openCfpDocumentPrintWindow } from "@/modules/clinical/print-cfp-documents";
import type { ClinicalSessionOption } from "@/modules/clinical/service";
import { openAttendanceDeclarationPrintWindow } from "@/modules/finance/print-documents";
import { buildAttendanceDeclarationDocument } from "@/modules/finance/service";
import { formatDateKeyBr } from "@/modules/finance/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";

interface DraftFormState {
  id: string | null;
  type: CfpDocumentType;
  issueDate: string;
  title: string;
  requester: string;
  purpose: string;
  certificateStatement: string;
  cidCode: string;
  leaveDays: string;
  validityNote: string;
  reportDemandDescription: string;
  reportProcedure: string;
  reportAnalysis: string;
  reportConclusion: string;
  reportReferences: string;
}

export function CfpDocumentsPanel({
  userId,
  organizationId,
  patientId,
  patientName,
  documents,
  sessions,
  onReload,
}: {
  userId: string;
  organizationId: string;
  patientId: string;
  patientName: string;
  documents: CfpDocumentDoc[];
  sessions: ClinicalSessionOption[];
  onReload: () => Promise<void>;
}) {
  const todayKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );

  const [editor, setEditor] = useState<DraftFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [finalizingId, setFinalizingId] = useState<string | null>(null);
  const [confirmFinalizeId, setConfirmFinalizeId] = useState<string | null>(
    null,
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [integrityMap, setIntegrityMap] = useState<Record<string, boolean>>({});
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [printingDeclaration, setPrintingDeclaration] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === "COMPLETED"),
    [sessions],
  );

  useEffect(() => {
    if (!selectedSessionId && completedSessions.length > 0) {
      setSelectedSessionId(completedSessions[0].id);
    }
  }, [completedSessions, selectedSessionId]);

  useEffect(() => {
    let active = true;
    const finalized = documents.filter((d) => d.status === "FINALIZED");
    if (finalized.length === 0) return;

    void Promise.all(
      finalized.map(async (d) => [d.id, await verifyCfpDocumentIntegrity(d)] as const),
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, boolean> = {};
      for (const [id, ok] of entries) {
        next[id] = ok;
      }
      setIntegrityMap(next);
    });

    return () => {
      active = false;
    };
  }, [documents]);

  function openNewDraft(type: CfpDocumentType) {
    setError(null);
    setNotice(null);
    setConfirmFinalizeId(null);
    setEditor({
      id: null,
      type,
      issueDate: todayKey,
      title: CFP_DOCUMENT_TYPE_META[type].defaultTitle,
      requester: patientName,
      purpose: "",
      certificateStatement: "",
      cidCode: "",
      leaveDays: "",
      validityNote:
        "Documento válido exclusivamente para a finalidade acima declarada.",
      reportDemandDescription: "",
      reportProcedure: "",
      reportAnalysis: "",
      reportConclusion: "",
      reportReferences: "",
    });
  }

  function openEditDraft(doc: CfpDocumentDoc) {
    setError(null);
    setNotice(null);
    setConfirmFinalizeId(null);
    setEditor({
      id: doc.id,
      type: doc.type,
      issueDate: doc.issueDate,
      title: doc.title,
      requester: doc.requester,
      purpose: doc.purpose,
      certificateStatement: doc.certificateStatement ?? "",
      cidCode: doc.cidCode ?? "",
      leaveDays: doc.leaveDays ? String(doc.leaveDays) : "",
      validityNote: doc.validityNote ?? "",
      reportDemandDescription: doc.reportDemandDescription ?? "",
      reportProcedure: doc.reportProcedure ?? "",
      reportAnalysis: doc.reportAnalysis ?? "",
      reportConclusion: doc.reportConclusion ?? "",
      reportReferences: doc.reportReferences ?? "",
    });
  }

  function buildPayload(form: DraftFormState) {
    const parsedLeave = form.leaveDays.trim()
      ? Number.parseInt(form.leaveDays.trim(), 10)
      : null;
    return {
      patientId,
      type: form.type,
      issueDate: form.issueDate,
      title: form.title,
      requester: form.requester,
      purpose: form.purpose,
      certificateStatement: form.certificateStatement,
      cidCode: form.cidCode,
      leaveDays: Number.isNaN(parsedLeave ?? NaN) ? null : parsedLeave,
      validityNote: form.validityNote,
      reportDemandDescription: form.reportDemandDescription,
      reportProcedure: form.reportProcedure,
      reportAnalysis: form.reportAnalysis,
      reportConclusion: form.reportConclusion,
      reportReferences: form.reportReferences,
    };
  }

  async function handleSaveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const payload = buildPayload(editor);
      if (editor.id) {
        const updated = await updateCfpDocumentDraft(
          { userId, organizationId },
          editor.id,
          payload,
        );
        setEditor({ ...editor, id: updated.id });
        setNotice(
          `Rascunho ${updated.documentCode} salvo. Revise e clique em "Finalizar e Travar" quando estiver pronto para emissão oficial.`,
        );
      } else {
        const created = await createCfpDocumentDraft(
          { userId, organizationId },
          payload,
        );
        setEditor({ ...editor, id: created.id });
        setNotice(
          `Rascunho ${created.documentCode} criado com segurança.`,
        );
      }
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o rascunho.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleFinalize(docId: string) {
    setError(null);
    setNotice(null);
    setFinalizingId(docId);
    try {
      // If editing this exact doc right now, save latest edits before finalizing
      if (editor && editor.id === docId) {
        await updateCfpDocumentDraft(
          { userId, organizationId },
          docId,
          buildPayload(editor),
        );
      }
      const finalized = await finalizeCfpDocument(
        { userId, organizationId },
        docId,
      );
      setConfirmFinalizeId(null);
      if (editor?.id === docId) {
        setEditor(null);
      }
      setNotice(
        `${CFP_DOCUMENT_TYPE_META[finalized.type].label} ${finalized.documentCode} finalizado e travado com carimbo CRP + selo SHA-256.`,
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível finalizar o documento CFP.",
      );
    } finally {
      setFinalizingId(null);
    }
  }

  async function handlePrintDocument(doc: CfpDocumentDoc) {
    setError(null);
    const opened = openCfpDocumentPrintWindow(doc);
    if (!opened) {
      setError(
        "Não foi possível preparar a impressão do PDF neste navegador.",
      );
      return;
    }
    await auditCfpDocumentExport({ userId, organizationId }, doc).catch(
      () => {},
    );
  }

  async function handlePrintAttendanceDeclaration() {
    if (!selectedSessionId) return;
    setError(null);
    setNotice(null);
    setPrintingDeclaration(true);
    try {
      const doc = await buildAttendanceDeclarationDocument(
        { userId, organizationId },
        selectedSessionId,
      );
      const opened = openAttendanceDeclarationPrintWindow(doc);
      if (!opened) {
        setError(
          "Não foi possível preparar a impressão da Declaração de Comparecimento.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao gerar Declaração de Comparecimento.",
      );
    } finally {
      setPrintingDeclaration(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {notice ? (
        <AlertBanner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
        </AlertBanner>
      ) : null}

      {/* Header & Quick Creation Bar */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                Resolução CFP nº 06/2019 · Padrão Editorial M + Ψ
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
                Documentos Psicológicos Oficiais
              </h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-2xl leading-relaxed">
                Elabore <strong>Atestados (Art. 10)</strong>,{" "}
                <strong>Relatórios (Art. 11)</strong>,{" "}
                <strong>Laudos (Art. 13)</strong> e{" "}
                <strong>Pareceres Psicológicos (Art. 14)</strong> com campos
                guiados, travamento imutável após finalização (CRP + SHA-256) e
                guarda legal de 5 anos.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openNewDraft("PSYCHOLOGICAL_CERTIFICATE")}
              >
                <Plus className="h-4 w-4" />
                Atestado (Art. 10)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openNewDraft("PSYCHOLOGICAL_REPORT")}
              >
                <Plus className="h-4 w-4" />
                Relatório (Art. 11)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openNewDraft("PSYCHOLOGICAL_ASSESSMENT_REPORT")}
              >
                <Plus className="h-4 w-4" />
                Laudo (Art. 13)
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => openNewDraft("PSYCHOLOGICAL_OPINION")}
              >
                <Plus className="h-4 w-4" />
                Parecer (Art. 14)
              </Button>
            </div>
          </div>
        </CardHeader>

        {/* Quick Shortcut: Declaração de Comparecimento (from Completed Sessions) */}
        <CardBody className="py-4 bg-surface-muted/35">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4 text-primary shrink-0" />
                Atalho rápido: Declaração de Comparecimento (Res. CFP nº 06/2019 · Art. 9º)
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Sem registro de sintomas ou diagnóstico — gerada diretamente a
                partir de sessões marcadas como Realizadas.
              </p>
            </div>

            {completedSessions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Selecionar sessão realizada para declaração"
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="h-9 rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                >
                  {completedSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatDateKeyBr(s.dateKey)} · {s.startTime}–{s.endTime} (
                      {s.modality === "ONLINE" ? "Online" : "Presencial"})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={printingDeclaration || !selectedSessionId}
                  onClick={handlePrintAttendanceDeclaration}
                >
                  {printingDeclaration ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Printer className="h-3.5 w-3.5" />
                  )}
                  Emitir Declaração (PDF)
                </Button>
              </div>
            ) : (
              <Badge tone="neutral">
                Nenhuma sessão realizada ainda para declaração
              </Badge>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Guided Editor Card (when creating or editing a DRAFT) */}
      {editor ? (
        <Card className="border-primary/30 shadow-md overflow-hidden">
          <CardHeader className="bg-accent/40 border-b border-border/70">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="sage">
                    {CFP_DOCUMENT_TYPE_META[editor.type].articleRef}
                  </Badge>
                  <Badge tone="warning">Rascunho editável</Badge>
                </div>
                <h3 className="mt-1.5 font-serif text-xl font-semibold text-foreground">
                  {editor.id ? "Editar rascunho — " : "Novo "}
                  {CFP_DOCUMENT_TYPE_META[editor.type].label}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {CFP_DOCUMENT_TYPE_META[editor.type].description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                aria-label="Fechar editor"
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </CardHeader>

          <CardBody className="pt-5">
            <form onSubmit={handleSaveDraft} className="space-y-5">
              {/* Item 1: Identificação (Common to Art. 10 & Art. 11) */}
              <div className="rounded-2xl border border-border bg-surface-muted/35 p-4 space-y-3.5">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">
                  1. Identificação (Obrigatório · Res. CFP nº 06/2019)
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div className="md:col-span-2">
                    <label
                      htmlFor="cfp-title"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Título do documento *
                    </label>
                    <Input
                      id="cfp-title"
                      value={editor.title}
                      onChange={(e) =>
                        setEditor({ ...editor, title: e.target.value })
                      }
                      required
                      maxLength={140}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfp-date"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Data de emissão *
                    </label>
                    <Input
                      id="cfp-date"
                      type="date"
                      value={editor.issueDate}
                      onChange={(e) =>
                        setEditor({ ...editor, issueDate: e.target.value })
                      }
                      required
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="cfp-requester"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Solicitante *
                    </label>
                    <Input
                      id="cfp-requester"
                      value={editor.requester}
                      onChange={(e) =>
                        setEditor({ ...editor, requester: e.target.value })
                      }
                      placeholder="Ex.: O próprio paciente / Instituição / Médico"
                      maxLength={180}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfp-purpose"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Finalidade *
                    </label>
                    <Input
                      id="cfp-purpose"
                      value={editor.purpose}
                      onChange={(e) =>
                        setEditor({ ...editor, purpose: e.target.value })
                      }
                      placeholder="Ex.: Afastamento laboral / Acompanhamento multidisciplinar"
                      maxLength={280}
                    />
                  </div>
                </div>
              </div>

              {editor.type === "PSYCHOLOGICAL_CERTIFICATE" ? (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="cfp-statement"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      2. Registro técnico do estado psicológico (Art. 10) *
                    </label>
                    <Textarea
                      id="cfp-statement"
                      rows={6}
                      value={editor.certificateStatement}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          certificateStatement: e.target.value,
                        })
                      }
                      placeholder="Atesto, para os devidos fins, que o(a) paciente encontra-se sob acompanhamento psicológico e, a partir de avaliação psicológica realizada, apresenta..."
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Restrinja-se às informações estritamente necessárias à
                      finalidade solicitada, preservando o sigilo profissional.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="cfp-leave"
                        className="block text-xs font-semibold text-foreground mb-1"
                      >
                        Dias de afastamento / repouso (opcional)
                      </label>
                      <Input
                        id="cfp-leave"
                        type="number"
                        min={1}
                        max={365}
                        value={editor.leaveDays}
                        onChange={(e) =>
                          setEditor({ ...editor, leaveDays: e.target.value })
                        }
                        placeholder="Ex.: 15"
                        className="font-mono"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cfp-cid"
                        className="block text-xs font-semibold text-foreground mb-1"
                      >
                        CID (opcional · exige autorização expressa)
                      </label>
                      <Input
                        id="cfp-cid"
                        value={editor.cidCode}
                        onChange={(e) =>
                          setEditor({ ...editor, cidCode: e.target.value })
                        }
                        placeholder="Ex.: F41.1 (deixe em branco se não autorizado)"
                        maxLength={40}
                        className="font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cfp-validity"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Validade / Observação ética (opcional)
                    </label>
                    <Input
                      id="cfp-validity"
                      value={editor.validityNote}
                      onChange={(e) =>
                        setEditor({ ...editor, validityNote: e.target.value })
                      }
                      maxLength={400}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="cfp-demand"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      {editor.type === "PSYCHOLOGICAL_OPINION"
                        ? "2. Descrição da Demanda / Questão Focal (Art. 14) *"
                        : `2. Descrição da Demanda (${editor.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT" ? "Art. 13" : "Art. 11"}) *`}
                    </label>
                    <Textarea
                      id="cfp-demand"
                      rows={4}
                      value={editor.reportDemandDescription}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          reportDemandDescription: e.target.value,
                        })
                      }
                      placeholder={
                        editor.type === "PSYCHOLOGICAL_OPINION"
                          ? "Apresente a questão focal ou o documento psicológico objeto do parecer e a justificativa da solicitação..."
                          : "Descreva as informações referentes à problemática apresentada, motivos, razões e expectativas que motivaram a solicitação do documento..."
                      }
                    />
                  </div>

                  {editor.type !== "PSYCHOLOGICAL_OPINION" ? (
                    <div>
                      <label
                        htmlFor="cfp-procedure"
                        className="block text-xs font-semibold text-foreground mb-1"
                      >
                        3. Procedimento (
                        {editor.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT"
                          ? "Art. 13 — instrumentos SATEPSI, entrevistas e sessões"
                          : "Art. 11"}
                        ) *
                      </label>
                      <Textarea
                        id="cfp-procedure"
                        rows={4}
                        value={editor.reportProcedure}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            reportProcedure: e.target.value,
                          })
                        }
                        placeholder="Informe os recursos e instrumentos técnicos utilizados, número de encontros, pessoas ouvidas e referencial teórico-metodológico..."
                      />
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="cfp-analysis"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      {editor.type === "PSYCHOLOGICAL_OPINION"
                        ? "3. Análise (Art. 14) *"
                        : `4. Análise (${editor.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT" ? "Art. 13" : "Art. 11"}) *`}
                    </label>
                    <Textarea
                      id="cfp-analysis"
                      rows={6}
                      value={editor.reportAnalysis}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          reportAnalysis: e.target.value,
                        })
                      }
                      placeholder="Exposição descritiva, metódica, objetiva e fiel aos dados colhidos, fundamentada teoricamente e respeitando os limites do sigilo..."
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfp-conclusion"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      {editor.type === "PSYCHOLOGICAL_OPINION"
                        ? "4. Conclusão (Art. 14) *"
                        : `5. Conclusão (${editor.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT" ? "Art. 13" : "Art. 11"}) *`}
                    </label>
                    <Textarea
                      id="cfp-conclusion"
                      rows={4}
                      value={editor.reportConclusion}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          reportConclusion: e.target.value,
                        })
                      }
                      placeholder="Indique o resultado frente à demanda, posicionamento técnico, encaminhamentos, indicações terapêuticas e encerramento..."
                    />
                  </div>

                  {editor.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT" ||
                  editor.type === "PSYCHOLOGICAL_OPINION" ? (
                    <div>
                      <label
                        htmlFor="cfp-references"
                        className="block text-xs font-semibold text-foreground mb-1"
                      >
                        {editor.type === "PSYCHOLOGICAL_OPINION"
                          ? "5. Referências (Art. 14 — Obrigatório) *"
                          : "6. Referências (Art. 13 — Obrigatório) *"}
                      </label>
                      <Textarea
                        id="cfp-references"
                        rows={4}
                        value={editor.reportReferences}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            reportReferences: e.target.value,
                          })
                        }
                        placeholder="Liste as referências bibliográficas, manuais técnicos e resoluções CFP que fundamentam a análise (normas ABNT ou APA)..."
                      />
                    </div>
                  ) : null}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                <p className="text-[11px] text-muted-foreground">
                  Salve quantas vezes precisar como rascunho. Ao{" "}
                  <strong>Finalizar e Travar</strong>, o texto fica imutável no
                  banco com selo SHA-256.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setEditor(null)}
                  >
                    Fechar
                  </Button>
                  <Button type="submit" variant="outline" disabled={saving}>
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    Salvar rascunho
                  </Button>
                  {editor.id ? (
                    <Button
                      type="button"
                      disabled={saving || finalizingId === editor.id}
                      onClick={() => setConfirmFinalizeId(editor.id)}
                    >
                      <Lock className="h-4 w-4" />
                      Finalizar e Travar (CFP)
                    </Button>
                  ) : null}
                </div>
              </div>

              {editor.id && confirmFinalizeId === editor.id ? (
                <div className="rounded-2xl border border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                    <strong>Confirmar finalização imutável?</strong> Após
                    travar, o documento recebe seu carimbo de CRP e hash SHA-256
                    e não poderá mais ser alterado ou excluído (guarda legal de
                    5 anos — Res. CFP nº 06/2019).
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmFinalizeId(null)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={finalizingId === editor.id}
                      onClick={() => void handleFinalize(editor.id!)}
                    >
                      {finalizingId === editor.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      Confirmar e Travar
                    </Button>
                  </div>
                </div>
              ) : null}
            </form>
          </CardBody>
        </Card>
      ) : null}

      {/* Document History List */}
      <Card>
        <CardBody className="pt-5">
          {documents.length === 0 ? (
            <div className="py-12 text-center space-y-2.5">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <FileBadge2 className="h-5 w-5" />
              </div>
              <p className="font-serif text-lg font-semibold text-foreground">
                Nenhum Atestado ou Relatório emitido para este paciente
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Use os botões acima para redigir um Atestado Psicológico (Art.
                10) ou um Relatório Psicológico (Art. 11) no padrão editorial M
                + Ψ.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/80">
              {documents.map((doc) => {
                const meta = CFP_DOCUMENT_TYPE_META[doc.type];
                const isFinalized = doc.status === "FINALIZED";
                const isExpanded = expandedId === doc.id;
                const integrityOk = integrityMap[doc.id];

                return (
                  <div key={doc.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {doc.documentCode}
                          </span>
                          <Badge tone="sage">{meta.shortLabel}</Badge>
                          {isFinalized ? (
                            <Badge tone="success">
                              <Lock className="h-3 w-3" />
                              Finalizado · Imutável
                            </Badge>
                          ) : (
                            <Badge tone="warning">Rascunho</Badge>
                          )}
                          {isFinalized && integrityOk === true ? (
                            <Badge tone="success">
                              <ShieldCheck className="h-3 w-3" />
                              SHA-256 Íntegro
                            </Badge>
                          ) : isFinalized && integrityOk === false ? (
                            <Badge tone="danger">
                              <ShieldAlert className="h-3 w-3" />
                              Divergência SHA-256
                            </Badge>
                          ) : null}
                        </div>

                        <h3 className="font-serif text-lg font-semibold text-foreground">
                          {doc.title}
                        </h3>

                        <p className="text-xs text-muted-foreground">
                          Emissão:{" "}
                          <span className="font-mono">
                            {formatDateKeyBr(doc.issueDate)}
                          </span>
                          {doc.requester ? ` · Solicitante: ${doc.requester}` : ""}
                          {doc.purpose ? ` · Finalidade: ${doc.purpose}` : ""}
                        </p>

                        {isFinalized && doc.contentSha256 ? (
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {doc.authorNameSnapshot} · CRP{" "}
                            {doc.authorCrpSnapshot} · SHA-256:{" "}
                            {doc.contentSha256.slice(0, 16)}…
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isFinalized ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditDraft(doc)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={finalizingId === doc.id}
                              onClick={() =>
                                setConfirmFinalizeId((curr) =>
                                  curr === doc.id ? null : doc.id,
                                )
                              }
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Finalizar
                            </Button>
                          </>
                        ) : null}

                        <Button
                          type="button"
                          variant={isFinalized ? "primary" : "ghost"}
                          size="sm"
                          onClick={() => void handlePrintDocument(doc)}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          {isFinalized ? "Imprimir / PDF" : "Prévia PDF"}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setExpandedId((curr) =>
                              curr === doc.id ? null : doc.id,
                            )
                          }
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              Ocultar
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              Visualizar
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Inline Finalize Confirmation from List */}
                    {!isFinalized && confirmFinalizeId === doc.id && editor?.id !== doc.id ? (
                      <div className="rounded-2xl border border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <span className="text-xs text-amber-950 dark:text-amber-200">
                          <strong>Travar documento permanentemente?</strong> Após
                          finalizado, receberá selo SHA-256 e não poderá ser
                          editado nem excluído.
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmFinalizeId(null)}
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={finalizingId === doc.id}
                            onClick={() => void handleFinalize(doc.id)}
                          >
                            {finalizingId === doc.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            Confirmar e Travar
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {/* Expanded Read-Only Content Preview */}
                    {isExpanded ? (
                      <div className="rounded-2xl border border-border bg-surface-muted/40 p-4 space-y-3 text-xs leading-relaxed text-foreground">
                        {doc.type === "PSYCHOLOGICAL_CERTIFICATE" ? (
                          <>
                            <div>
                              <p className="font-semibold text-primary mb-1 inline-flex items-center gap-1.5">
                                <FileText className="h-3.5 w-3.5" />
                                Registro Técnico (Art. 10)
                              </p>
                              <p className="whitespace-pre-wrap">
                                {doc.certificateStatement || "—"}
                              </p>
                            </div>
                            {doc.leaveDays ? (
                              <p>
                                <strong>Afastamento recomendado:</strong>{" "}
                                <span className="font-mono">
                                  {doc.leaveDays}
                                </span>{" "}
                                {doc.leaveDays === 1 ? "dia" : "dias"}
                              </p>
                            ) : null}
                            {doc.cidCode ? (
                              <p>
                                <strong>CID autorizado:</strong>{" "}
                                <span className="font-mono">{doc.cidCode}</span>
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <div>
                              <p className="font-semibold text-primary mb-0.5">
                                {doc.type === "PSYCHOLOGICAL_OPINION"
                                  ? "2. Descrição da Demanda / Questão Focal"
                                  : "2. Descrição da Demanda"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                {doc.reportDemandDescription || "—"}
                              </p>
                            </div>
                            {doc.type !== "PSYCHOLOGICAL_OPINION" ? (
                              <div>
                                <p className="font-semibold text-primary mb-0.5">
                                  3. Procedimento
                                </p>
                                <p className="whitespace-pre-wrap">
                                  {doc.reportProcedure || "—"}
                                </p>
                              </div>
                            ) : null}
                            <div>
                              <p className="font-semibold text-primary mb-0.5">
                                {doc.type === "PSYCHOLOGICAL_OPINION"
                                  ? "3. Análise"
                                  : "4. Análise"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                {doc.reportAnalysis || "—"}
                              </p>
                            </div>
                            <div>
                              <p className="font-semibold text-primary mb-0.5">
                                {doc.type === "PSYCHOLOGICAL_OPINION"
                                  ? "4. Conclusão"
                                  : "5. Conclusão"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                {doc.reportConclusion || "—"}
                              </p>
                            </div>
                            {doc.reportReferences ? (
                              <div>
                                <p className="font-semibold text-primary mb-0.5">
                                  {doc.type === "PSYCHOLOGICAL_OPINION"
                                    ? "5. Referências"
                                    : "6. Referências"}
                                </p>
                                <p className="whitespace-pre-wrap">
                                  {doc.reportReferences}
                                </p>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
