"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Shield } from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import {
  formatPhoneBr,
  maskCpfInput,
  maskPhoneBrInput,
} from "@/lib/validators";
import {
  patientFormSchema,
  type PatientFormInput,
} from "@/modules/patients/validators";

export interface PatientFormDefaults {
  fullName: string;
  socialName: string;
  birthDate: string;
  cpfMasked: string | null;
  email: string;
  phoneWhatsapp: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  payerIsPatient: boolean;
  payerName: string;
  payerCpfMasked: string | null;
  billingMode: "PER_SESSION" | "PACKAGE_MONTHLY";
  defaultSessionPriceBrl: string;
  defaultModality: "ONLINE" | "IN_PERSON";
  telehealthUrl: string;
}

export function PatientForm({
  defaults,
  onSave,
  submitLabel,
  showSuccessBanner = true,
}: {
  defaults: PatientFormDefaults;
  onSave: (input: PatientFormInput) => Promise<void>;
  submitLabel: string;
  showSuccessBanner?: boolean;
}) {
  const [fullName, setFullName] = useState(defaults.fullName);
  const [socialName, setSocialName] = useState(defaults.socialName);
  const [birthDate, setBirthDate] = useState(defaults.birthDate);
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState(defaults.email);
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(() =>
    formatPhoneBr(defaults.phoneWhatsapp),
  );
  const [emergencyContactName, setEmergencyContactName] = useState(
    defaults.emergencyContactName,
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(() =>
    formatPhoneBr(defaults.emergencyContactPhone),
  );
  const [emergencyContactRelation, setEmergencyContactRelation] = useState(
    defaults.emergencyContactRelation,
  );
  const [payerIsPatient, setPayerIsPatient] = useState(defaults.payerIsPatient);
  const [payerName, setPayerName] = useState(defaults.payerName);
  const [payerCpf, setPayerCpf] = useState("");
  const [billingMode, setBillingMode] = useState<"PER_SESSION" | "PACKAGE_MONTHLY">(
    defaults.billingMode,
  );
  const [defaultSessionPriceBrl, setDefaultSessionPriceBrl] = useState(
    defaults.defaultSessionPriceBrl,
  );
  const [defaultModality, setDefaultModality] = useState<"ONLINE" | "IN_PERSON">(
    defaults.defaultModality,
  );
  const [telehealthUrl, setTelehealthUrl] = useState(defaults.telehealthUrl);

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const fieldError = (name: string) => fieldErrors[name]?.[0];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const parsed = patientFormSchema.safeParse({
      fullName,
      socialName,
      birthDate,
      cpf,
      email,
      phoneWhatsapp,
      emergencyContactName,
      emergencyContactPhone,
      emergencyContactRelation,
      payerIsPatient,
      payerName,
      payerCpf,
      billingMode,
      defaultSessionPriceBrl,
      defaultModality,
      telehealthUrl,
    });

    if (!parsed.success) {
      setErrorMessage("Verifique os campos destacados antes de salvar.");
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSaving(true);
    try {
      await onSave(parsed.data);
      setCpf("");
      setPayerCpf("");
      if (showSuccessBanner) {
        setSuccessMessage("Ficha do paciente salva com segurança.");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar os dados do paciente.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {errorMessage ? (
        <AlertBanner tone="danger" title="Verifique os dados informados">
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
                Dados Pessoais &amp; Contato
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Informações cadastrais do paciente protegidas por Firestore Security Rules.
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
            <FieldLabel htmlFor="fullName">Nome completo *</FieldLabel>
            <Input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome civil completo"
            />
            {fieldError("fullName") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("fullName")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="socialName">
              Nome social / como prefere ser chamado
            </FieldLabel>
            <Input
              id="socialName"
              value={socialName}
              onChange={(e) => setSocialName(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div>
            <FieldLabel htmlFor="birthDate">Data de nascimento</FieldLabel>
            <Input
              id="birthDate"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
            {fieldError("birthDate") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("birthDate")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="cpf">
              CPF do paciente (beneficiário){" "}
              {defaults.cpfMasked ? `— salvo: ${defaults.cpfMasked}` : ""}
            </FieldLabel>
            <Input
              id="cpf"
              inputMode="numeric"
              value={cpf}
              onChange={(e) => setCpf(maskCpfInput(e.target.value))}
              placeholder={
                defaults.cpfMasked
                  ? "Deixe em branco para manter o CPF salvo"
                  : "000.000.000-00"
              }
              className="font-mono"
            />
            {fieldError("cpf") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("cpf")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="phoneWhatsapp">WhatsApp</FieldLabel>
            <Input
              id="phoneWhatsapp"
              type="tel"
              inputMode="tel"
              value={phoneWhatsapp}
              onChange={(e) => setPhoneWhatsapp(maskPhoneBrInput(e.target.value))}
              placeholder="(11) 99999-9999"
              className="font-mono"
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="paciente@email.com"
            />
            {fieldError("email") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("email")}</p>
            ) : null}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Contato de Emergência
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pessoa de confiança para situações excepcionais de cuidado clínico.
          </p>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="emergencyContactName">Nome</FieldLabel>
            <Input
              id="emergencyContactName"
              value={emergencyContactName}
              onChange={(e) => setEmergencyContactName(e.target.value)}
              placeholder="Ex: Maria Souza"
            />
          </div>
          <div>
            <FieldLabel htmlFor="emergencyContactRelation">Vínculo</FieldLabel>
            <Input
              id="emergencyContactRelation"
              value={emergencyContactRelation}
              onChange={(e) => setEmergencyContactRelation(e.target.value)}
              placeholder="Mãe, cônjuge, amigo(a)..."
            />
          </div>
          <div>
            <FieldLabel htmlFor="emergencyContactPhone">Telefone</FieldLabel>
            <Input
              id="emergencyContactPhone"
              type="tel"
              inputMode="tel"
              value={emergencyContactPhone}
              onChange={(e) =>
                setEmergencyContactPhone(maskPhoneBrInput(e.target.value))
              }
              placeholder="(11) 98888-7777"
              className="font-mono"
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Atendimento &amp; Faturamento (Receita Saúde)
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Diferencie pagador e beneficiário quando outra pessoa efetua os pagamentos.
          </p>
        </CardHeader>
        <CardBody className="space-y-4">
          <label className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={payerIsPatient}
              onChange={(e) => setPayerIsPatient(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-sm">
              <strong className="font-medium text-foreground">
                O próprio paciente é o responsável financeiro
              </strong>
              <span className="block text-xs text-muted-foreground mt-0.5">
                Desmarque para informar um pagador diferente (exigido no Receita Saúde).
              </span>
            </span>
          </label>

          {!payerIsPatient ? (
            <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-border/80 bg-surface p-4">
              <div>
                <FieldLabel htmlFor="payerName">
                  Nome do responsável financeiro *
                </FieldLabel>
                <Input
                  id="payerName"
                  required={!payerIsPatient}
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="Nome completo do pagador"
                />
                {fieldError("payerName") ? (
                  <p className="mt-1 text-xs text-danger">{fieldError("payerName")}</p>
                ) : null}
              </div>
              <div>
                <FieldLabel htmlFor="payerCpf">
                  CPF do pagador{" "}
                  {defaults.payerCpfMasked ? `— salvo: ${defaults.payerCpfMasked}` : ""}
                </FieldLabel>
                <Input
                  id="payerCpf"
                  inputMode="numeric"
                  value={payerCpf}
                  onChange={(e) => setPayerCpf(maskCpfInput(e.target.value))}
                  placeholder={
                    defaults.payerCpfMasked
                      ? "Deixe em branco para manter o CPF salvo"
                      : "000.000.000-00"
                  }
                  className="font-mono"
                />
                {fieldError("payerCpf") ? (
                  <p className="mt-1 text-xs text-danger">{fieldError("payerCpf")}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="billingMode">Modalidade de cobrança</FieldLabel>
              <select
                id="billingMode"
                value={billingMode}
                onChange={(e) =>
                  setBillingMode(
                    e.target.value as "PER_SESSION" | "PACKAGE_MONTHLY",
                  )
                }
                className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              >
                <option value="PER_SESSION">Por sessão</option>
                <option value="PACKAGE_MONTHLY">Pacote / Mensalidade</option>
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="defaultSessionPriceBrl">
                Valor acordado (R$, opcional)
              </FieldLabel>
              <Input
                id="defaultSessionPriceBrl"
                value={defaultSessionPriceBrl}
                onChange={(e) => setDefaultSessionPriceBrl(e.target.value)}
                placeholder="Usa padrão do consultório"
              />
            </div>

            <div>
              <FieldLabel htmlFor="defaultModality">Modalidade padrão</FieldLabel>
              <select
                id="defaultModality"
                value={defaultModality}
                onChange={(e) =>
                  setDefaultModality(e.target.value as "ONLINE" | "IN_PERSON")
                }
                className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              >
                <option value="ONLINE">Online (Teleconsulta)</option>
                <option value="IN_PERSON">Presencial</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="telehealthUrl">
              Link fixo de teleconsulta do paciente (opcional)
            </FieldLabel>
            <Input
              id="telehealthUrl"
              type="url"
              value={telehealthUrl}
              onChange={(e) => setTelehealthUrl(e.target.value)}
              placeholder="https://meet.google.com/sala-do-paciente"
            />
            {fieldError("telehealthUrl") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("telehealthUrl")}</p>
            ) : null}
          </div>
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
