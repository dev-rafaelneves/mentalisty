"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Shield,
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
import { onboardingSchema, type OnboardingInput } from "@/lib/validators";
import { buildWhatsAppUrl, renderWhatsAppTemplate } from "@/lib/whatsapp";

export interface WorkspaceFormDefaults {
  organizationName: string;
  crpNumber: string;
  cpfMasked: string | null;
  cnpj: string;
  phoneWhatsapp: string;
  specialtyApproach: string;
  defaultSessionDurationMin: number;
  defaultSessionPriceBrl: string;
  defaultTelehealthUrl: string;
  cancellationPolicyNote: string;
  pixKey: string;
  pixRecipientName: string;
  whatsappReminderTemplate: string;
  whatsappBillingTemplate: string;
}

export function WorkspaceForm({
  defaults,
  onSave,
  submitLabel,
  mode,
}: {
  defaults: WorkspaceFormDefaults;
  onSave: (input: OnboardingInput) => Promise<void>;
  submitLabel: string;
  mode: "onboarding" | "settings";
}) {
  const [organizationName, setOrganizationName] = useState(
    defaults.organizationName,
  );
  const [crpNumber, setCrpNumber] = useState(defaults.crpNumber);
  const [cpf, setCpf] = useState("");
  const [cnpj, setCnpj] = useState(defaults.cnpj);
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(defaults.phoneWhatsapp);
  const [specialtyApproach, setSpecialtyApproach] = useState(
    defaults.specialtyApproach,
  );
  const [defaultSessionDurationMin, setDefaultSessionDurationMin] = useState(
    String(defaults.defaultSessionDurationMin),
  );
  const [priceBrl, setPriceBrl] = useState(defaults.defaultSessionPriceBrl);
  const [telehealthUrl, setTelehealthUrl] = useState(
    defaults.defaultTelehealthUrl,
  );
  const [cancellationPolicyNote, setCancellationPolicyNote] = useState(
    defaults.cancellationPolicyNote,
  );
  const [pixKey, setPixKey] = useState(defaults.pixKey);
  const [pixRecipientName, setPixRecipientName] = useState(
    defaults.pixRecipientName,
  );
  const [reminderTemplate, setReminderTemplate] = useState(
    defaults.whatsappReminderTemplate,
  );
  const [billingTemplate, setBillingTemplate] = useState(
    defaults.whatsappBillingTemplate,
  );

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const reminderPreview = renderWhatsAppTemplate(reminderTemplate, {
    paciente: "Ana Clara",
    data: "24/12",
    hora: "14:00",
    link: telehealthUrl || "https://meet.google.com/exemplo",
  });

  const billingPreview = renderWhatsAppTemplate(billingTemplate, {
    paciente: "Ana Clara",
    referencia: "4 sessões de dezembro",
    valor: priceBrl.startsWith("R$") ? priceBrl : `R$ ${priceBrl}`,
    pix: pixKey || "sua-chave-pix@consultorio.com",
    titular: pixRecipientName || organizationName,
  });

  const fieldError = (name: string) => fieldErrors[name]?.[0];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const parsed = onboardingSchema.safeParse({
      organizationName,
      crpNumber,
      cpf,
      cnpj,
      phoneWhatsapp,
      specialtyApproach,
      defaultSessionDurationMin: Number(defaultSessionDurationMin),
      defaultSessionPriceBrl: priceBrl,
      defaultTelehealthUrl: telehealthUrl,
      cancellationPolicyNote,
      pixKey,
      pixRecipientName,
      whatsappReminderTemplate: reminderTemplate,
      whatsappBillingTemplate: billingTemplate,
    });

    if (!parsed.success) {
      setErrorMessage("Verifique os campos destacados antes de continuar.");
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSaving(true);
    try {
      await onSave(parsed.data);
      setCpf("");
      if (mode === "settings") {
        setSuccessMessage("Configurações do consultório salvas com segurança.");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar as configurações.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {errorMessage ? (
        <AlertBanner tone="danger" title="Revise os dados informados">
          {errorMessage}
        </AlertBanner>
      ) : null}

      {successMessage ? (
        <AlertBanner tone="success" title="Salvo com sucesso">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {successMessage}
          </span>
        </AlertBanner>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                1. Identificação Profissional &amp; Consultório
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Usados nos cabeçalhos de prontuário, recibos e declarações (CFP).
              </p>
            </div>
            <Badge tone="sage">
              <Shield className="h-3 w-3" />
              Acesso restrito ao consultório
            </Badge>
          </div>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="organizationName">Nome do consultório *</FieldLabel>
            <Input
              id="organizationName"
              required
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Ex: Consultório Dra. Helena Vasconcelos"
            />
            {fieldError("organizationName") ? (
              <p className="mt-1 text-xs text-danger">
                {fieldError("organizationName")}
              </p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="crpNumber">Número do CRP *</FieldLabel>
            <Input
              id="crpNumber"
              required
              value={crpNumber}
              onChange={(e) => setCrpNumber(e.target.value)}
              placeholder="06/123456"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Formato XX/XXXXX ou XX/XXXXXX
            </p>
            {fieldError("crpNumber") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("crpNumber")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="phoneWhatsapp">WhatsApp profissional *</FieldLabel>
            <Input
              id="phoneWhatsapp"
              required
              value={phoneWhatsapp}
              onChange={(e) => setPhoneWhatsapp(e.target.value)}
              placeholder="(11) 99999-9999"
            />
            {fieldError("phoneWhatsapp") ? (
              <p className="mt-1 text-xs text-danger">
                {fieldError("phoneWhatsapp")}
              </p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="cpf">
              CPF do profissional{" "}
              {defaults.cpfMasked ? `(salvo: ${defaults.cpfMasked})` : "(opcional)"}
            </FieldLabel>
            <Input
              id="cpf"
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              placeholder={
                defaults.cpfMasked
                  ? "Deixe em branco para manter o atual"
                  : "000.000.000-00"
              }
            />
            {fieldError("cpf") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("cpf")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="cnpj">CNPJ (opcional, se PJ)</FieldLabel>
            <Input
              id="cnpj"
              value={cnpj}
              onChange={(e) => setCnpj(e.target.value)}
              placeholder="00.000.000/0001-00"
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="specialtyApproach">
              Abordagem clínica (opcional)
            </FieldLabel>
            <Input
              id="specialtyApproach"
              value={specialtyApproach}
              onChange={(e) => setSpecialtyApproach(e.target.value)}
              placeholder="Ex: Terapia Cognitivo-Comportamental (TCC), Psicanálise, ACT..."
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            2. Padrões de Atendimento &amp; Pix
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pré-preenchem novos agendamentos e agilizam suas cobranças no WhatsApp.
          </p>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="defaultSessionDurationMin">
              Duração padrão da sessão (min) *
            </FieldLabel>
            <Input
              id="defaultSessionDurationMin"
              type="number"
              min={15}
              max={240}
              required
              value={defaultSessionDurationMin}
              onChange={(e) => setDefaultSessionDurationMin(e.target.value)}
            />
            {fieldError("defaultSessionDurationMin") ? (
              <p className="mt-1 text-xs text-danger">
                {fieldError("defaultSessionDurationMin")}
              </p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="defaultSessionPriceBrl">
              Valor padrão da sessão (R$) *
            </FieldLabel>
            <Input
              id="defaultSessionPriceBrl"
              required
              value={priceBrl}
              onChange={(e) => setPriceBrl(e.target.value)}
              placeholder="180,00"
            />
            {fieldError("defaultSessionPriceBrl") ? (
              <p className="mt-1 text-xs text-danger">
                {fieldError("defaultSessionPriceBrl")}
              </p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="defaultTelehealthUrl">
              Link padrão de teleconsulta (opcional)
            </FieldLabel>
            <Input
              id="defaultTelehealthUrl"
              type="url"
              value={telehealthUrl}
              onChange={(e) => setTelehealthUrl(e.target.value)}
              placeholder="https://meet.google.com/xxx-yyyy-zzz"
            />
            {fieldError("defaultTelehealthUrl") ? (
              <p className="mt-1 text-xs text-danger">
                {fieldError("defaultTelehealthUrl")}
              </p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="pixKey">Chave Pix padrão</FieldLabel>
            <Input
              id="pixKey"
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="E-mail, celular, CPF/CNPJ ou chave aleatória"
            />
          </div>

          <div>
            <FieldLabel htmlFor="pixRecipientName">Titular da conta Pix</FieldLabel>
            <Input
              id="pixRecipientName"
              value={pixRecipientName}
              onChange={(e) => setPixRecipientName(e.target.value)}
              placeholder="Nome que aparece ao pagar o Pix"
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="cancellationPolicyNote">
              Política de faltas e remarcações (opcional)
            </FieldLabel>
            <Textarea
              id="cancellationPolicyNote"
              value={cancellationPolicyNote}
              onChange={(e) => setCancellationPolicyNote(e.target.value)}
              placeholder="Ex: Cancelamentos com menos de 24h de antecedência são cobrados normalmente."
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary mb-1">
            <MessageSquare className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              WhatsApp em 1 clique (wa.me)
            </span>
          </div>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            3. Templates de Mensagem
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Variáveis disponíveis:{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{paciente}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{data}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{hora}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{link}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{valor}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{referencia}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{pix}"}</code>,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">{"{titular}"}</code>.
          </p>
        </CardHeader>
        <CardBody className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <FieldLabel htmlFor="whatsappReminderTemplate">
                Template de lembrete de sessão *
              </FieldLabel>
              <Textarea
                id="whatsappReminderTemplate"
                required
                value={reminderTemplate}
                onChange={(e) => setReminderTemplate(e.target.value)}
              />
              {fieldError("whatsappReminderTemplate") ? (
                <p className="mt-1 text-xs text-danger">
                  {fieldError("whatsappReminderTemplate")}
                </p>
              ) : null}
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/60 p-4 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Pré-visualização do lembrete
                </p>
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                  {reminderPreview}
                </p>
              </div>
              {mode === "settings" ? (
                <a
                  href={buildWhatsAppUrl(phoneWhatsapp, reminderPreview)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  Testar link wa.me
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <FieldLabel htmlFor="whatsappBillingTemplate">
                Template de cobrança Pix *
              </FieldLabel>
              <Textarea
                id="whatsappBillingTemplate"
                required
                value={billingTemplate}
                onChange={(e) => setBillingTemplate(e.target.value)}
              />
              {fieldError("whatsappBillingTemplate") ? (
                <p className="mt-1 text-xs text-danger">
                  {fieldError("whatsappBillingTemplate")}
                </p>
              ) : null}
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/60 p-4 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Pré-visualização da cobrança
                </p>
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                  {billingPreview}
                </p>
              </div>
              {mode === "settings" ? (
                <a
                  href={buildWhatsAppUrl(phoneWhatsapp, billingPreview)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  Testar link wa.me
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>
          </div>
        </CardBody>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
