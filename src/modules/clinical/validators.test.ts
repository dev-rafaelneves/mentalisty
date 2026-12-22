import { describe, expect, it } from "vitest";
import { renderProntuarioPrintHtml } from "./print-prontuario";
import {
  createAddendumSchema,
  createEvolutionSchema,
  createPrivateNoteSchema,
  formatEvolutionDateBr,
  normalizeTags,
} from "./validators";

describe("Phase 3 — Clinical validators & HTML print sanitizer", () => {
  it("validates evolution, addendum, and private note schemas", () => {
    const patientId = "11111111-1111-4111-8111-111111111111";

    expect(
      createEvolutionSchema.safeParse({
        patientId,
        evolutionDate: "2026-06-15",
        recordType: "SESSION_EVOLUTION",
        title: "Sessão 1",
        content: "Paciente relatou melhora significativa do padrão de sono.",
      }).success,
    ).toBe(true);

    expect(
      createEvolutionSchema.safeParse({
        patientId,
        evolutionDate: "15/06/2026",
      }).success,
    ).toBe(false);

    expect(createAddendumSchema.safeParse({ content: "abc" }).success).toBe(
      false,
    );
    expect(
      createAddendumSchema.safeParse({
        content: "Retificação: encaminhamento para avaliação psiquiátrica.",
      }).success,
    ).toBe(true);

    expect(
      createPrivateNoteSchema.safeParse({
        patientId,
        noteDate: "2026-06-15",
        tags: ["Hipótese clínica", "Próxima sessão"],
        content: "Explorar dinâmica familiar na próxima sessão.",
      }).success,
    ).toBe(true);
  });

  it("normalizes and deduplicates tags case-insensitively and formats dates", () => {
    expect(
      normalizeTags([
        "  Hipótese clínica ",
        "hipótese clínica",
        "",
        "Fala literal",
        "Supervisão",
      ]),
    ).toEqual(["Hipótese clínica", "Fala literal", "Supervisão"]);

    expect(formatEvolutionDateBr("2026-06-15")).toBe("15/06/2026");
  });

  it("escapes HTML in printed Prontuário export to prevent XSS", () => {
    const html = renderProntuarioPrintHtml({
      exportedAt: "2026-06-15T15:00:00.000Z",
      organizationName: "Clínica <script>alert(1)</script>",
      psychologistName: "Dra. Ana",
      psychologistCrp: "06/123456",
      patient: {
        id: "11111111-1111-4111-8111-111111111111",
        fullName: "Paciente <img src=x onerror=alert(1)>",
        socialName: null,
        birthDate: "1995-03-10",
        lgpdConsentAt: "2026-06-01T10:00:00.000Z",
        lgpdConsentVersion: "1.0",
      },
      anamnesis: null,
      evolutions: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          organizationId: "org-1",
          patientId: "11111111-1111-4111-8111-111111111111",
          sessionId: null,
          authorUserId: "u-1",
          authorNameSnapshot: "Dra. Ana",
          authorCrpSnapshot: "06/123456",
          evolutionDate: "2026-06-15",
          recordType: "SESSION_EVOLUTION",
          title: "Evolução **segura**",
          procedures: "Escuta ativa",
          content: "Relatou **melhora** e <script>evil()</script>\n- Ponto 1",
          status: "FINALIZED",
          finalizedAt: "2026-06-15T14:50:00.000Z",
          contentSha256: "a".repeat(64),
          createdAt: "2026-06-15T14:00:00.000Z",
          updatedAt: "2026-06-15T14:50:00.000Z",
          addendums: [],
        },
      ],
      excludedDraftCount: 0,
      privateNotesExcludedNotice: "Anotações Privadas excluídas.",
    });

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<strong>melhora</strong>");
    expect(html).toContain("<li>Ponto 1</li>");
  });
});
