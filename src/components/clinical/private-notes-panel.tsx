"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Eye,
  FileLock2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Tag,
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
import {
  archivePrivateNote,
  createPrivateNote,
  updatePrivateNote,
  type ClinicalSessionOption,
  type PrivateNoteItem,
} from "@/modules/clinical/service";
import {
  formatEvolutionDateBr,
  PRIVATE_NOTE_SUGGESTED_TAGS,
} from "@/modules/clinical/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";

interface NoteEditorState {
  noteId: string | null;
  noteDate: string;
  sessionId: string;
  title: string;
  content: string;
  tags: string[];
}

export function PrivateNotesPanel({
  userId,
  organizationId,
  patientId,
  notes,
  sessions,
  showArchived,
  onToggleShowArchived,
  onReload,
}: {
  userId: string;
  organizationId: string;
  patientId: string;
  notes: PrivateNoteItem[];
  sessions: ClinicalSessionOption[];
  showArchived: boolean;
  onToggleShowArchived: (next: boolean) => void;
  onReload: () => Promise<void>;
}) {
  const todayKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [customTagInput, setCustomTagInput] = useState("");

  const [draft, setDraft] = useState<NoteEditorState>({
    noteId: null,
    noteDate: todayKey,
    sessionId: "",
    title: "",
    content: "",
    tags: [],
  });

  const [autosaveStatus, setAutosaveStatus] = useState<
    "idle" | "dirty" | "saving" | "saved" | "error"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const savingLockRef = useRef(false);

  const sessionMap = useMemo(
    () => new Map(sessions.map((s) => [s.id, s])),
    [sessions],
  );

  const persistNote = useCallback(
    async (
      current: NoteEditorState,
      options?: { isManual?: boolean },
    ): Promise<string | null> => {
      if (savingLockRef.current) return current.noteId;
      if (
        !current.noteId &&
        !current.content.trim() &&
        !current.title.trim() &&
        current.tags.length === 0
      ) {
        if (!options?.isManual) return null;
      }

      savingLockRef.current = true;
      setAutosaveStatus("saving");
      setEditorError(null);

      try {
        const ctx = { userId, organizationId };
        if (!current.noteId) {
          const created = await createPrivateNote(ctx, {
            patientId,
            sessionId: current.sessionId || null,
            noteDate: current.noteDate,
            title: current.title,
            content: current.content,
            tags: current.tags,
          });
          setDraft((prev) => ({ ...prev, noteId: created.id }));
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

        await updatePrivateNote(
          ctx,
          current.noteId,
          {
            sessionId: current.sessionId || null,
            noteDate: current.noteDate,
            title: current.title,
            content: current.content,
            tags: current.tags,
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
        return current.noteId;
      } catch (err) {
        setAutosaveStatus("error");
        setEditorError(
          err instanceof Error
            ? err.message
            : "Não foi possível salvar a anotação privada.",
        );
        return null;
      } finally {
        savingLockRef.current = false;
      }
    },
    [userId, organizationId, patientId, onReload],
  );

  useEffect(() => {
    if (!editorOpen || autosaveStatus !== "dirty") return;
    const timer = setTimeout(() => {
      void persistNote(draft, { isManual: false });
    }, 1200);
    return () => clearTimeout(timer);
  }, [editorOpen, autosaveStatus, draft, persistNote]);

  function openNewNote() {
    setNotice(null);
    setEditorError(null);
    setPreviewMode(false);
    setDraft({
      noteId: null,
      noteDate: todayKey,
      sessionId: "",
      title: "",
      content: "",
      tags: [],
    });
    setAutosaveStatus("idle");
    setLastSavedAt(null);
    setEditorOpen(true);
  }

  function openEditNote(note: PrivateNoteItem) {
    setNotice(null);
    setEditorError(null);
    setPreviewMode(false);
    setDraft({
      noteId: note.id,
      noteDate: note.noteDate,
      sessionId: note.sessionId ?? "",
      title: note.title,
      content: note.content,
      tags: [...note.tags],
    });
    setAutosaveStatus("saved");
    setLastSavedAt(
      new Date(note.updatedAt).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
    setEditorOpen(true);
  }

  function updateField<K extends keyof NoteEditorState>(
    key: K,
    value: NoteEditorState[K],
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setAutosaveStatus("dirty");
  }

  function toggleTag(tag: string) {
    setDraft((prev) => {
      const exists = prev.tags.some(
        (t) => t.toLowerCase() === tag.toLowerCase(),
      );
      const nextTags = exists
        ? prev.tags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
        : [...prev.tags, tag].slice(0, 10);
      return { ...prev, tags: nextTags };
    });
    setAutosaveStatus("dirty");
  }

  function handleAddCustomTag() {
    const clean = customTagInput.trim();
    if (!clean) return;
    if (!draft.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      updateField("tags", [...draft.tags, clean].slice(0, 10));
    }
    setCustomTagInput("");
  }

  async function handleArchiveToggle(note: PrivateNoteItem) {
    setBusyNoteId(note.id);
    setNotice(null);
    try {
      const nextArchived = !note.archivedAt;
      await archivePrivateNote(
        { userId, organizationId },
        note.id,
        nextArchived,
      );
      setNotice(
        nextArchived
          ? "Anotação privada arquivada (preservada sem exclusão física)."
          : "Anotação privada restaurada.",
      );
      await onReload();
    } finally {
      setBusyNoteId(null);
    }
  }

  const allAvailableTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (
        activeTagFilter &&
        !n.tags.some((t) => t.toLowerCase() === activeTagFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, searchQuery, activeTagFilter]);

  return (
    <div className="space-y-5">
      {/* Unmistakable Warm Amber / Terracotta Private Zone Banner */}
      <Card className="overflow-hidden border-amber-300/90 border-l-4 border-l-terracotta dark:border-amber-800/70 dark:border-l-terracotta">
        <div className="bg-gradient-to-br from-amber-50/85 via-surface to-orange-50/45 dark:from-amber-950/35 dark:via-surface dark:to-orange-950/20 px-5 py-5 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                  Registro Documental Privado
                </span>
                <Badge tone="warning">Sigilo Exclusivo · Não Exportável</Badge>
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground inline-flex items-center gap-2">
                <FileLock2 className="h-5 w-5 text-terracotta shrink-0" />
                Anotações Privadas
              </h2>
              <p className="text-xs sm:text-sm text-amber-950/85 dark:text-amber-100/80 max-w-2xl leading-relaxed">
                Espaço reservado exclusivamente à sua conta (coleção separada{" "}
                <code className="rounded bg-amber-100/90 dark:bg-amber-900/50 px-1.5 py-0.5 font-mono text-[11px] text-amber-950 dark:text-amber-200">
                  private_notes
                </code>{" "}
                protegida pelo seu UID nas Firestore Rules). Ideal para
                hipóteses clínicas, falas literais, reflexões e pontos para a
                próxima sessão. <strong>Nunca</strong> é incluído na exportação
                do Prontuário Psicológico.
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openNewNote}
              className="shrink-0 bg-terracotta hover:bg-terracotta/90 text-white"
            >
              <Plus className="h-4 w-4" />
              Nova anotação privada
            </Button>
          </div>

          {notice ? (
            <div className="mt-4">
              <AlertBanner tone="success">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  {notice}
                </span>
              </AlertBanner>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Warm Private Notebook Editor */}
      {editorOpen ? (
        <Card className="overflow-hidden rounded-3xl border-amber-400/75 dark:border-amber-700/65 shadow-[var(--shadow-elevated)]">
          <div className="bg-amber-50/60 dark:bg-amber-950/30 border-b border-amber-200/80 dark:border-amber-800/60 px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                  Caderno Privado · Acesso exclusivo
                </p>
                <h3 className="font-serif text-lg sm:text-xl font-semibold text-foreground mt-0.5">
                  {draft.noteId
                    ? "Editando anotação privada"
                    : "Nova anotação privada"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Visível somente para você · salvamento automático ativo.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {autosaveStatus === "saving" ? (
                  <Badge tone="neutral">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Salvando...
                  </Badge>
                ) : autosaveStatus === "saved" ? (
                  <Badge tone="success">
                    Salvo{lastSavedAt ? ` às ${lastSavedAt}` : ""}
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

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="pn_date">Data *</FieldLabel>
                <Input
                  id="pn_date"
                  type="date"
                  required
                  value={draft.noteDate}
                  onChange={(e) => updateField("noteDate", e.target.value)}
                  className="font-mono"
                />
              </div>

              <div>
                <FieldLabel htmlFor="pn_title">Título (opcional)</FieldLabel>
                <Input
                  id="pn_title"
                  value={draft.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  placeholder="Ex: Hipóteses pós-sessão / Lembretes"
                />
              </div>

              <div>
                <FieldLabel htmlFor="pn_session">
                  Sessão vinculada (opcional)
                </FieldLabel>
                <select
                  id="pn_session"
                  value={draft.sessionId}
                  onChange={(e) => updateField("sessionId", e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                >
                  <option value="">Sem sessão vinculada</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatEvolutionDateBr(s.dateKey)} às {s.startTime}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Thematic tags */}
            <div className="space-y-2">
              <FieldLabel className="mb-0">Etiquetas temáticas</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {PRIVATE_NOTE_SUGGESTED_TAGS.map((tag) => {
                  const selected = draft.tags.some(
                    (t) => t.toLowerCase() === tag.toLowerCase(),
                  );
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-600 dark:bg-amber-900/55 dark:text-amber-200"
                          : "border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                      }`}
                    >
                      <Tag className="h-3 w-3" />
                      {tag}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 max-w-sm">
                <Input
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="Adicionar etiqueta personalizada..."
                  className="h-9 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCustomTag}
                >
                  Incluir
                </Button>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <FieldLabel htmlFor="pn_content" className="mb-0">
                  Anotações de sigilo exclusivo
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
                <div className="min-h-[200px] rounded-2xl border border-amber-200/80 bg-amber-50/25 dark:border-amber-900/50 dark:bg-amber-950/20 p-5">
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
                    tone="private"
                  />
                  <Textarea
                    ref={textareaRef}
                    id="pn_content"
                    rows={8}
                    value={draft.content}
                    onChange={(e) => updateField("content", e.target.value)}
                    className="rounded-t-none rounded-b-2xl border-amber-300/70 dark:border-amber-800/60 font-sans text-[15px] leading-[1.75] px-4 py-3.5"
                    placeholder="Escreva livremente suas hipóteses, falas literais, reflexões clínicas e pontos a retomar na próxima sessão..."
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/80">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={async () => {
                  if (autosaveStatus === "dirty") {
                    await persistNote(draft, { isManual: true });
                  }
                  setEditorOpen(false);
                }}
              >
                Fechar editor
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={autosaveStatus === "saving"}
                onClick={async () => {
                  await persistNote(draft, { isManual: true });
                  setNotice("Anotação privada salva com segurança.");
                }}
                className="bg-terracotta hover:bg-terracotta/90 text-white"
              >
                Salvar anotação
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Search & Tag Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar em anotações privadas..."
            className="pl-10"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => onToggleShowArchived(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          Mostrar arquivadas
        </label>
      </div>

      {allAvailableTags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTagFilter(null)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              !activeTagFilter
                ? "bg-terracotta text-white"
                : "bg-surface-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Todas as etiquetas
          </button>
          {allAvailableTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() =>
                setActiveTagFilter((curr) => (curr === tag ? null : tag))
              }
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                activeTagFilter === tag
                  ? "bg-terracotta text-white"
                  : "bg-amber-100/80 text-amber-950 hover:bg-amber-200/80 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/70"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      ) : null}

      {/* Private Notes List */}
      {filteredNotes.length === 0 ? (
        <Card className="border-amber-200/70 dark:border-amber-900/50">
          <CardBody className="py-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
              <FileLock2 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-lg font-semibold text-foreground">
                Nenhuma anotação privada encontrada
              </p>
              <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                Use este espaço para registrar hipóteses, reflexões ou temas
                para próximas sessões sem misturar com o Prontuário Psicológico
                oficial.
              </p>
            </div>
            {!editorOpen ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openNewNote}
              >
                <Plus className="h-4 w-4" />
                Criar primeira anotação privada
              </Button>
            ) : null}
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-3.5">
          {filteredNotes.map((note) => {
            const linkedSession = note.sessionId
              ? sessionMap.get(note.sessionId)
              : null;
            const isArchived = Boolean(note.archivedAt);

            return (
              <Card
                key={note.id}
                className={
                  isArchived
                    ? "border-border opacity-75"
                    : "border-amber-200/90 border-l-4 border-l-terracotta/85 bg-surface dark:border-amber-800/60 dark:border-l-terracotta"
                }
              >
                <CardBody className="pt-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                          {formatEvolutionDateBr(note.noteDate)}
                        </span>
                        <Badge tone="warning">Sigilo exclusivo</Badge>
                        {isArchived ? (
                          <Badge tone="neutral">Arquivada</Badge>
                        ) : null}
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
                      <h3 className="font-serif text-base sm:text-lg font-semibold text-foreground">
                        {note.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditNote(note)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyNoteId === note.id}
                        onClick={() => void handleArchiveToggle(note)}
                      >
                        {isArchived ? (
                          <>
                            <ArchiveRestore className="h-3.5 w-3.5" />
                            Restaurar
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5" />
                            Arquivar
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {note.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {note.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-100/80 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-medium text-amber-950 dark:text-amber-200"
                        >
                          <Tag className="h-2.5 w-2.5" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="rounded-2xl border border-amber-100 bg-amber-50/25 dark:border-amber-900/40 dark:bg-amber-950/20 px-4 py-3.5">
                    {note.content.trim() ? (
                      <ClinicalRichText text={note.content} />
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        Anotação sem texto.
                      </p>
                    )}
                  </div>

                  <p className="text-[11px] text-muted-foreground">
                    Atualizada em{" "}
                    <span className="font-mono">
                      {new Date(note.updatedAt).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                    .
                  </p>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
