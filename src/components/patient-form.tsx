"use client";

import { useActionState, useState } from "react";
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
import type { PatientActionState } from "@/modules/patients/actions";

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

const initialState: PatientActionState = { status: "idle" };

export function PatientForm({
  defaults,
  action,
  submitLabel,
}: {
  defaults: PatientFormDefaults;
  action: (
    prevState: PatientActionState,
    formData: FormData,
  ) => Promise<PatientActionState>;
  submitLabel: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const [payerIsPatient, setPayerIsPatient] = useState(defaults.payerIsPatient);
  const fieldError = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-6">
      {state.status === "error" && state.message ? (
        <AlertBanner tone="danger" title="Verifique os dados informados">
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
                Dados Pessoais &amp; Contato
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Informações cadastrais do paciente. O CPF é armazenado criptografado.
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
            <FieldLabel htmlFor="fullName">Nome completo *</FieldLabel>
            <Input
              id="fullName"
              name="fullName"
              required
              defaultValue={defaults.fullName}
              placeholder="Nome civil completo"
            />
            {fieldError("fullName") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("fullName")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="socialName">Nome social / como prefere ser chamado</FieldLabel>
            <Input
              id="socialName"
              name="socialName"
              defaultValue={defaults.socialName}
              placeholder="Opcional"
            />
          </div>

          <div>
            <FieldLabel htmlFor="birthDate">Data de nascimento</FieldLabel>
            <Input
              id="birthDate"
              name="birthDate"
              type="date"
              defaultValue={defaults.birthDate}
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
              name="cpf"
              placeholder={
                defaults.cpfMasked
                  ? "Deixe em branco para manter o CPF salvo"
                  : "000.000.000-00"
              }
            />
            {fieldError("cpf") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("cpf")}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="phoneWhatsapp">WhatsApp</FieldLabel>
            <Input
              id="phoneWhatsapp"
              name="phoneWhatsapp"
              defaultValue={defaults.phoneWhatsapp}
              placeholder="(11) 99999-9999"
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              defaultValue={defaults.email}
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
              name="emergencyContactName"
              defaultValue={defaults.emergencyContactName}
              placeholder="Ex: Maria Souza"
            />
          </div>
          <div>
            <FieldLabel htmlFor="emergencyContactRelation">Vínculo</FieldLabel>
            <Input
              id="emergencyContactRelation"
              name="emergencyContactRelation"
              defaultValue={defaults.emergencyContactRelation}
              placeholder="Mãe, cônjuge, amigo(a)..."
            />
          </div>
          <div>
            <FieldLabel htmlFor="emergencyContactPhone">Telefone</FieldLabel>
            <Input
              id="emergencyContactPhone"
              name="emergencyContactPhone"
              defaultValue={defaults.emergencyContactPhone}
              placeholder="(11) 98888-7777"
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
            Diferencie pagador e beneficiário quando outra pessoa (ex: pais/responsável) efetua os
            pagamentos.
          </p>
        </CardHeader>
        <CardBody className="space-y-4">
          <label className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              name="payerIsPatient"
              checked={payerIsPatient}
              onChange={(e) => setPayerIsPatient(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-sm">
              <strong className="font-medium text-foreground">
                O próprio paciente é o responsável financeiro
              </strong>
              <span className="block text-xs text-muted-foreground mt-0.5">
                Desmarque para informar um pagador diferente (exigido na declaração do Receita
                Saúde).
              </span>
            </span>
          </label>

          {!payerIsPatient ? (
            <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-border/80 bg-surface p-4">
              <div>
                <FieldLabel htmlFor="payerName">Nome do responsável financeiro *</FieldLabel>
                <Input
                  id="payerName"
                  name="payerName"
                  required={!payerIsPatient}
                  defaultValue={defaults.payerName}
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
                  name="payerCpf"
                  placeholder={
                    defaults.payerCpfMasked
                      ? "Deixe em branco para manter o CPF salvo"
                      : "000.000.000-00"
                  }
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
                name="billingMode"
                defaultValue={defaults.billingMode}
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
                name="defaultSessionPriceBrl"
                defaultValue={defaults.defaultSessionPriceBrl}
                placeholder="Usa padrão do consultório"
              />
            </div>

            <div>
              <FieldLabel htmlFor="defaultModality">Modalidade padrão</FieldLabel>
              <select
                id="defaultModality"
                name="defaultModality"
                defaultValue={defaults.defaultModality}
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
              name="telehealthUrl"
              type="url"
              defaultValue={defaults.telehealthUrl}
              placeholder="https://meet.google.com/sala-do-paciente"
            />
            {fieldError("telehealthUrl") ? (
              <p className="mt-1 text-xs text-danger">{fieldError("telehealthUrl")}</p>
            ) : null}
          </div>
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isPending ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
