"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  MessageSquare,
} from "lucide-react";
import {
  AlertBanner,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Input,
  Textarea,
} from "@/components/ui/primitives";
import type { PsychologistTaxRegime } from "@/lib/firebase/types";
import {
  CRP_REGEX,
  maskCnpjInput,
  maskCpfInput,
  onboardingSchema,
  type OnboardingInput,
} from "@/lib/validators";
import { buildWhatsAppUrl, renderWhatsAppTemplate } from "@/lib/whatsapp";

export interface WorkspaceFormDefaults {
  organizationName: string;
  crpNumber: string;
  taxRegime?: PsychologistTaxRegime;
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
  const [taxRegime, setTaxRegime] = useState<PsychologistTaxRegime>(
    defaults.taxRegime ?? (defaults.cnpj ? "PJ" : "PF"),
  );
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

  const step1Done =
    organizationName.trim().length >= 2 &&
    CRP_REGEX.test(crpNumber.trim()) &&
    phoneWhatsapp.replace(/\D/g, "").length >= 10;
  const step2Done =
    Number(defaultSessionDurationMin) >= 15 &&
    priceBrl.trim().length > 0;
  const step3Done =
    reminderTemplate.trim().length >= 10 &&
    billingTemplate.trim().length >= 10;

  const onboardingSteps = [
    {
      id: "sec-identidade",
      num: "01",
      title: "Identidade & CRP",
      subtitle: "Consultório e registro CFP",
      done: step1Done,
    },
    {
      id: "sec-atendimento",
      num: "02",
      title: "Agenda & Pix",
      subtitle: "Duração, valor e cobrança",
      done: step2Done,
    },
    {
      id: "sec-whatsapp",
      num: "03",
      title: "Templates WhatsApp",
      subtitle: "Lembrete e envio Pix",
      done: step3Done,
    },
  ];
  const completedStepsCount = onboardingSteps.filter((s) => s.done).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const parsed = onboardingSchema.safeParse({
      organizationName,
      crpNumber,
      taxRegime,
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
      {mode === "onboarding" ? (
        <div
          aria-label="Progresso da configuração inicial"
          className="rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              Progresso da configuração
            </span>
            <span className="font-mono text-muted-foreground">
              {completedStepsCount}/3 etapas prontas
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${Math.round((completedStepsCount / 3) * 100)}%` }}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-3 pt-1">
            {onboardingSteps.map((step) => (
              <a
                key={step.id}
                href={`#${step.id}`}
                className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-surface-muted/40 px-3 py-2.5 hover:border-primary/40 hover:bg-surface-muted/75 transition-colors"
              >
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">
                    <span className="font-serif text-terracotta mr-1">
                      {step.num}
                    </span>
                    {step.title}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {step.subtitle}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </div>
      ) : null}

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

      <Card id="sec-identidade" className="scroll-mt-24">
        <CardHeader>
          <div>
            <p className="font-serif text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
              Etapa 01
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold text-foreground">
              Identificação Profissional &amp; Consultório
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Usados nos cabeçalhos de prontuário, recibos e declarações (CFP).
            </p>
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

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="taxRegime">
              Enquadramento fiscal (2026–2027)
            </FieldLabel>
            <select
              id="taxRegime"
              value={taxRegime}
              onChange={(e) =>
                setTaxRegime(e.target.value as PsychologistTaxRegime)
              }
              className="flex h-10 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              <option value="PF">
                Pessoa Física autônoma (CPF · Receita Saúde / Carnê-Leão)
              </option>
              <option value="PF_PFAE">
                Pessoa Física com CNPJ Técnico / PFAE (LC 214/2025 · IBS/CBS 2027 + CPF Receita Saúde)
              </option>
              <option value="PJ">
                Pessoa Jurídica / Clínica constituída (CNPJ numérico ou alfanumérico)
              </option>
            </select>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Preparado para o <strong>CNPJ Alfanumérico</strong> (IN RFB nº
              2.229/2024) e o <strong>CNPJ Técnico / PFAE</strong> da Reforma
              Tributária (LC nº 214/2025 · Natureza Jurídica 413-8).
            </p>
          </div>

          <div>
            <FieldLabel htmlFor="cpf">
              CPF do profissional{" "}
              {defaults.cpfMasked ? `(salvo: ${defaults.cpfMasked})` : "(opcional)"}
            </FieldLabel>
            <Input
              id="cpf"
              inputMode="numeric"
              className="font-mono"
              value={cpf}
              onChange={(e) => setCpf(maskCpfInput(e.target.value))}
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
            <FieldLabel htmlFor="cnpj">
              {taxRegime === "PF_PFAE"
                ? "CNPJ Técnico / PFAE (alfanumérico ou numérico)"
                : taxRegime === "PJ"
                  ? "CNPJ da clínica (numérico ou alfanumérico)"
                  : "CNPJ ou CNPJ Técnico / PFAE (opcional)"}
            </FieldLabel>
            <Input
              id="cnpj"
              className="font-mono uppercase"
              value={cnpj}
              onChange={(e) => setCnpj(maskCnpjInput(e.target.value))}
              placeholder="00.000.000/0001-00 ou 12.ABC.345/01DE-35"
            />
            {fieldError("cnpj") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("cnpj")}</p>
            ) : null}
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

      <Card id="sec-atendimento" className="scroll-mt-24">
        <CardHeader>
          <p className="font-serif text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
            Etapa 02
          </p>
          <h2 className="mt-0.5 font-serif text-xl font-semibold text-foreground">
            Padrões de Atendimento &amp; Pix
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

      <Card id="sec-whatsapp" className="scroll-mt-24">
        <CardHeader>
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="font-serif text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
              Etapa 03
            </p>
            <div className="flex items-center gap-1.5 text-primary">
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                WhatsApp em 1 clique
              </span>
            </div>
          </div>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Templates de Mensagem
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
            <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/25 p-4 flex flex-col justify-between">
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
            <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/25 p-4 flex flex-col justify-between">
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
