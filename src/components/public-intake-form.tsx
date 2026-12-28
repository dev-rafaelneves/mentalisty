"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  FileSignature,
  HeartHandshake,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  UserRound,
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
} from "@/components/ui/primitives";
import { AnamnesisQuestionField } from "@/components/templates/anamnesis-question-field";
import type { AnamnesisQuestionItem } from "@/lib/firebase/types";
import {
  formatPhoneBr,
  maskCpfInput,
  maskPhoneBrInput,
} from "@/lib/validators";
import { submitPublicIntake } from "@/modules/patients/service";
import {
  isMinorFromBirthDate,
  publicIntakeSubmissionSchema,
} from "@/modules/patients/validators";

interface PublicIntakePrefill {
  displayFirstName?: string;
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

function formatProfessionalAndOrg(
  psychologistName: string,
  organizationName: string,
): { primary: string; orgSuffix: string | null } {
  const psych = psychologistName.trim();
  const org = organizationName.trim();
  if (!org) return { primary: psych, orgSuffix: null };

  const normalizedPsych = psych.toLowerCase();
  const normalizedOrg = org.toLowerCase();
  const strippedOrg = normalizedOrg
    .replace(/^consult[oó]rio\s+(?:de\s+psicologia\s+)?/i, "")
    .trim();

  if (normalizedPsych === normalizedOrg || normalizedPsych === strippedOrg) {
    return { primary: psych, orgSuffix: null };
  }
  return { primary: psych, orgSuffix: org };
}

export function PublicIntakeForm({
  token,
  organizationName,
  psychologistName,
  psychologistCrp,
  templateName = null,
  linkedContractToken = null,
  prefill,
  questions,
}: {
  token: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string | null;
  templateName?: string | null;
  linkedContractToken?: string | null;
  prefill: PublicIntakePrefill;
  questions: AnamnesisQuestionItem[];
}) {
  const [fullName, setFullName] = useState(prefill.fullName);
  const [socialName, setSocialName] = useState(prefill.socialName);
  const [birthDate, setBirthDate] = useState(prefill.birthDate);
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState(prefill.email);
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(() =>
    formatPhoneBr(prefill.phoneWhatsapp),
  );
  const [emergencyContactName, setEmergencyContactName] = useState(
    prefill.emergencyContactName,
  );
  const [emergencyContactRelation, setEmergencyContactRelation] = useState(
    prefill.emergencyContactRelation,
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(() =>
    formatPhoneBr(prefill.emergencyContactPhone),
  );
  const [payerIsPatient, setPayerIsPatient] = useState(prefill.payerIsPatient);
  const [payerName, setPayerName] = useState(prefill.payerName);
  const [payerCpf, setPayerCpf] = useState("");
  const [legalGuardianName, setLegalGuardianName] = useState("");
  const [legalGuardianRelation, setLegalGuardianRelation] = useState("");
  const [legalGuardianCpf, setLegalGuardianCpf] = useState("");
  const [legalGuardianConsentAccepted, setLegalGuardianConsentAccepted] =
    useState(false);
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

  const entity = formatProfessionalAndOrg(psychologistName, organizationName);
  const isMinor = useMemo(() => isMinorFromBirthDate(birthDate), [birthDate]);

  const progressSteps = useMemo(() => {
    const step1Done =
      fullName.trim().length >= 3 && phoneWhatsapp.replace(/\D/g, "").length >= 10;
    const step2Done =
      (payerIsPatient || payerName.trim().length >= 2) &&
      (emergencyContactName.trim().length > 0 ||
        emergencyContactPhone.trim().length > 0 ||
        payerIsPatient);
    const requiredQuestions = questions.filter((q) => q.required);
    const step3Done =
      requiredQuestions.length > 0
        ? requiredQuestions.every((q) => (answers[q.id] ?? "").trim().length > 0)
        : Object.values(answers).some((v) => v.trim().length > 0);
    const step4Done =
      lgpdConsentAccepted &&
      (!isMinor ||
        (legalGuardianName.trim().length >= 2 &&
          legalGuardianRelation.trim().length >= 2 &&
          legalGuardianConsentAccepted));

    return [
      { id: "dados", label: "Dados", done: step1Done },
      { id: "emergencia", label: "Emergência", done: step2Done },
      { id: "anamnese", label: "Anamnese", done: step3Done },
      { id: "lgpd", label: "Termo LGPD", done: step4Done },
    ];
  }, [
    fullName,
    phoneWhatsapp,
    payerIsPatient,
    payerName,
    emergencyContactName,
    emergencyContactPhone,
    questions,
    answers,
    lgpdConsentAccepted,
    isMinor,
    legalGuardianName,
    legalGuardianRelation,
    legalGuardianConsentAccepted,
  ]);

  const completedStepsCount = progressSteps.filter((s) => s.done).length;
  const progressPercent = Math.round(
    (completedStepsCount / progressSteps.length) * 100,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const missingRequiredQuestion = questions.find(
      (q) => q.required && !(answers[q.id] ?? "").trim(),
    );
    if (missingRequiredQuestion) {
      setError(
        `Por favor, responda à pergunta obrigatória na Anamnese: "${missingRequiredQuestion.label}"`,
      );
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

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
      legalGuardianName: isMinor ? legalGuardianName : "",
      legalGuardianRelation: isMinor ? legalGuardianRelation : "",
      legalGuardianCpf: isMinor ? legalGuardianCpf : "",
      legalGuardianConsentAccepted: isMinor
        ? legalGuardianConsentAccepted
        : false,
      answers,
      lgpdConsentAccepted,
    });

    if (!parsed.success) {
      setError("Verifique os campos obrigatórios destacados antes de enviar.");
      setFieldErrors(parsed.error.flatten().fieldErrors);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    setSubmitting(true);
    try {
      await submitPublicIntake(token, parsed.data);
      setSubmitted(true);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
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
      <Card className="overflow-hidden">
        <CardBody className="bg-editorial-atmosphere py-14 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
            Cadastro e anamnese enviados com segurança!
          </h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
            Suas informações foram encaminhadas exclusivamente para{" "}
            <strong className="text-foreground">{entity.primary}</strong>
            {entity.orgSuffix ? ` (${entity.orgSuffix})` : ""}. Por segurança,
            este link de uso único foi encerrado.
          </p>
          {linkedContractToken ? (
            <div className="pt-3 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                Última etapa do seu início clínico
              </p>
              <Link
                href={`/contrato?token=${encodeURIComponent(linkedContractToken)}`}
              >
                <Button size="lg">
                  <FileSignature className="h-4 w-4" />
                  Ler e assinar o Contrato Terapêutico →
                </Button>
              </Link>
            </div>
          ) : null}
        </CardBody>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Live Visual Progress Bar */}
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-foreground">
            Progresso do preenchimento
          </span>
          <span className="font-mono text-muted-foreground tabular-nums">
            {completedStepsCount}/{progressSteps.length} etapas · {progressPercent}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {progressSteps.map((step, idx) => (
            <div
              key={step.id}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                step.done
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200"
                  : "border-border/80 bg-surface-muted/40 text-muted-foreground"
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-mono font-semibold ${
                  step.done
                    ? "bg-emerald-600 text-white dark:bg-emerald-500"
                    : "bg-border/80 text-foreground"
                }`}
              >
                {step.done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
              </span>
              <span className="truncate font-medium">{step.label}</span>
            </div>
          ))}
        </div>
      </div>

      {error ? (
        <AlertBanner tone="danger" title="Não foi possível enviar">
          {error}
        </AlertBanner>
      ) : null}

      {/* Section 1 */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground font-mono text-xs font-semibold ring-1 ring-primary/15">
              01
            </span>
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                <UserRound className="h-4 w-4 text-primary" />
                Seus dados cadastrais
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Estes dados ficam sob sigilo profissional com{" "}
                <strong className="text-foreground/90">
                  {entity.primary}
                </strong>
                {psychologistCrp ? (
                  <span className="font-mono text-xs">
                    {" "}
                    (CRP {psychologistCrp})
                  </span>
                ) : null}
                .
              </p>
            </div>
          </div>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="fullName">Nome completo *</FieldLabel>
            <Input
              id="fullName"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            {fieldErrors.fullName?.[0] ? (
              <p className="mt-1 text-xs text-danger">
                {fieldErrors.fullName[0]}
              </p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="socialName">
              Como prefere ser chamado(a)
            </FieldLabel>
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
            <FieldLabel htmlFor="cpf">
              CPF (para recibo / Receita Saúde)
            </FieldLabel>
            <Input
              id="cpf"
              inputMode="numeric"
              value={cpf}
              onChange={(e) => setCpf(maskCpfInput(e.target.value))}
              placeholder="000.000.000-00"
              className="font-mono"
            />
            {fieldErrors.cpf?.[0] ? (
              <p className="mt-1 text-xs text-danger">{fieldErrors.cpf[0]}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="phoneWhatsapp">WhatsApp *</FieldLabel>
            <Input
              id="phoneWhatsapp"
              type="tel"
              inputMode="tel"
              required
              autoComplete="tel"
              value={phoneWhatsapp}
              onChange={(e) =>
                setPhoneWhatsapp(maskPhoneBrInput(e.target.value))
              }
              placeholder="(11) 99999-9999"
              className="font-mono"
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
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
          </div>
        </CardBody>
      </Card>

      {/* Section 2 */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground font-mono text-xs font-semibold ring-1 ring-primary/15">
              02
            </span>
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                <HeartHandshake className="h-4 w-4 text-primary" />
                Contato de emergência &amp; Responsável financeiro
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Utilizado apenas em situações de urgência ou para emissão de
                recibos fiscais.
              </p>
            </div>
          </div>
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
                placeholder="Nome da pessoa"
              />
            </div>
            <div>
              <FieldLabel htmlFor="emergencyContactRelation">
                Vínculo
              </FieldLabel>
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
                type="tel"
                inputMode="tel"
                value={emergencyContactPhone}
                onChange={(e) =>
                  setEmergencyContactPhone(maskPhoneBrInput(e.target.value))
                }
                placeholder="(11) 99999-9999"
                className="font-mono"
              />
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer hover:bg-surface-muted/60 transition-colors">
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
                <FieldLabel htmlFor="payerName">
                  Nome do responsável financeiro *
                </FieldLabel>
                <Input
                  id="payerName"
                  required={!payerIsPatient}
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="payerCpf">
                  CPF do responsável financeiro
                </FieldLabel>
                <Input
                  id="payerCpf"
                  inputMode="numeric"
                  value={payerCpf}
                  onChange={(e) => setPayerCpf(maskCpfInput(e.target.value))}
                  placeholder="000.000.000-00"
                  className="font-mono"
                />
                {fieldErrors.payerCpf?.[0] ? (
                  <p className="mt-1 text-xs text-danger">
                    {fieldErrors.payerCpf[0]}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* Section 3 */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground font-mono text-xs font-semibold ring-1 ring-primary/15">
              03
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-primary" />
                  Anamnese Inicial
                </h2>
                {templateName ? (
                  <Badge tone="sage">{templateName}</Badge>
                ) : null}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Responda com tranquilidade — somente seu psicólogo terá acesso
                às respostas.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardBody className="space-y-5">
          {questions.map((question) => (
            <AnamnesisQuestionField
              key={question.id}
              question={question}
              idPrefix="ans"
              value={answers[question.id] ?? ""}
              onChange={(nextVal) =>
                setAnswers((prev) => ({
                  ...prev,
                  [question.id]: nextVal,
                }))
              }
            />
          ))}
        </CardBody>
      </Card>

      {/* Section 4 */}
      <Card className="border-primary/25">
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground font-mono text-xs font-semibold">
              04
            </span>
            <div>
              <div className="flex items-center gap-1.5 text-primary mb-0.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                  LGPD (Lei 13.709/2018) &amp; Sigilo Profissional (CFP)
                </span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Termo de Privacidade e Consentimento
              </h2>
            </div>
          </div>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface-muted/45 p-4 text-xs sm:text-sm text-muted-foreground leading-relaxed space-y-2.5">
            <p>
              Autorizo o tratamento dos meus dados pessoais e dados sensíveis de
              saúde por{" "}
              <strong className="text-foreground">{entity.primary}</strong>
              {entity.orgSuffix ? ` (${entity.orgSuffix})` : ""}, utilizando a
              plataforma Mentalisty como operadora de tecnologia, exclusivamente
              para finalidade de prestação de serviços psicológicos, registro de
              prontuário e cumprimento de obrigações legais e fiscais (Receita
              Saúde).
            </p>
            <p>
              Os registros clínicos são protegidos por sigilo profissional,
              observando a guarda mínima legal de 5 anos estabelecida pela
              Resolução CFP nº 01/2009 e os direitos garantidos pela Lei Geral
              de Proteção de Dados (LGPD). Consulte a{" "}
              <Link
                href="/privacidade"
                target="_blank"
                className="font-medium text-primary underline underline-offset-2"
              >
                Política de Privacidade completa
              </Link>
              .
            </p>
          </div>

          {isMinor ? (
            <div className="rounded-2xl border border-terracotta/35 bg-terracotta-soft/45 p-4 space-y-3.5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-terracotta">
                  LGPD Art. 14 &amp; Código de Ética CFP Art. 8º
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  Consentimento obrigatório do Responsável Legal (menor de 18 anos)
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
                  Como a data de nascimento informada corresponde a menor de 18
                  anos, o atendimento psicológico e o tratamento de dados
                  sensíveis exigem autorização expressa de um responsável legal.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="legalGuardianName">
                    Nome completo do responsável legal *
                  </FieldLabel>
                  <Input
                    id="legalGuardianName"
                    required
                    value={legalGuardianName}
                    onChange={(e) => setLegalGuardianName(e.target.value)}
                    placeholder="Nome completo de mãe, pai ou tutor legal"
                  />
                  {fieldErrors.legalGuardianName?.[0] ? (
                    <p className="mt-1 text-xs text-danger">
                      {fieldErrors.legalGuardianName[0]}
                    </p>
                  ) : null}
                </div>

                <div>
                  <FieldLabel htmlFor="legalGuardianRelation">
                    Vínculo legal *
                  </FieldLabel>
                  <Input
                    id="legalGuardianRelation"
                    required
                    value={legalGuardianRelation}
                    onChange={(e) => setLegalGuardianRelation(e.target.value)}
                    placeholder="Ex.: Mãe, Pai, Tutor legal"
                  />
                  {fieldErrors.legalGuardianRelation?.[0] ? (
                    <p className="mt-1 text-xs text-danger">
                      {fieldErrors.legalGuardianRelation[0]}
                    </p>
                  ) : null}
                </div>

                <div>
                  <FieldLabel htmlFor="legalGuardianCpf">
                    CPF do responsável (opcional)
                  </FieldLabel>
                  <Input
                    id="legalGuardianCpf"
                    inputMode="numeric"
                    className="font-mono"
                    value={legalGuardianCpf}
                    onChange={(e) =>
                      setLegalGuardianCpf(maskCpfInput(e.target.value))
                    }
                    placeholder="000.000.000-00"
                  />
                  {fieldErrors.legalGuardianCpf?.[0] ? (
                    <p className="mt-1 text-xs text-danger">
                      {fieldErrors.legalGuardianCpf[0]}
                    </p>
                  ) : null}
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3 cursor-pointer">
                <input
                  id="legalGuardianConsentAccepted"
                  type="checkbox"
                  checked={legalGuardianConsentAccepted}
                  onChange={(e) =>
                    setLegalGuardianConsentAccepted(e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
                />
                <span className="text-xs sm:text-sm font-medium text-foreground leading-snug">
                  Declaro ser responsável legal pelo(a) menor de 18 anos
                  identificado(a) acima e autorizo expressamente o atendimento
                  psicológico e o tratamento de dados pessoais e sensíveis
                  (LGPD Art. 14 e Código de Ética CFP Art. 8º). *
                </span>
              </label>
              {fieldErrors.legalGuardianConsentAccepted?.[0] ? (
                <p className="text-xs text-danger">
                  {fieldErrors.legalGuardianConsentAccepted[0]}
                </p>
              ) : null}
            </div>
          ) : null}

          <label className="flex items-start gap-3 rounded-xl border border-border/80 bg-surface p-3.5 cursor-pointer hover:bg-surface-muted/40 transition-colors">
            <input
              id="lgpdConsentAccepted"
              type="checkbox"
              checked={lgpdConsentAccepted}
              onChange={(e) => setLgpdConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
            />
            <span className="text-sm font-medium text-foreground leading-snug">
              Li e concordo com o Termo de Privacidade, Sigilo Profissional e
              tratamento de dados sensíveis (LGPD v1.0). *
            </span>
          </label>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={
              submitting ||
              !lgpdConsentAccepted ||
              (isMinor && !legalGuardianConsentAccepted)
            }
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
