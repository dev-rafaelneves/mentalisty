"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Star,
  Trash2,
} from "lucide-react";
import { AnamnesisQuestionField } from "@/components/templates/anamnesis-question-field";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import type {
  AnamnesisAudience,
  AnamnesisQuestionItem,
  AnamnesisQuestionType,
  AnamnesisTemplateDoc,
} from "@/lib/firebase/types";
import {
  ANAMNESIS_AUDIENCE_META,
  ANAMNESIS_QUESTION_TYPE_META,
} from "@/modules/templates/presets";
import {
  resetAnamnesisTemplatesToDefaults,
  saveAnamnesisTemplates,
} from "@/modules/templates/service";
import {
  ANAMNESIS_AUDIENCES,
  ANAMNESIS_QUESTION_TYPES,
  saveAnamnesisTemplatesSchema,
  slugifyTemplateId,
} from "@/modules/templates/validators";

export function AnamnesisTemplatesEditor({
  userId,
  organizationId,
  initialTemplates,
  onSaved,
}: {
  userId: string;
  organizationId: string;
  initialTemplates: AnamnesisTemplateDoc[];
  onSaved: () => Promise<void>;
}) {
  const [templates, setTemplates] =
    useState<AnamnesisTemplateDoc[]>(initialTemplates);
  const [selectedId, setSelectedId] = useState<string>(
    initialTemplates.find((t) => t.isDefault)?.id ??
      initialTemplates[0]?.id ??
      "",
  );
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, string>>(
    {},
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selected =
    templates.find((t) => t.id === selectedId) ?? templates[0] ?? null;

  function mutateSelected(
    updater: (current: AnamnesisTemplateDoc) => AnamnesisTemplateDoc,
  ) {
    if (!selected) return;
    setTemplates((prev) =>
      prev.map((t) => (t.id === selected.id ? updater(t) : t)),
    );
    setDirty(true);
    setNotice(null);
    setError(null);
  }

  function handleAddTemplate() {
    const newId = slugifyTemplateId("tpl", "modelo");
    const created: AnamnesisTemplateDoc = {
      id: newId,
      name: "Novo Modelo de Anamnese",
      audience: "CUSTOM",
      description: "",
      isDefault: templates.length === 0,
      updatedAt: new Date().toISOString(),
      questions: [
        {
          id: slugifyTemplateId("q", "motivo"),
          label: "O que motivou a busca pelo atendimento neste momento?",
          type: "long_text",
          placeholder: "Conte com suas palavras...",
          required: true,
        },
      ],
    };
    setTemplates((prev) => [...prev, created]);
    setSelectedId(newId);
    setViewMode("edit");
    setDirty(true);
    setNotice(null);
  }

  function handleDuplicateSelected() {
    if (!selected) return;
    const copyId = slugifyTemplateId("tpl", selected.name);
    const copy: AnamnesisTemplateDoc = {
      ...selected,
      id: copyId,
      name: `${selected.name} (Cópia)`,
      isDefault: false,
      questions: selected.questions.map((q) => ({
        ...q,
        options: q.options ? [...q.options] : undefined,
      })),
      updatedAt: new Date().toISOString(),
    };
    setTemplates((prev) => [...prev, copy]);
    setSelectedId(copyId);
    setViewMode("edit");
    setDirty(true);
    setNotice(null);
  }

  function handleDeleteSelected() {
    if (!selected || templates.length <= 1) return;
    const remaining = templates.filter((t) => t.id !== selected.id);
    if (!remaining.some((t) => t.isDefault) && remaining[0]) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    setTemplates(remaining);
    setSelectedId(remaining[0]?.id ?? "");
    setDirty(true);
    setNotice(null);
  }

  function handleSetDefault(id: string) {
    setTemplates((prev) => prev.map((t) => ({ ...t, isDefault: t.id === id })));
    setDirty(true);
    setNotice(null);
  }

  function handleAddQuestion() {
    mutateSelected((tpl) => ({
      ...tpl,
      questions: [
        ...tpl.questions,
        {
          id: slugifyTemplateId("q", "pergunta"),
          label: "",
          type: "long_text",
          placeholder: "",
          required: false,
        },
      ],
    }));
  }

  function handleUpdateQuestion(
    index: number,
    patch: Partial<AnamnesisQuestionItem>,
  ) {
    mutateSelected((tpl) => ({
      ...tpl,
      questions: tpl.questions.map((q, idx) => {
        if (idx !== index) return q;
        const next: AnamnesisQuestionItem = { ...q, ...patch };
        if (
          patch.type === "single_choice" &&
          (!next.options || next.options.length < 2)
        ) {
          next.options = ["Opção 1", "Opção 2"];
        }
        return next;
      }),
    }));
  }

  function handleMoveQuestion(index: number, direction: -1 | 1) {
    mutateSelected((tpl) => {
      const target = index + direction;
      if (target < 0 || target >= tpl.questions.length) return tpl;
      const copy = [...tpl.questions];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return { ...tpl, questions: copy };
    });
  }

  function handleRemoveQuestion(index: number) {
    mutateSelected((tpl) => {
      if (tpl.questions.length <= 1) return tpl;
      return {
        ...tpl,
        questions: tpl.questions.filter((_, idx) => idx !== index),
      };
    });
  }

  function handleUpdateOption(qIndex: number, optIndex: number, val: string) {
    mutateSelected((tpl) => ({
      ...tpl,
      questions: tpl.questions.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOpts = [...(q.options ?? [])];
        nextOpts[optIndex] = val;
        return { ...q, options: nextOpts };
      }),
    }));
  }

  function handleAddOption(qIndex: number) {
    mutateSelected((tpl) => ({
      ...tpl,
      questions: tpl.questions.map((q, idx) => {
        if (idx !== qIndex) return q;
        const current = q.options ?? [];
        if (current.length >= 12) return q;
        return { ...q, options: [...current, `Opção ${current.length + 1}`] };
      }),
    }));
  }

  function handleRemoveOption(qIndex: number, optIndex: number) {
    mutateSelected((tpl) => ({
      ...tpl,
      questions: tpl.questions.map((q, idx) => {
        if (idx !== qIndex) return q;
        const current = q.options ?? [];
        if (current.length <= 2) return q;
        return {
          ...q,
          options: current.filter((_, oi) => oi !== optIndex),
        };
      }),
    }));
  }

  async function handleSaveAll() {
    setError(null);
    setNotice(null);

    const payload = templates.map((t) => ({
      id: t.id,
      name: t.name,
      audience: t.audience,
      description: t.description ?? null,
      isDefault: Boolean(t.isDefault),
      questions: t.questions.map((q) => ({
        id: q.id,
        label: q.label,
        type: q.type ?? "long_text",
        placeholder: q.placeholder ?? "",
        required: Boolean(q.required),
        options:
          q.type === "single_choice"
            ? (q.options ?? []).map((o) => o.trim()).filter(Boolean)
            : undefined,
      })),
    }));

    const parsed = saveAnamnesisTemplatesSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setError(
        firstIssue?.message ??
          "Revise os campos dos modelos antes de salvar (todas as perguntas precisam de texto).",
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await saveAnamnesisTemplates(
        { userId, organizationId },
        parsed.data,
      );
      setTemplates(saved);
      setDirty(false);
      setNotice(
        "Modelos de Anamnese salvos! Novos links públicos já usarão esta configuração.",
      );
      await onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar os modelos de anamnese.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRestoreDefaults() {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const restored = await resetAnamnesisTemplatesToDefaults({
        userId,
        organizationId,
      });
      setTemplates(restored);
      setSelectedId(restored[0]?.id ?? "");
      setDirty(false);
      setConfirmReset(false);
      setNotice(
        "Modelos padrão (Adulto, Infantil/Adolescente e Casal) restaurados com sucesso.",
      );
      await onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível restaurar os modelos padrão.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {notice ? (
        <AlertBanner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {notice}
          </span>
        </AlertBanner>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[280px_1fr] items-start">
        {/* Left Sidebar — Templates List */}
        <Card className="overflow-hidden">
          <div className="bg-editorial-atmosphere border-b border-border/70 px-4 py-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                Por Público
              </p>
              <h3 className="font-serif text-base font-semibold text-foreground">
                Modelos ({templates.length})
              </h3>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddTemplate}
              disabled={templates.length >= 15}
            >
              <Plus className="h-3.5 w-3.5" />
              Novo
            </Button>
          </div>

          <CardBody className="p-2.5 space-y-1.5">
            {templates.map((tpl) => {
              const active = selected?.id === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(tpl.id);
                    setPreviewAnswers({});
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? "border-primary/40 bg-accent/80 text-accent-foreground shadow-2xs"
                      : "border-transparent hover:bg-surface-muted/70 text-foreground"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold leading-snug line-clamp-2">
                      {tpl.name || "Sem título"}
                    </p>
                    {tpl.isDefault ? (
                      <Badge tone="success" className="text-[10px] px-1.5 py-0">
                        Padrão
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{ANAMNESIS_AUDIENCE_META[tpl.audience].shortLabel}</span>
                    <span className="font-mono tabular-nums">
                      {tpl.questions.length}{" "}
                      {tpl.questions.length === 1 ? "pergunta" : "perguntas"}
                    </span>
                  </div>
                </button>
              );
            })}

            <div className="pt-2 border-t border-border/70">
              {confirmReset ? (
                <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:border-amber-800/60 dark:bg-amber-950/35 p-3 space-y-2 text-xs">
                  <p className="font-medium text-amber-950 dark:text-amber-200">
                    Restaurar os 3 modelos originais? Isso substituirá seus
                    modelos atuais (respostas antigas de pacientes continuam
                    intactas).
                  </p>
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleRestoreDefaults()}
                    >
                      Confirmar
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar presets padrão
                </button>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Right Detail — Selected Template Editor or Mobile Preview */}
        {selected ? (
          <Card className="overflow-hidden">
            <div className="bg-editorial-atmosphere border-b border-border/70 px-5 py-4 sm:px-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <ClipboardList className="h-5 w-5 text-primary shrink-0" />
                  <h3 className="font-serif text-xl font-semibold text-foreground truncate">
                    {selected.name || "Modelo sem nome"}
                  </h3>
                  {selected.isDefault ? (
                    <Badge tone="success">Padrão do consultório</Badge>
                  ) : null}
                </div>

                <div className="inline-flex rounded-xl border border-border bg-surface p-0.5 text-xs shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setViewMode("edit")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                      viewMode === "edit"
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("preview")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                      viewMode === "preview"
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Pré-visualizar
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!selected.isDefault ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleSetDefault(selected.id)}
                  >
                    <Star className="h-3.5 w-3.5" />
                    Definir como padrão
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDuplicateSelected}
                  disabled={templates.length >= 15}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicar
                </Button>
                {templates.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleDeleteSelected}
                    className="text-danger hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir modelo
                  </Button>
                ) : null}
              </div>
            </div>

            {viewMode === "preview" ? (
              <CardBody className="pt-5 space-y-5">
                <div className="mx-auto max-w-md rounded-3xl border border-border bg-background p-5 shadow-[var(--shadow-card)] space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Smartphone className="h-3.5 w-3.5" />
                      Visão do paciente no celular
                    </span>
                    <Badge tone="sage">
                      {ANAMNESIS_AUDIENCE_META[selected.audience].shortLabel}
                    </Badge>
                  </div>

                  <div>
                    <h4 className="font-serif text-xl font-semibold text-foreground">
                      {selected.name}
                    </h4>
                    {selected.description ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {selected.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-4">
                    {selected.questions.map((q) => (
                      <AnamnesisQuestionField
                        key={q.id}
                        question={q}
                        idPrefix="preview"
                        value={previewAnswers[q.id] ?? ""}
                        onChange={(val) =>
                          setPreviewAnswers((prev) => ({
                            ...prev,
                            [q.id]: val,
                          }))
                        }
                      />
                    ))}
                  </div>
                </div>
              </CardBody>
            ) : (
              <CardBody className="pt-5 space-y-6">
                {/* Template metadata */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="tpl_name">Nome do modelo *</FieldLabel>
                    <Input
                      id="tpl_name"
                      value={selected.name}
                      onChange={(e) =>
                        mutateSelected((t) => ({ ...t, name: e.target.value }))
                      }
                      placeholder="Ex.: Anamnese Adulto (Padrão)"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="tpl_audience">Público-alvo</FieldLabel>
                    <select
                      id="tpl_audience"
                      value={selected.audience}
                      onChange={(e) =>
                        mutateSelected((t) => ({
                          ...t,
                          audience: e.target.value as AnamnesisAudience,
                        }))
                      }
                      className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                    >
                      {ANAMNESIS_AUDIENCES.map((aud) => (
                        <option key={aud} value={aud}>
                          {ANAMNESIS_AUDIENCE_META[aud].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="tpl_desc">
                      Descrição interna (opcional)
                    </FieldLabel>
                    <Input
                      id="tpl_desc"
                      value={selected.description ?? ""}
                      onChange={(e) =>
                        mutateSelected((t) => ({
                          ...t,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Ex.: Roteiro de acolhimento inicial para adultos"
                    />
                  </div>
                </div>

                {/* Questions Visual List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Perguntas do questionário ({selected.questions.length})
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddQuestion}
                      disabled={selected.questions.length >= 30}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar pergunta
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {selected.questions.map((q, index) => {
                      const qType = q.type ?? "long_text";
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-border bg-surface-muted/30 p-4 space-y-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent text-accent-foreground font-mono text-[11px] font-semibold">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                              <span className="text-xs font-medium text-muted-foreground">
                                {ANAMNESIS_QUESTION_TYPE_META[qType].label}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => handleMoveQuestion(index, -1)}
                                aria-label="Mover pergunta para cima"
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === selected.questions.length - 1}
                                onClick={() => handleMoveQuestion(index, 1)}
                                aria-label="Mover pergunta para baixo"
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={selected.questions.length <= 1}
                                onClick={() => handleRemoveQuestion(index)}
                                aria-label="Remover pergunta"
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-red-50 hover:text-danger dark:hover:bg-red-950/40 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
                            <div>
                              <FieldLabel htmlFor={`ql_${q.id}`}>
                                Texto da pergunta *
                              </FieldLabel>
                              <Input
                                id={`ql_${q.id}`}
                                value={q.label}
                                onChange={(e) =>
                                  handleUpdateQuestion(index, {
                                    label: e.target.value,
                                  })
                                }
                                placeholder="Ex.: O que motivou a busca pela psicoterapia?"
                              />
                            </div>

                            <div>
                              <FieldLabel htmlFor={`qt_${q.id}`}>
                                Tipo de campo
                              </FieldLabel>
                              <select
                                id={`qt_${q.id}`}
                                value={qType}
                                onChange={(e) =>
                                  handleUpdateQuestion(index, {
                                    type: e.target.value as AnamnesisQuestionType,
                                  })
                                }
                                className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                              >
                                {ANAMNESIS_QUESTION_TYPES.map((t) => (
                                  <option key={t} value={t}>
                                    {ANAMNESIS_QUESTION_TYPE_META[t].label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {qType !== "single_choice" ? (
                            <div>
                              <FieldLabel htmlFor={`qp_${q.id}`}>
                                {qType === "yes_no"
                                  ? "Texto de ajuda para detalhes (quando responder Sim)"
                                  : "Texto de exemplo / placeholder (opcional)"}
                              </FieldLabel>
                              <Input
                                id={`qp_${q.id}`}
                                value={q.placeholder ?? ""}
                                onChange={(e) =>
                                  handleUpdateQuestion(index, {
                                    placeholder: e.target.value,
                                  })
                                }
                                placeholder="Dica sutil exibida dentro do campo..."
                              />
                            </div>
                          ) : (
                            <div className="space-y-2 rounded-xl border border-border/80 bg-surface p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-foreground">
                                  Opções de escolha única (mín. 2)
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleAddOption(index)}
                                  disabled={(q.options?.length ?? 0) >= 12}
                                >
                                  <Plus className="h-3 w-3" />
                                  Opção
                                </Button>
                              </div>
                              <div className="space-y-1.5">
                                {(q.options ?? []).map((opt, optIdx) => (
                                  <div
                                    key={optIdx}
                                    className="flex items-center gap-2"
                                  >
                                    <Input
                                      value={opt}
                                      onChange={(e) =>
                                        handleUpdateOption(
                                          index,
                                          optIdx,
                                          e.target.value,
                                        )
                                      }
                                      placeholder={`Opção ${optIdx + 1}`}
                                      className="h-8 text-xs"
                                    />
                                    <button
                                      type="button"
                                      disabled={(q.options?.length ?? 0) <= 2}
                                      onClick={() =>
                                        handleRemoveOption(index, optIdx)
                                      }
                                      aria-label="Remover opção"
                                      className="rounded-lg p-1.5 text-muted-foreground hover:text-danger disabled:opacity-30 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(q.required)}
                              onChange={(e) =>
                                handleUpdateQuestion(index, {
                                  required: e.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-border accent-primary"
                            />
                            Pergunta obrigatória no link público
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardBody>
            )}

            {/* Save Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/80 bg-surface-muted/30 px-5 py-3.5 sm:px-6">
              <div className="text-xs text-muted-foreground">
                {dirty ? (
                  <Badge tone="warning">Alterações não salvas</Badge>
                ) : (
                  <span>Todas as alterações salvas no consultório.</span>
                )}
              </div>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAll()}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "Salvando..." : "Salvar modelos de anamnese"}
              </Button>
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
