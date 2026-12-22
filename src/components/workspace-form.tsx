"use client";

import { useActionState, useState } from "react";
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
import {
  buildWhatsAppUrl,
  renderWhatsAppTemplate,
} from "@/lib/whatsapp";
import type { OnboardingActionState } from "@/modules/organizations/actions";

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

const initialState: OnboardingActionState = { status: "idle" };

export function WorkspaceForm({
  defaults,
  action,
  submitLabel,
  mode,
}: {
  defaults: WorkspaceFormDefaults;
  action: (
    prevState: OnboardingActionState,
    formData: FormData,
  ) => Promise<OnboardingActionState>;
  submitLabel: string;
  mode: "onboarding" | "settings";
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const [reminderTemplate, setReminderTemplate] = useState(
    defaults.whatsappReminderTemplate,
  );
  const [billingTemplate, setBillingTemplate] = useState(
    defaults.whatsappBillingTemplate,
  );
  const [pixKey, setPixKey] = useState(defaults.pixKey);
  const [pixRecipientName, setPixRecipientName] = useState(
    defaults.pixRecipientName,
  );
  const [priceBrl, setPriceBrl] = useState(defaults.defaultSessionPriceBrl);
  const [telehealthUrl, setTelehealthUrl] = useState(
    defaults.defaultTelehealthUrl,
  );
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(defaults.phoneWhatsapp);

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
    titular: pixRecipientName || defaults.organizationName,
  });

  const fieldError = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-6">
      {state.status === "error" && state.message ? (
        <AlertBanner tone="danger" title="Revise os dados informados">
          {state.message}
        </AlertBanner>
      ) : null}

      {state.status === "success" && state.message ? (
        <AlertBanner tone="success" title="Salvo com sucesso">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {state.message}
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
              CPF cifrado (AES-256-GCM)
            </Badge>
          </div>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="organizationName">Nome do consultório *</FieldLabel>
            <Input
              id="organizationName"
              name="organizationName"
              required
              defaultValue={defaults.organizationName}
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
              name="crpNumber"
              required
              defaultValue={defaults.crpNumber}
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
              name="phoneWhatsapp"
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
              CPF do profissional {defaults.cpfMasked ? `(salvo: ${defaults.cpfMasked})` : "(opcional)"}
            </FieldLabel>
            <Input
              id="cpf"
              name="cpf"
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
              name="cnpj"
              defaultValue={defaults.cnpj}
              placeholder="00.000.000/0001-00"
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="specialtyApproach">
              Abordagem clínica (opcional)
            </FieldLabel>
            <Input
              id="specialtyApproach"
              name="specialtyApproach"
              defaultValue={defaults.specialtyApproach}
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
            Pré-preenchem novos agendamentos e agilizarão suas cobranças no WhatsApp.
          </p>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="defaultSessionDurationMin">
              Duração padrão da sessão (min) *
            </FieldLabel>
            <Input
              id="defaultSessionDurationMin"
              name="defaultSessionDurationMin"
              type="number"
              min={15}
              max={240}
              required
              defaultValue={defaults.defaultSessionDurationMin}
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
              name="defaultSessionPriceBrl"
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
              name="defaultTelehealthUrl"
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
              name="pixKey"
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="E-mail, celular, CPF/CNPJ ou chave aleatória"
            />
          </div>

          <div>
            <FieldLabel htmlFor="pixRecipientName">Titular da conta Pix</FieldLabel>
            <Input
              id="pixRecipientName"
              name="pixRecipientName"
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
              name="cancellationPolicyNote"
              defaultValue={defaults.cancellationPolicyNote}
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
            Personalize os textos enviados aos pacientes. Variáveis disponíveis:{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{paciente}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{data}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{hora}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{link}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{valor}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{referencia}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{pix}"}
            </code>
            ,{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
              {"{titular}"}
            </code>
            .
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
                name="whatsappReminderTemplate"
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
                name="whatsappBillingTemplate"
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
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isPending ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
