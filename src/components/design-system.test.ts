import { renderProntuarioPrintHtml } from "@/modules/clinical/print-prontuario";
import {
  renderAttendanceDeclarationPrintHtml,
  renderReceiptPrintHtml,
} from "@/modules/finance/print-documents";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "./theme-provider";
import { PLAN_CATALOG } from "@/lib/firebase/types";

const ROOT = process.cwd();

describe("Etapa V0 — Design System, Typography, Dual Theme & v1.0 Brand Foundation", () => {
  it("configures Fraunces, Plus Jakarta Sans, JetBrains Mono, and Light Linen + Dark Deep Forest tokens", () => {
    const css = readFileSync(resolve(ROOT, "src/app/globals.css"), "utf-8");

    expect(css).toContain("@custom-variant dark");
    expect(css).toContain('"Fraunces Variable"');
    expect(css).toContain('"Plus Jakarta Sans Variable"');
    expect(css).toContain('"JetBrains Mono Variable"');
    expect(css).toContain("--background: #f7f4ee;");
    expect(css).toContain("--primary: #1f4e42;");
    expect(css).toContain("--terracotta: #9e5530;");
    expect(css).toContain(".dark {");
    expect(css).toContain("--background: #0f1613;");
    expect(css).toContain("--primary: #52ad8f;");
  });

  it("bootstraps theme before first paint without flash using THEME_STORAGE_KEY", () => {
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("document.documentElement.classList.add('dark')");
  });

  it("includes the new M + Psi emblem with terracotta accent dot in public/icon.svg", () => {
    const iconSvg = readFileSync(resolve(ROOT, "public/icon.svg"), "utf-8");
    expect(iconSvg).toContain("mentalistyBg");
    expect(iconSvg).toContain("d=\"M64 40V96\"");
    expect(iconSvg).toContain('fill="#DF9C6E"');
  });

  it("promotes Mentalisty to launch version 1.0.0 with launch plan labels", () => {
    const pkg = JSON.parse(
      readFileSync(resolve(ROOT, "package.json"), "utf-8"),
    ) as { version: string };
    expect(pkg.version).toBe("1.0.0");
    expect(PLAN_CATALOG.beta_free.name).toBe("Gratuito");
    expect(PLAN_CATALOG.solo_pro.name).toBe("Profissional");
  });

  it("delivers Etapa V1 launch Landing Page and Legal pages with zero Beta copy and interactive ProductShowcase", () => {
    const landing = readFileSync(resolve(ROOT, "src/app/page.tsx"), "utf-8");
    const showcase = readFileSync(
      resolve(ROOT, "src/components/landing/product-showcase.tsx"),
      "utf-8",
    );
    const privacy = readFileSync(
      resolve(ROOT, "src/app/(public)/privacidade/page.tsx"),
      "utf-8",
    );
    const terms = readFileSync(
      resolve(ROOT, "src/app/(public)/termos/page.tsx"),
      "utf-8",
    );

    expect(landing).not.toMatch(/beta/i);
    expect(privacy).not.toMatch(/beta/i);
    expect(terms).not.toMatch(/beta/i);

    expect(landing).toContain("ProductShowcase");
    expect(showcase).toContain("Agenda & .ics CFP");
    expect(showcase).toContain("Prontuário & Escalas");
    expect(showcase).toContain("Contrato & Docs CFP");
    expect(showcase).toContain("Livro-Caixa & IRPF");
    expect(privacy).toContain("ThemeToggle");
    expect(terms).toContain("ThemeToggle");
  });

  it("delivers Etapa V2 editorial split-screen Auth and stepped Onboarding with zero Beta copy", () => {
    const authLayout = readFileSync(
      resolve(ROOT, "src/app/(auth)/layout.tsx"),
      "utf-8",
    );
    const signIn = readFileSync(
      resolve(ROOT, "src/app/(auth)/entrar/page.tsx"),
      "utf-8",
    );
    const signUp = readFileSync(
      resolve(ROOT, "src/app/(auth)/cadastro/page.tsx"),
      "utf-8",
    );
    const onboarding = readFileSync(
      resolve(ROOT, "src/app/onboarding/page.tsx"),
      "utf-8",
    );
    const workspaceForm = readFileSync(
      resolve(ROOT, "src/components/workspace-form.tsx"),
      "utf-8",
    );

    expect(authLayout).toContain('tone="inverted"');
    expect(authLayout).toContain("ThemeToggle");
    expect(signIn).not.toMatch(/beta/i);
    expect(signUp).not.toMatch(/beta/i);
    expect(onboarding).not.toMatch(/beta/i);
    expect(onboarding).toContain("ThemeToggle");
    expect(workspaceForm).toContain("Progresso da configuração");
  });

  it("delivers Etapa V3 editorial DashboardShell and Painel without MVP/Beta dev cards", () => {
    const shell = readFileSync(
      resolve(ROOT, "src/components/dashboard-shell.tsx"),
      "utf-8",
    );
    const painel = readFileSync(
      resolve(ROOT, "src/app/(dashboard)/painel/page.tsx"),
      "utf-8",
    );

    expect(shell).not.toMatch(/beta/i);
    expect(shell).toContain("ThemeToggle");
    expect(shell).toContain("getInitials");

    expect(painel).not.toMatch(/beta/i);
    expect(painel).not.toContain("Progresso do Consultório (MVP)");
    expect(painel).toContain("getEditorialGreeting");
    expect(painel).toContain("Atalhos do Consultório");
  });

  it("delivers Etapa V4 dark-mode compatible AgendaBoard, NewSessionModal, and SessionDrawer", () => {
    const board = readFileSync(
      resolve(ROOT, "src/components/agenda/agenda-board.tsx"),
      "utf-8",
    );
    const modal = readFileSync(
      resolve(ROOT, "src/components/agenda/new-session-modal.tsx"),
      "utf-8",
    );
    const drawer = readFileSync(
      resolve(ROOT, "src/components/agenda/session-drawer.tsx"),
      "utf-8",
    );

    expect(board).toContain("bg-editorial-atmosphere");
    expect(board).toContain("dark:bg-emerald-950");
    expect(board).toContain("border-l-terracotta");
    expect(modal).toContain("bg-editorial-atmosphere");
    expect(drawer).toContain("dark:bg-emerald-950");
    expect(drawer).toContain("dark:bg-red-950");
  });

  it("prevents PatientDetail unmount on reload and uses iframe printing instead of noopener popups", () => {
    const detailPage = readFileSync(
      resolve(ROOT, "src/app/(dashboard)/pacientes/detalhe/page.tsx"),
      "utf-8",
    );
    const tabs = readFileSync(
      resolve(ROOT, "src/components/patient-detail-tabs.tsx"),
      "utf-8",
    );
    const clinicalPrint = readFileSync(
      resolve(ROOT, "src/modules/clinical/print-prontuario.ts"),
      "utf-8",
    );
    const financePrint = readFileSync(
      resolve(ROOT, "src/modules/finance/print-documents.ts"),
      "utf-8",
    );

    expect(detailPage).toContain("reloadPatientSilently");
    expect(detailPage).toContain("activeIntakeToken={patient.activeIntakeToken?.token ?? null}");
    expect(tabs).toContain("currentIntakeLink");
    expect(tabs).toContain("formatPhoneBr");
    expect(clinicalPrint).toContain("printHtmlDocument");
    expect(clinicalPrint).not.toContain("noopener,noreferrer");
    expect(financePrint).toContain("printHtmlDocument");
    expect(financePrint).not.toContain("noopener,noreferrer");
  });

  it("delivers Etapa V5 editorial /pacientes, /pacientes/novo, PatientForm, and /anamnese with live progress and masks", () => {
    const patientsPage = readFileSync(
      resolve(ROOT, "src/app/(dashboard)/pacientes/page.tsx"),
      "utf-8",
    );
    const newPatientPage = readFileSync(
      resolve(ROOT, "src/app/(dashboard)/pacientes/novo/page.tsx"),
      "utf-8",
    );
    const patientForm = readFileSync(
      resolve(ROOT, "src/components/patient-form.tsx"),
      "utf-8",
    );
    const anamnesePage = readFileSync(
      resolve(ROOT, "src/app/(public)/anamnese/page.tsx"),
      "utf-8",
    );
    const intakeForm = readFileSync(
      resolve(ROOT, "src/components/public-intake-form.tsx"),
      "utf-8",
    );
    const patientsService = readFileSync(
      resolve(ROOT, "src/modules/patients/service.ts"),
      "utf-8",
    );

    expect(patientsPage).toContain("bg-editorial-atmosphere");
    expect(patientsPage).toContain("getPatientInitials");
    expect(patientsPage).toContain("formatPhoneBr");
    expect(newPatientPage).toContain("bg-editorial-atmosphere");
    expect(patientForm).toContain("maskCpfInput");
    expect(patientForm).toContain("maskPhoneBrInput");
    expect(patientForm).toContain("Modalidade padrão");
    expect(anamnesePage).toContain("bg-editorial-atmosphere");
    expect(anamnesePage).toContain("ThemeToggle");
    expect(intakeForm).toContain("Progresso do preenchimento");
    expect(intakeForm).toContain("maskCpfInput");
    expect(intakeForm).toContain("maskPhoneBrInput");
    expect(intakeForm).toContain("formatProfessionalAndOrg");
    expect(patientsService).toContain("resolvePsychologistDisplayName");
  });

  it("delivers Etapa V6 clinical notebook editor, editorial timeline, and warm amber/terracotta PrivateNotesPanel", () => {
    const prontuario = readFileSync(
      resolve(ROOT, "src/components/clinical/prontuario-panel.tsx"),
      "utf-8",
    );
    const privateNotes = readFileSync(
      resolve(ROOT, "src/components/clinical/private-notes-panel.tsx"),
      "utf-8",
    );
    const clinicalText = readFileSync(
      resolve(ROOT, "src/components/clinical/clinical-text.tsx"),
      "utf-8",
    );

    expect(prontuario).toContain("border-l-primary");
    expect(prontuario).toContain("Caderno Clínico");
    expect(prontuario).toContain("border-l-terracotta");
    expect(prontuario).toContain("dark:bg-emerald-950");

    expect(privateNotes).toContain("border-l-terracotta");
    expect(privateNotes).toContain("Caderno Privado");
    expect(privateNotes).toContain("dark:bg-amber-950");
    expect(privateNotes).toContain('tone="private"');

    expect(clinicalText).toContain("caracteres");
    expect(clinicalText).toContain('tone?: "official" | "private"');
  });

  it("delivers Etapa V7 tabular FinanceBoard, dark-mode Receita Saúde, and Beta-free Configuracoes with Audit Timeline", () => {
    const financeBoard = readFileSync(
      resolve(ROOT, "src/components/finance/finance-board.tsx"),
      "utf-8",
    );
    const entryModal = readFileSync(
      resolve(ROOT, "src/components/finance/new-entry-modal.tsx"),
      "utf-8",
    );
    const pkgModal = readFileSync(
      resolve(ROOT, "src/components/finance/new-package-modal.tsx"),
      "utf-8",
    );
    const settingsPage = readFileSync(
      resolve(ROOT, "src/app/(dashboard)/configuracoes/page.tsx"),
      "utf-8",
    );
    const settingsTabs = readFileSync(
      resolve(ROOT, "src/components/settings-tabs.tsx"),
      "utf-8",
    );
    const backupPanel = readFileSync(
      resolve(ROOT, "src/components/backup-panel.tsx"),
      "utf-8",
    );

    expect(financeBoard).toContain("bg-editorial-atmosphere");
    expect(financeBoard).toContain("font-mono text-2xl");
    expect(financeBoard).toContain("dark:bg-emerald-950");
    expect(financeBoard).toContain("dark:bg-red-950");
    expect(entryModal).toContain("bg-editorial-atmosphere");
    expect(pkgModal).toContain("bg-editorial-atmosphere");

    expect(settingsPage).toContain("bg-editorial-atmosphere");
    expect(settingsTabs).toContain("RESOURCE_META");
    expect(settingsTabs).toContain("Trilha de Auditoria");
    expect(backupPanel).not.toMatch(/beta/i);
    expect(backupPanel).toContain("Checklist de Prontidão do Consultório");
    expect(backupPanel).toContain("dark:bg-amber-950");
  });

  it("delivers Etapa V8 M+Psi editorial PDF documents and completes v1.0 launch visual roadmap", () => {
    const prontuarioHtml = renderProntuarioPrintHtml({
      exportedAt: "2026-12-23T14:00:00.000Z",
      organizationName: "Consultório Editorial",
      psychologistName: "Dra. Sofia Lima",
      psychologistCrp: "06/123456",
      patient: {
        id: "11111111-1111-4111-8111-111111111111",
        fullName: "Paciente Exemplo",
        socialName: null,
        birthDate: "1992-05-10",
        lgpdConsentAt: "2026-12-01T10:00:00.000Z",
        lgpdConsentVersion: "1.0",
      },
      anamnesis: null,
      evolutions: [],
      excludedDraftCount: 0,
      privateNotesExcludedNotice: "Anotações Privadas excluídas.",
    });

    const receiptHtml = renderReceiptPrintHtml({
      receiptCode: "REC-00001234",
      issuedAt: "2026-12-23T14:00:00.000Z",
      organizationName: "Consultório Editorial",
      psychologistName: "Dra. Sofia Lima",
      psychologistCrp: "06/123456",
      psychologistCpfFormatted: "529.982.247-25",
      psychologistCnpj: null,
      payerName: "Paciente Exemplo",
      payerCpfFormatted: "111.444.777-35",
      beneficiaryName: "Paciente Exemplo",
      beneficiaryCpfFormatted: "111.444.777-35",
      payerDiffersFromBeneficiary: false,
      description: "Sessão de psicoterapia",
      amountCents: 20000,
      paidDate: "2026-12-23",
      paymentMethodLabel: "Pix",
    });

    const declHtml = renderAttendanceDeclarationPrintHtml({
      issuedAt: "2026-12-23T14:00:00.000Z",
      organizationName: "Consultório Editorial",
      psychologistName: "Dra. Sofia Lima",
      psychologistCrp: "06/123456",
      patientName: "Paciente Exemplo",
      patientSocialName: null,
      sessionDateKey: "2026-12-23",
      startTime: "15:00",
      endTime: "15:50",
      modality: "ONLINE",
    });

    for (const html of [prontuarioHtml, receiptHtml, declHtml]) {
      expect(html).toContain("<svg");
      expect(html).toContain("#DF9C6E");
      expect(html).toContain("#1f4e42");
      expect(html).toContain("#b86f49");
      expect(html).toContain("Mentalisty · Psicologia Clínica");
      expect(html).not.toMatch(/\bbeta\b/i);
    }

    const roadmap = readFileSync(
      resolve(ROOT, "docs/07-roadmap-identidade-visual.md"),
      "utf-8",
    );
    expect(roadmap).not.toContain("- [ ]");
    expect(roadmap).toContain("Etapa V8");
  });

  it("delivers v1.1 Fase 2 Modelos Clínicos visual editors in /configuracoes", () => {
    const settingsTabs = readFileSync(
      resolve(ROOT, "src/components/settings-tabs.tsx"),
      "utf-8",
    );
    const anamnesisEditor = readFileSync(
      resolve(
        ROOT,
        "src/components/templates/anamnesis-templates-editor.tsx",
      ),
      "utf-8",
    );
    const evolutionEditor = readFileSync(
      resolve(
        ROOT,
        "src/components/templates/evolution-templates-editor.tsx",
      ),
      "utf-8",
    );
    const fieldRenderer = readFileSync(
      resolve(ROOT, "src/components/templates/anamnesis-question-field.tsx"),
      "utf-8",
    );

    expect(settingsTabs).toContain("Modelos Clínicos");
    expect(settingsTabs).toContain("ClinicalTemplatesPanel");

    expect(anamnesisEditor).toContain("handleMoveQuestion");
    expect(anamnesisEditor).toContain("single_choice");
    expect(anamnesisEditor).toContain("Visão do paciente no celular");
    expect(anamnesisEditor).toContain("resetAnamnesisTemplatesToDefaults");

    expect(evolutionEditor).toContain("ClinicalFormattingToolbar");
    expect(evolutionEditor).toContain("ClinicalRichText");
    expect(evolutionEditor).toContain("FAVORITES");
    expect(evolutionEditor).toContain("resetEvolutionTemplatesToDefaults");

    expect(fieldRenderer).toContain("yes_no");
    expect(fieldRenderer).toContain("single_choice");
    expect(fieldRenderer).toContain("short_text");
  });

  it("delivers v1.1 Fase 3 clinical template selectors, 4-type intake rendering, and safe Prontuario template bar", () => {
    const patientTabs = readFileSync(
      resolve(ROOT, "src/components/patient-detail-tabs.tsx"),
      "utf-8",
    );
    const publicIntake = readFileSync(
      resolve(ROOT, "src/components/public-intake-form.tsx"),
      "utf-8",
    );
    const prontuario = readFileSync(
      resolve(ROOT, "src/components/clinical/prontuario-panel.tsx"),
      "utf-8",
    );
    const privateNotes = readFileSync(
      resolve(ROOT, "src/components/clinical/private-notes-panel.tsx"),
      "utf-8",
    );
    const v11Doc = readFileSync(
      resolve(ROOT, "docs/08-v1.1-modelos-clinicos.md"),
      "utf-8",
    );

    expect(patientTabs).toContain("selectedIntakeTemplateId");
    expect(patientTabs).toContain("selectedAnamnesisTemplateId");
    expect(patientTabs).toContain("AnamnesisQuestionField");

    expect(publicIntake).toContain("AnamnesisQuestionField");
    expect(publicIntake).toContain("missingRequiredQuestion");

    expect(prontuario).toContain("Usar modelo:");
    expect(prontuario).toContain("Anexar ao final");
    expect(prontuario).toContain("Substituir texto");
    expect(privateNotes).not.toContain("evolutionTemplates");

    expect(v11Doc).not.toContain("- [ ]");
  });
});
