"use client";

import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import {
  ClinicalFormattingToolbar,
  ClinicalRichText,
} from "@/components/clinical/clinical-text";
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
import type {
  ClinicalRecordType,
  EvolutionApproach,
  EvolutionTemplateDoc,
} from "@/lib/firebase/types";
import {
  CLINICAL_RECORD_TYPE_META,
  CLINICAL_RECORD_TYPES,
} from "@/modules/clinical/validators";
import { EVOLUTION_APPROACH_META } from "@/modules/templates/presets";
import {
  resetEvolutionTemplatesToDefaults,
  saveEvolutionTemplates,
} from "@/modules/templates/service";
import {
  EVOLUTION_APPROACHES,
  saveEvolutionTemplatesSchema,
  slugifyTemplateId,
} from "@/modules/templates/validators";

export function EvolutionTemplatesEditor({
  userId,
  organizationId,
  initialTemplates,
  onSaved,
}: {
  userId: string;
  organizationId: string;
  initialTemplates: EvolutionTemplateDoc[];
  onSaved: () => Promise<void>;
}) {
  const [templates, setTemplates] =
    useState<EvolutionTemplateDoc[]>(initialTemplates);
  const [approachFilter, setApproachFilter] = useState<
    "ALL" | "FAVORITES" | EvolutionApproach
  >("ALL");
  const [selectedId, setSelectedId] = useState<string>(
    initialTemplates[0]?.id ?? "",
  );
  const [previewMode, setPreviewMode] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const filteredTemplates = useMemo(() => {
    return templates
      .filter((t) => {
        if (approachFilter === "ALL") return true;
        if (approachFilter === "FAVORITES") return Boolean(t.isFavorite);
        return t.approach === approachFilter;
      })
      .sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)));
  }, [templates, approachFilter]);

  const selected =
    templates.find((t) => t.id === selectedId) ??
    filteredTemplates[0] ??
    templates[0] ??
    null;

  function mutateSelected(
    updater: (current: EvolutionTemplateDoc) => EvolutionTemplateDoc,
  ) {
    if (!selected) return;
    setTemplates((prev) =>
      prev.map((t) => (t.id === selected.id ? updater(t) : t)),
    );
    setDirty(true);
    setNotice(null);
    setError(null);
  }

  function handleToggleFavorite(id: string) {
    setTemplates((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, isFavorite: !t.isFavorite } : t,
      ),
    );
    setDirty(true);
    setNotice(null);
  }

  function handleAddTemplate() {
    const newId = slugifyTemplateId("evo", "modelo");
    const created: EvolutionTemplateDoc = {
      id: newId,
      name: "Novo Modelo de Evolução",
      approach: "CUSTOM",
      description: "",
      defaultRecordType: "SESSION_EVOLUTION",
      defaultProcedures: "Escuta clínica qualificada",
      contentTemplate: `## Demanda e temas abordados
- 

## Intervenções realizadas
- 

## Encaminhamentos
- `,
      isFavorite: false,
      updatedAt: new Date().toISOString(),
    };
    setTemplates((prev) => [...prev, created]);
    setApproachFilter("ALL");
    setSelectedId(newId);
    setPreviewMode(false);
    setDirty(true);
    setNotice(null);
  }

  function handleDuplicateSelected() {
    if (!selected) return;
    const copyId = slugifyTemplateId("evo", selected.name);
    const copy: EvolutionTemplateDoc = {
      ...selected,
      id: copyId,
      name: `${selected.name} (Cópia)`,
      isFavorite: false,
      updatedAt: new Date().toISOString(),
    };
    setTemplates((prev) => [...prev, copy]);
    setSelectedId(copyId);
    setPreviewMode(false);
    setDirty(true);
    setNotice(null);
  }

  function handleDeleteSelected() {
    if (!selected || templates.length <= 1) return;
    const remaining = templates.filter((t) => t.id !== selected.id);
    setTemplates(remaining);
    setSelectedId(remaining[0]?.id ?? "");
    setDirty(true);
    setNotice(null);
  }

  async function handleSaveAll() {
    setError(null);
    setNotice(null);

    const payload = templates.map((t) => ({
      id: t.id,
      name: t.name,
      approach: t.approach,
      description: t.description ?? null,
      defaultRecordType: t.defaultRecordType,
      defaultProcedures: t.defaultProcedures ?? null,
      contentTemplate: t.contentTemplate,
      isFavorite: Boolean(t.isFavorite),
    }));

    const parsed = saveEvolutionTemplatesSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setError(
        firstIssue?.message ??
          "Revise os modelos de evolução antes de salvar.",
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await saveEvolutionTemplates(
        { userId, organizationId },
        parsed.data,
      );
      setTemplates(saved);
      setDirty(false);
      setNotice(
        "Modelos de Evolução salvos! Já disponíveis para uso rápido no Prontuário Psicológico.",
      );
      await onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar os modelos de evolução.",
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
      const restored = await resetEvolutionTemplatesToDefaults({
        userId,
        organizationId,
      });
      setTemplates(restored);
      setApproachFilter("ALL");
      setSelectedId(restored[0]?.id ?? "");
      setDirty(false);
      setConfirmReset(false);
      setNotice(
        "Biblioteca padrão (SOAP, TCC, Psicanálise, Humanista, Triagem e Encerramento) restaurada.",
      );
      await onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível restaurar a biblioteca padrão.",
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

      {/* Approach Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setApproachFilter("ALL")}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            approachFilter === "ALL"
              ? "bg-primary text-primary-foreground"
              : "bg-surface-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          Todas ({templates.length})
        </button>
        <button
          type="button"
          onClick={() => setApproachFilter("FAVORITES")}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            approachFilter === "FAVORITES"
              ? "bg-terracotta text-white"
              : "bg-surface-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <Star className="h-3 w-3" />
          Favoritos ({templates.filter((t) => t.isFavorite).length})
        </button>
        {EVOLUTION_APPROACHES.map((ap) => {
          const count = templates.filter((t) => t.approach === ap).length;
          if (count === 0) return null;
          return (
            <button
              key={ap}
              type="button"
              onClick={() => setApproachFilter(ap)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                approachFilter === ap
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {EVOLUTION_APPROACH_META[ap].shortLabel} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[290px_1fr] items-start">
        {/* Left Sidebar — Evolution Templates Library */}
        <Card className="overflow-hidden">
          <div className="bg-editorial-atmosphere border-b border-border/70 px-4 py-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                Prontuário CFP
              </p>
              <h3 className="font-serif text-base font-semibold text-foreground">
                Biblioteca ({filteredTemplates.length})
              </h3>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddTemplate}
              disabled={templates.length >= 20}
            >
              <Plus className="h-3.5 w-3.5" />
              Novo
            </Button>
          </div>

          <CardBody className="p-2.5 space-y-1.5">
            {filteredTemplates.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Nenhum modelo neste filtro.
              </p>
            ) : (
              filteredTemplates.map((tpl) => {
                const active = selected?.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-3 transition-all ${
                      active
                        ? "border-primary/40 bg-accent/80 text-accent-foreground shadow-2xs"
                        : "border-transparent hover:bg-surface-muted/70 text-foreground"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(tpl.id);
                          setPreviewMode(false);
                        }}
                        className="flex-1 text-left cursor-pointer"
                      >
                        <p className="text-sm font-semibold leading-snug line-clamp-2">
                          {tpl.name || "Sem título"}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone="sage" className="text-[10px] px-1.5 py-0">
                            {EVOLUTION_APPROACH_META[tpl.approach].shortLabel}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">
                            {
                              CLINICAL_RECORD_TYPE_META[tpl.defaultRecordType]
                                .shortLabel
                            }
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(tpl.id)}
                        title={
                          tpl.isFavorite
                            ? "Remover dos favoritos"
                            : "Destacar nos favoritos do Prontuário"
                        }
                        className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                          tpl.isFavorite
                            ? "text-terracotta"
                            : "text-muted-foreground/50 hover:text-terracotta"
                        }`}
                      >
                        <Star
                          className="h-4 w-4"
                          fill={tpl.isFavorite ? "currentColor" : "none"}
                        />
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            <div className="pt-2 border-t border-border/70">
              {confirmReset ? (
                <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:border-amber-800/60 dark:bg-amber-950/35 p-3 space-y-2 text-xs">
                  <p className="font-medium text-amber-950 dark:text-amber-200">
                    Restaurar os 6 modelos originais (SOAP, TCC, Psicanálise,
                    Humanista, Triagem e Encerramento)?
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
                  Restaurar biblioteca padrão
                </button>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Right Detail — Selected Evolution Template Editor */}
        {selected ? (
          <Card className="overflow-hidden">
            <div className="bg-editorial-atmosphere border-b border-border/70 px-5 py-4 sm:px-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-5 w-5 text-primary shrink-0" />
                  <h3 className="font-serif text-xl font-semibold text-foreground truncate">
                    {selected.name || "Modelo sem nome"}
                  </h3>
                  {selected.isFavorite ? (
                    <Badge tone="warning">
                      <Star className="h-3 w-3" fill="currentColor" />
                      Favorito
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleToggleFavorite(selected.id)}
                  >
                    <Star
                      className="h-3.5 w-3.5"
                      fill={selected.isFavorite ? "currentColor" : "none"}
                    />
                    {selected.isFavorite ? "Favoritado" : "Favoritar"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDuplicateSelected}
                    disabled={templates.length >= 20}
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
                      Excluir
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <CardBody className="pt-5 space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="evo_tpl_name">
                    Nome do modelo *
                  </FieldLabel>
                  <Input
                    id="evo_tpl_name"
                    value={selected.name}
                    onChange={(e) =>
                      mutateSelected((t) => ({ ...t, name: e.target.value }))
                    }
                    placeholder="Ex.: SOAP (Objetivo CFP)"
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="evo_tpl_approach">Abordagem</FieldLabel>
                  <select
                    id="evo_tpl_approach"
                    value={selected.approach}
                    onChange={(e) =>
                      mutateSelected((t) => ({
                        ...t,
                        approach: e.target.value as EvolutionApproach,
                      }))
                    }
                    className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                  >
                    {EVOLUTION_APPROACHES.map((ap) => (
                      <option key={ap} value={ap}>
                        {EVOLUTION_APPROACH_META[ap].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel htmlFor="evo_tpl_record_type">
                    Tipo de registro sugerido
                  </FieldLabel>
                  <select
                    id="evo_tpl_record_type"
                    value={selected.defaultRecordType}
                    onChange={(e) =>
                      mutateSelected((t) => ({
                        ...t,
                        defaultRecordType: e.target.value as ClinicalRecordType,
                      }))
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

                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="evo_tpl_procedures">
                    Procedimentos técnicos sugeridos (CFP — opcional)
                  </FieldLabel>
                  <Input
                    id="evo_tpl_procedures"
                    value={selected.defaultProcedures ?? ""}
                    onChange={(e) =>
                      mutateSelected((t) => ({
                        ...t,
                        defaultProcedures: e.target.value,
                      }))
                    }
                    placeholder="Ex.: Escuta clínica qualificada, psicoeducação, reestruturação cognitiva"
                  />
                </div>

                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="evo_tpl_desc">
                    Descrição breve (opcional)
                  </FieldLabel>
                  <Input
                    id="evo_tpl_desc"
                    value={selected.description ?? ""}
                    onChange={(e) =>
                      mutateSelected((t) => ({
                        ...t,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Quando utilizar este modelo..."
                  />
                </div>
              </div>

              {/* Markdown Template Content + Live Rich Preview */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <FieldLabel htmlFor="evo_tpl_content" className="mb-0">
                    Estrutura do registro (suporta ## Subtítulos, **negrito** e
                    listas) *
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
                  <div className="min-h-[220px] rounded-2xl border border-border bg-surface-muted/25 p-5">
                    <ClinicalRichText text={selected.contentTemplate} />
                  </div>
                ) : (
                  <div>
                    <ClinicalFormattingToolbar
                      textareaRef={textareaRef}
                      value={selected.contentTemplate}
                      onChange={(next) =>
                        mutateSelected((t) => ({ ...t, contentTemplate: next }))
                      }
                      tone="official"
                    />
                    <Textarea
                      ref={textareaRef}
                      id="evo_tpl_content"
                      rows={10}
                      value={selected.contentTemplate}
                      onChange={(e) =>
                        mutateSelected((t) => ({
                          ...t,
                          contentTemplate: e.target.value,
                        }))
                      }
                      className="rounded-t-none rounded-b-2xl font-sans text-[14.5px] leading-[1.7] px-4 py-3.5"
                    />
                  </div>
                )}
              </div>
            </CardBody>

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
                {saving ? "Salvando..." : "Salvar modelos de evolução"}
              </Button>
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
