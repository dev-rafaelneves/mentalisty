"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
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
import type { AnamnesisQuestionItem } from "@/lib/firebase/types";
import { submitPublicIntake } from "@/modules/patients/service";
import { publicIntakeSubmissionSchema } from "@/modules/patients/validators";

interface PublicIntakePrefill {
  fullName: string;
  socialName: string;
  birthDate: string;
  email: string;
  phoneWhatsapp: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  payerIsPatient: boolean;
  payerName: string;
}

export function PublicIntakeForm({
  token,
  organizationName,
  psychologistName,
  psychologistCrp,
  prefill,
  questions,
}: {
  token: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string | null;
  prefill: PublicIntakePrefill;
  questions: AnamnesisQuestionItem[];
}) {
  const [fullName, setFullName] = useState(prefill.fullName);
  const [socialName, setSocialName] = useState(prefill.socialName);
  const [birthDate, setBirthDate] = useState(prefill.birthDate);
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState(prefill.email);
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(prefill.phoneWhatsapp);
  const [emergencyContactName, setEmergencyContactName] = useState(
    prefill.emergencyContactName,
  );
  const [emergencyContactRelation, setEmergencyContactRelation] = useState(
    prefill.emergencyContactRelation,
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    prefill.emergencyContactPhone,
  );
  const [payerIsPatient, setPayerIsPatient] = useState(prefill.payerIsPatient);
  const [payerName, setPayerName] = useState(prefill.payerName);
  const [payerCpf, setPayerCpf] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const q of questions) initial[q.id] = "";
    return initial;
  });
  const [lgpdConsentAccepted, setLgpdConsentAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = publicIntakeSubmissionSchema.safeParse({
      fullName,
      socialName,
      birthDate,
      cpf,
      email,
      phoneWhatsapp,
      emergencyContactName,
      emergencyContactRelation,
      emergencyContactPhone,
      payerIsPatient,
      payerName,
      payerCpf,
      answers,
      lgpdConsentAccepted,
    });

    if (!parsed.success) {
      setError("Verifique os campos obrigatórios antes de enviar.");
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      await submitPublicIntake(token, parsed.data);
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar sua anamnese. Tente novamente.",
      );
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <Card>
        <CardBody className="py-12 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="font-serif text-2xl font-semibold text-foreground">
            Cadastro e anamnese enviados com segurança!
          </h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
            Suas informações foram encaminhadas exclusivamente para{" "}
            <strong className="text-foreground">{psychologistName}</strong> ({organizationName}).
            Por segurança, este link de uso único foi encerrado.
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error ? (
        <AlertBanner tone="danger" title="Não foi possível enviar">
          {error}
        </AlertBanner>
      ) : null}

      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            1. Seus dados cadastrais
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Estes dados ficam sob sigilo profissional com {psychologistName}
            {psychologistCrp ? ` (CRP ${psychologistCrp})` : ""}.
          </p>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="fullName">Nome completo *</FieldLabel>
            <Input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            {fieldErrors.fullName?.[0] ? (
              <p className="mt-1 text-xs text-danger">{fieldErrors.fullName[0]}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="socialName">Como prefere ser chamado(a)</FieldLabel>
            <Input
              id="socialName"
              value={socialName}
              onChange={(e) => setSocialName(e.target.value)}
              placeholder="Nome social ou apelido (opcional)"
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
          </div>

          <div>
            <FieldLabel htmlFor="cpf">CPF (para recibo / Receita Saúde)</FieldLabel>
            <Input
              id="cpf"
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              placeholder="000.000.000-00"
            />
            {fieldErrors.cpf?.[0] ? (
              <p className="mt-1 text-xs text-danger">{fieldErrors.cpf[0]}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="phoneWhatsapp">WhatsApp *</FieldLabel>
            <Input
              id="phoneWhatsapp"
              required
              value={phoneWhatsapp}
              onChange={(e) => setPhoneWhatsapp(e.target.value)}
              placeholder="(11) 99999-9999"
            />
            {fieldErrors.phoneWhatsapp?.[0] ? (
              <p className="mt-1 text-xs text-danger">
                {fieldErrors.phoneWhatsapp[0]}
              </p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            2. Contato de emergência &amp; Responsável financeiro
          </h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="emergencyContactName">
                Contato de emergência (nome)
              </FieldLabel>
              <Input
                id="emergencyContactName"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="emergencyContactRelation">Vínculo</FieldLabel>
              <Input
                id="emergencyContactRelation"
                value={emergencyContactRelation}
                onChange={(e) => setEmergencyContactRelation(e.target.value)}
                placeholder="Familiar, cônjuge..."
              />
            </div>
            <div>
              <FieldLabel htmlFor="emergencyContactPhone">Telefone</FieldLabel>
              <Input
                id="emergencyContactPhone"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={payerIsPatient}
              onChange={(e) => setPayerIsPatient(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-sm text-foreground">
              Eu mesmo(a) sou responsável pelos pagamentos das sessões
            </span>
          </label>

          {!payerIsPatient ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="payerName">Nome do responsável financeiro *</FieldLabel>
                <Input
                  id="payerName"
                  required={!payerIsPatient}
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="payerCpf">CPF do responsável financeiro</FieldLabel>
                <Input
                  id="payerCpf"
                  value={payerCpf}
                  onChange={(e) => setPayerCpf(e.target.value)}
                  placeholder="000.000.000-00"
                />
                {fieldErrors.payerCpf?.[0] ? (
                  <p className="mt-1 text-xs text-danger">{fieldErrors.payerCpf[0]}</p>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            3. Anamnese Inicial
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Responda com tranquilidade — somente seu psicólogo terá acesso às respostas.
          </p>
        </CardHeader>
        <CardBody className="space-y-4">
          {questions.map((question) => (
            <div key={question.id}>
              <FieldLabel htmlFor={`ans_${question.id}`}>
                {question.label}
                {question.required ? " *" : ""}
              </FieldLabel>
              <Textarea
                id={`ans_${question.id}`}
                required={question.required}
                value={answers[question.id] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [question.id]: e.target.value,
                  }))
                }
                placeholder={question.placeholder || "Escreva sua resposta aqui..."}
              />
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary mb-1">
            <ShieldCheck className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              LGPD (Lei 13.709/2018) &amp; Sigilo Profissional (CFP)
            </span>
          </div>
          <h2 className="font-serif text-lg font-semibold text-foreground">
            4. Termo de Privacidade e Consentimento
          </h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="rounded-xl border border-border bg-surface-muted/50 p-4 text-xs text-muted-foreground leading-relaxed space-y-2">
            <p>
              Autorizo o tratamento dos meus dados pessoais e dados sensíveis de saúde por{" "}
              <strong className="text-foreground">{psychologistName}</strong> ({organizationName}),
              utilizando a plataforma Mentalisty como operadora de tecnologia, exclusivamente para
              finalidade de prestação de serviços psicológicos, registro de prontuário e cumprimento
              de obrigações legais e fiscais (Receita Saúde).
            </p>
            <p>
              Os registros clínicos são protegidos por sigilo profissional, observando a guarda
              mínima legal de 5 anos estabelecida pela Resolução CFP nº 01/2009 e os direitos
              garantidos pela Lei Geral de Proteção de Dados (LGPD). Consulte a{" "}
              <Link
                href="/privacidade"
                target="_blank"
                className="font-medium text-primary underline"
              >
                Política de Privacidade completa
              </Link>
              .
            </p>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              id="lgpdConsentAccepted"
              type="checkbox"
              checked={lgpdConsentAccepted}
              onChange={(e) => setLgpdConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-sm font-medium text-foreground">
              Li e concordo com o Termo de Privacidade, Sigilo Profissional e tratamento de dados
              sensíveis (LGPD v1.0). *
            </span>
          </label>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting || !lgpdConsentAccepted}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LockKeyhole className="h-4 w-4" />
            )}
            {submitting
              ? "Enviando com segurança..."
              : "Enviar cadastro e anamnese com segurança"}
          </Button>
        </CardBody>
      </Card>
    </form>
  );
}
