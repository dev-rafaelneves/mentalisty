import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { escapeCsvCell, isValidHttpsUrl, toSafeHttpsUrl } from "./security";
import { onboardingSchema } from "./validators";
import { patientFormSchema } from "@/modules/patients/validators";
import { createSessionSchema } from "@/modules/scheduling/validators";

const ROOT = process.cwd();

describe("v1.5 Fase 1 — Security Hardening (CSV Formula Injection, HTTPS-Only Telehealth, CSP/HSTS & Rules)", () => {
  it("neutralizes OWASP CSV formula injection payloads while preserving legitimate negative numbers", () => {
    expect(escapeCsvCell('=HYPERLINK("https://evil.example","Click")')).toBe(
      `"'=HYPERLINK(""https://evil.example"",""Click"")"`,
    );
    expect(escapeCsvCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(escapeCsvCell("-2+3+cmd|' /C calc'!A0")).toBe(
      "'-2+3+cmd|' /C calc'!A0",
    );
    expect(escapeCsvCell("@SUM(1+1)*cmd")).toBe("'@SUM(1+1)*cmd");
    expect(escapeCsvCell("  =1+1")).toBe("'  =1+1");
    expect(escapeCsvCell("\t=1+1")).toBe("'\t=1+1");

    // Legitimate negative pt-BR currency & normal text remain intact
    expect(escapeCsvCell("-150,00")).toBe("-150,00");
    expect(escapeCsvCell("150,00")).toBe("150,00");
    expect(escapeCsvCell("Aluguel; Sala 102")).toBe('"Aluguel; Sala 102"');
  });

  it("strictly enforces HTTPS-only URLs for telehealth (CFP Res. nº 09/2024) and rejects javascript:/http:/data:", () => {
    expect(isValidHttpsUrl("https://meet.google.com/abc-defg-hij")).toBe(true);
    expect(isValidHttpsUrl("http://meet.google.com/abc-defg-hij")).toBe(false);
    expect(isValidHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpsUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false,
    );

    expect(toSafeHttpsUrl("https://meet.google.com/sala-1")).toBe(
      "https://meet.google.com/sala-1",
    );
    expect(toSafeHttpsUrl("http://insecure.example/sala")).toBeNull();
    expect(toSafeHttpsUrl("javascript:alert(document.cookie)")).toBeNull();
    expect(toSafeHttpsUrl(null)).toBeNull();

    // Schema enforcement across onboarding, patients, and scheduling
    const badOnboarding = onboardingSchema.safeParse({
      organizationName: "Consultório Teste",
      crpNumber: "06/123456",
      phoneWhatsapp: "11999999999",
      defaultSessionDurationMin: 50,
      defaultSessionPriceBrl: "150,00",
      defaultTelehealthUrl: "http://meet.google.com/inseguro",
      whatsappReminderTemplate: "Olá {paciente}, lembrete da sessão.",
      whatsappBillingTemplate: "Olá {paciente}, cobrança via Pix.",
    });
    expect(badOnboarding.success).toBe(false);

    const badPatient = patientFormSchema.safeParse({
      fullName: "Paciente Teste",
      telehealthUrl: "javascript:alert(1)",
    });
    expect(badPatient.success).toBe(false);

    const badSession = createSessionSchema.safeParse({
      patientId: "11111111-1111-4111-8111-111111111111",
      date: "2026-12-28",
      startTime: "10:00",
      durationMin: 50,
      modality: "ONLINE",
      telehealthUrl: "http://zoom.us/j/12345",
      priceBrl: "180,00",
      recurrence: "NONE",
    });
    expect(badSession.success).toBe(false);
  });

  it("uses shared escapeCsvCell in both Receita Saúde and Annual Report CSV exporters and toSafeHttpsUrl in telehealth links", () => {
    const financeService = readFileSync(
      resolve(ROOT, "src/modules/finance/service.ts"),
      "utf-8",
    );
    const expensesService = readFileSync(
      resolve(ROOT, "src/modules/finance/expenses.ts"),
      "utf-8",
    );
    const painel = readFileSync(
      resolve(ROOT, "src/app/(dashboard)/painel/page.tsx"),
      "utf-8",
    );
    const drawer = readFileSync(
      resolve(ROOT, "src/components/agenda/session-drawer.tsx"),
      "utf-8",
    );

    expect(financeService).toContain('import { escapeCsvCell } from "@/lib/security"');
    expect(expensesService).toContain('import { escapeCsvCell } from "@/lib/security"');
    expect(painel).toContain("toSafeHttpsUrl");
    expect(drawer).toContain("toSafeHttpsUrl");
  });
});
