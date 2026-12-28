import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function parseCssVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[match[1]] = match[2].toLowerCase();
  }
  return vars;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const rgb = [0, 2, 4].map((offset) => {
    const channel = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("v1.4 Fase 2 — Acessibilidade WCAG 2.1 AA, Teclado, Contraste & Atualização Legal", () => {
  it("enforces WCAG 2.1 AA (>= 4.5:1) contrast across Light Linen and Dark Deep Forest tokens", () => {
    const css = readFileSync(resolve(ROOT, "src/app/globals.css"), "utf-8");

    const lightMatch = css.match(/:root\s*\{([\s\S]*?)\}/);
    const darkMatch = css.match(/\.dark\s*\{([\s\S]*?)\}/);
    expect(lightMatch).toBeTruthy();
    expect(darkMatch).toBeTruthy();

    const themes = [
      { name: "light", vars: parseCssVars(lightMatch![1]) },
      { name: "dark", vars: parseCssVars(darkMatch![1]) },
    ];

    for (const { name, vars } of themes) {
      const pairs: Array<[string, string, string]> = [
        ["foreground on background", vars["--foreground"], vars["--background"]],
        ["foreground on surface", vars["--foreground"], vars["--surface"]],
        ["foreground on surface-muted", vars["--foreground"], vars["--surface-muted"]],
        ["muted-foreground on background", vars["--muted-foreground"], vars["--background"]],
        ["muted-foreground on surface", vars["--muted-foreground"], vars["--surface"]],
        ["muted-foreground on surface-muted", vars["--muted-foreground"], vars["--surface-muted"]],
        ["primary on background", vars["--primary"], vars["--background"]],
        ["primary on surface", vars["--primary"], vars["--surface"]],
        ["primary-foreground on primary", vars["--primary-foreground"], vars["--primary"]],
        ["accent-foreground on accent", vars["--accent-foreground"], vars["--accent"]],
        ["terracotta on background", vars["--terracotta"], vars["--background"]],
        ["terracotta on surface", vars["--terracotta"], vars["--surface"]],
        ["terracotta-button-foreground on terracotta", vars["--terracotta-button-foreground"], vars["--terracotta"]],
        ["terracotta-foreground on terracotta-soft", vars["--terracotta-foreground"], vars["--terracotta-soft"]],
        ["danger on background", vars["--danger"], vars["--background"]],
        ["danger on surface", vars["--danger"], vars["--surface"]],
        ["danger-foreground on danger", vars["--danger-foreground"], vars["--danger"]],
        ["warning on background", vars["--warning"], vars["--background"]],
        ["warning on surface", vars["--warning"], vars["--surface"]],
        ["success on background", vars["--success"], vars["--background"]],
        ["success on surface", vars["--success"], vars["--surface"]],
      ];

      for (const [label, fg, bg] of pairs) {
        expect(fg, `${name}: missing fg for ${label}`).toBeTruthy();
        expect(bg, `${name}: missing bg for ${label}`).toBeTruthy();
        const ratio = contrastRatio(fg, bg);
        expect(
          ratio,
          `${name} ${label} (${fg} on ${bg}) = ${ratio.toFixed(2)}:1 < 4.5:1`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }

    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("provides SkipToContentLink and focusable #main-content landmarks across public, auth, onboarding, and dashboard shells", () => {
    const primitives = readFileSync(
      resolve(ROOT, "src/components/ui/primitives.tsx"),
      "utf-8",
    );
    expect(primitives).toContain("SkipToContentLink");
    expect(primitives).toContain("Pular para o conteúdo principal");
    expect(primitives).toContain('role={isAlert ? "alert" : "status"}');
    expect(primitives).toContain("aria-live=");
    expect(primitives).toContain('aria-atomic="true"');

    const shellFiles = [
      "src/app/page.tsx",
      "src/components/dashboard-shell.tsx",
      "src/app/(auth)/layout.tsx",
      "src/app/onboarding/page.tsx",
      "src/app/(public)/privacidade/page.tsx",
      "src/app/(public)/termos/page.tsx",
      "src/app/(public)/anamnese/page.tsx",
      "src/app/(public)/contrato/page.tsx",
      "src/app/(public)/escala/page.tsx",
    ];

    for (const rel of shellFiles) {
      const src = readFileSync(resolve(ROOT, rel), "utf-8");
      expect(src, `${rel} missing SkipToContentLink`).toContain(
        "<SkipToContentLink",
      );
      expect(src, `${rel} missing #main-content`).toContain('id="main-content"');
      expect(src, `${rel} missing tabIndex={-1} on main`).toContain(
        "tabIndex={-1}",
      );
    }

    const busyFiles = [
      "src/app/(dashboard)/layout.tsx",
      "src/app/onboarding/page.tsx",
      "src/app/(public)/anamnese/page.tsx",
      "src/app/(public)/contrato/page.tsx",
      "src/app/(public)/escala/page.tsx",
    ];
    for (const rel of busyFiles) {
      const src = readFileSync(resolve(ROOT, rel), "utf-8");
      expect(src, `${rel} missing aria-busy="true"`).toContain(
        'aria-busy="true"',
      );
    }
  });

  it("wires universal Escape key closing, focus restoration, and aria-modal across all 6 dialogs and drawers", () => {
    const hookSrc = readFileSync(
      resolve(ROOT, "src/components/ui/use-dialog-a11y.ts"),
      "utf-8",
    );
    expect(hookSrc).toContain('event.key === "Escape"');
    expect(hookSrc).toContain("previousFocusRef");
    expect(hookSrc).toContain("container.focus()");

    const dialogFiles = [
      "src/components/agenda/session-drawer.tsx",
      "src/components/agenda/new-session-modal.tsx",
      "src/components/agenda/schedule-block-modal.tsx",
      "src/components/finance/new-entry-modal.tsx",
      "src/components/finance/new-package-modal.tsx",
      "src/components/finance/expense-modal.tsx",
    ];

    for (const rel of dialogFiles) {
      const src = readFileSync(resolve(ROOT, rel), "utf-8");
      expect(src, `${rel} missing useDialogAccessibility`).toContain(
        "useDialogAccessibility",
      );
      expect(src, `${rel} missing role="dialog"`).toContain('role="dialog"');
      expect(src, `${rel} missing aria-modal="true"`).toContain(
        'aria-modal="true"',
      );
      expect(src, `${rel} missing ref={dialogRef}`).toContain("ref={dialogRef}");
    }
  });

  it("unifies timeless institutional PDF footers and keeps /privacidade and /termos current with v1.3/v1.4 features", () => {
    const pdfGenerators = [
      "src/modules/clinical/print-prontuario.ts",
      "src/modules/clinical/print-cfp-documents.ts",
      "src/modules/contracts/print-contract.ts",
      "src/modules/finance/print-documents.ts",
    ];

    for (const rel of pdfGenerators) {
      const src = readFileSync(resolve(ROOT, rel), "utf-8");
      expect(src, `${rel} should use unified footer`).toContain(
        "Mentalisty · Psicologia Clínica",
      );
      expect(src, `${rel} still contains stale version in footer`).not.toMatch(
        /Mentalisty v1\.[0-3]/,
      );
    }

    const privacy = readFileSync(
      resolve(ROOT, "src/app/(public)/privacidade/page.tsx"),
      "utf-8",
    ).replace(/\s+/g, " ");
    const terms = readFileSync(
      resolve(ROOT, "src/app/(public)/termos/page.tsx"),
      "utf-8",
    ).replace(/\s+/g, " ");

    expect(privacy).not.toContain("Mentalisty v1.0");
    expect(privacy).toContain("Contrato Terapêutico Digital");
    expect(privacy).toContain("PHQ-9");
    expect(privacy).toContain("Service Worker");
    expect(privacy).toContain("LGPD-strict");

    expect(terms).not.toContain("Mentalisty v1.0");
    expect(terms).toContain("Contrato Terapêutico Digital");
    expect(terms).toContain("PHQ-9");
    expect(terms).toContain("SATEPSI");
    expect(terms).toContain("Livro-Caixa");
  });

  it("keeps public, auth, onboarding, patient link, and dashboard headers free of decorative icon/eyebrow badge pills", () => {
    const forbiddenByFile: Array<[string, string[]]> = [
      [
        "src/app/page.tsx",
        [
          "Gestão Clínica Completa para Psicólogos Autônomos",
          "Arquitetura Ética e Legal",
        ],
      ],
      ["src/app/(auth)/layout.tsx", ["Consultório Isolado · LGPD"]],
      ["src/app/(auth)/entrar/page.tsx", ["Acesso Profissional"]],
      ["src/app/(auth)/cadastro/page.tsx", ["Gratuito para começar"]],
      ["src/app/(auth)/esqueci-senha/page.tsx", ["Recuperação Segura"]],
      ["src/app/(auth)/redefinir-senha/page.tsx", ["<Badge"]],
      ["src/app/onboarding/page.tsx", ["Configuração inicial · ~2 min"]],
      ["src/app/(public)/privacidade/page.tsx", ["<Badge"]],
      ["src/app/(public)/termos/page.tsx", ["<Badge"]],
      ["src/app/(dashboard)/pacientes/novo/page.tsx", ["Cadastro rápido ou completo"]],
      ["src/app/(dashboard)/configuracoes/page.tsx", ["<Badge"]],
      ["src/app/(public)/anamnese/page.tsx", ["<Badge", "Sem precisar criar conta"]],
      ["src/app/(public)/contrato/page.tsx", ["<Badge", "Sem precisar criar conta"]],
      ["src/app/(public)/escala/page.tsx", ["<Badge", "Sem precisar criar conta"]],
      ["src/components/public-assessment-form.tsx", ["Respostas sigilosas · Apenas seu psicólogo"]],
      ["src/components/patient-form.tsx", ["Acesso restrito"]],
      ["src/components/workspace-form.tsx", ["Acesso restrito ao consultório"]],
      ["src/components/templates/clinical-templates-panel.tsx", ["snapshot CFP"]],
      ["src/components/security-panel.tsx", ['<Badge tone="sage">Firebase Spark</Badge>']],
      ["src/components/backup-panel.tsx", ["SHA-256 · JSON"]],
      ["src/components/patient-detail-tabs.tsx", ["Sigilo Clínico"]],
      ["src/app/(dashboard)/pacientes/page.tsx", ["<Badge tone=\"neutral\">5 anos</Badge>"]],
      ["src/components/finance/cashbook-panel.tsx", ["<Badge tone=\"sage\">Carnê-Leão</Badge>"]],
      ["src/components/clinical/prontuario-panel.tsx", ["<Badge tone=\"success\">CFP Res. nº 01/2009</Badge>"]],
      ["src/components/clinical/private-notes-panel.tsx", ["<Badge tone=\"warning\">Sigilo Exclusivo · Não Exportável</Badge>"]],
    ];

    for (const [rel, forbiddenSnippets] of forbiddenByFile) {
      const src = readFileSync(resolve(ROOT, rel), "utf-8");
      for (const snippet of forbiddenSnippets) {
        expect(src, `${rel} should not contain decorative pill "${snippet}"`).not.toContain(
          snippet,
        );
      }
    }
  });
});
