"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  FileSignature,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Textarea,
} from "@/components/ui/primitives";
import {
  CONTRACT_PLACEHOLDERS,
  DEFAULT_THERAPEUTIC_CONTRACT_TEMPLATE,
  renderContractTemplate,
  saveTherapeuticContractTemplate,
} from "@/modules/contracts/service";

export function ContractTemplateEditor({
  userId,
  organizationId,
  initialTemplate,
  onSaved,
}: {
  userId: string;
  organizationId: string;
  initialTemplate: string;
  onSaved: () => Promise<void>;
}) {
  const [template, setTemplate] = useState(initialTemplate);
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function insertPlaceholder(token: string) {
    setTemplate((prev) => `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${token}`);
    setPreviewMode(false);
  }

  function handleRestoreDefault() {
    setTemplate(DEFAULT_THERAPEUTIC_CONTRACT_TEMPLATE);
    setNotice(
      "Modelo padrão CFP/LGPD carregado no editor. Clique em Salvar modelo para aplicar.",
    );
    setError(null);
  }

  async function handleSave() {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await saveTherapeuticContractTemplate({ userId, organizationId }, template);
      setNotice("Modelo de Contrato Terapêutico salvo com sucesso.");
      await onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o modelo de contrato.",
      );
    } finally {
      setSaving(false);
    }
  }

  const sampleRendered = renderContractTemplate(
    template,
    Object.fromEntries(CONTRACT_PLACEHOLDERS.map((p) => [p.token, p.example])),
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta inline-flex items-center gap-1.5">
              <FileSignature className="h-3.5 w-3.5" />
              Contrato Terapêutico Digital · LGPD
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
              Modelo de Contrato de Prestação de Serviços
            </h2>
            <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
              Personalize as cláusulas de honorários, política de faltas, sigilo
              e telepsicologia. As variáveis entre chaves são preenchidas
              automaticamente ao gerar o contrato para cada paciente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPreviewMode((p) => !p)}
            >
              <Eye className="h-3.5 w-3.5" />
              {previewMode ? "Voltar ao editor" : "Pré-visualizar"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRestoreDefault}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar padrão
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardBody className="pt-5 space-y-4">
        {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
        {notice ? (
          <AlertBanner tone="success">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {notice}
            </span>
          </AlertBanner>
        ) : null}

        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Variáveis dinâmicas (clique para inserir)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CONTRACT_PLACEHOLDERS.map((p) => (
              <button
                key={p.token}
                type="button"
                onClick={() => insertPlaceholder(p.token)}
                title={`Exemplo: ${p.example}`}
                className="rounded-full border border-border bg-surface-muted/70 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-accent transition-colors cursor-pointer"
              >
                <span className="font-mono text-primary">{p.token}</span>{" "}
                <span className="text-muted-foreground">· {p.label}</span>
              </button>
            ))}
          </div>
        </div>

        {previewMode ? (
          <div className="rounded-2xl border border-border bg-surface-muted/30 p-5 whitespace-pre-wrap text-sm leading-relaxed text-foreground font-serif">
            <div className="mb-3">
              <Badge tone="sage">Pré-visualização com dados de exemplo</Badge>
            </div>
            {sampleRendered}
          </div>
        ) : (
          <Textarea
            rows={16}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="font-mono text-xs leading-relaxed"
            aria-label="Texto do modelo de Contrato Terapêutico"
          />
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          <span className="text-[11px] text-muted-foreground font-mono">
            {template.length} caracteres · Contratos já assinados preservam o
            texto original da época do aceite
          </span>
          <Button type="button" disabled={saving} onClick={handleSave}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Salvar modelo de contrato
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
