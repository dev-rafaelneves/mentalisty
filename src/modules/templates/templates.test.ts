import { describe, expect, it } from "vitest";
import {
  buildDefaultAnamnesisTemplates,
  buildDefaultEvolutionTemplates,
  formatYesNoAnswer,
  parseYesNoAnswer,
  resolveOrganizationAnamnesisTemplates,
} from "./presets";
import {
  anamnesisQuestionSchema,
  saveAnamnesisTemplatesSchema,
  saveEvolutionTemplatesSchema,
} from "./validators";

describe("v1.1 Fase 1 — Clinical Templates presets & validators", () => {
  it("provides curated anamnesis and evolution presets with valid schemas", () => {
    const anamnesisPresets = buildDefaultAnamnesisTemplates();
    const evolutionPresets = buildDefaultEvolutionTemplates();

    expect(anamnesisPresets).toHaveLength(3);
    expect(anamnesisPresets.filter((t) => t.isDefault)).toHaveLength(1);
    expect(saveAnamnesisTemplatesSchema.safeParse(anamnesisPresets).success).toBe(
      true,
    );

    expect(evolutionPresets).toHaveLength(6);
    expect(evolutionPresets.map((t) => t.approach)).toEqual([
      "SOAP",
      "TCC",
      "PSICANALISE",
      "FENOMENOLOGIA",
      "TRIAGEM",
      "ENCERRAMENTO",
    ]);
    expect(saveEvolutionTemplatesSchema.safeParse(evolutionPresets).success).toBe(
      true,
    );
  });

  it("enforces at least 2 options for single_choice anamnesis questions", () => {
    expect(
      anamnesisQuestionSchema.safeParse({
        id: "q_sleep",
        label: "Como está seu sono?",
        type: "single_choice",
        options: ["Apenas uma"],
      }).success,
    ).toBe(false);

    expect(
      anamnesisQuestionSchema.safeParse({
        id: "q_sleep",
        label: "Como está seu sono?",
        type: "single_choice",
        options: ["Bom", "Regular", "Ruim"],
      }).success,
    ).toBe(true);
  });

  it("serializes and parses yes_no answers cleanly including legacy free text", () => {
    expect(formatYesNoAnswer("Sim", "Fluoxetina 20mg")).toBe(
      "Sim — Fluoxetina 20mg",
    );
    expect(formatYesNoAnswer("Não", "")).toBe("Não");
    expect(formatYesNoAnswer("", "ignored")).toBe("");

    expect(parseYesNoAnswer("Sim — Fluoxetina 20mg")).toEqual({
      choice: "Sim",
      details: "Fluoxetina 20mg",
    });
    expect(parseYesNoAnswer("Não")).toEqual({
      choice: "Não",
      details: "",
    });
    expect(parseYesNoAnswer("Faço acompanhamento há 2 anos")).toEqual({
      choice: "Sim",
      details: "Faço acompanhamento há 2 anos",
    });
  });

  it("preserves custom legacy defaultAnamnesisSchema when migrating older orgs", () => {
    const resolved = resolveOrganizationAnamnesisTemplates({
      defaultAnamnesisSchema: [
        { id: "custom_1", label: "Pergunta legada personalizada", required: true },
      ],
      anamnesisTemplates: undefined,
    });

    expect(resolved[0].isDefault).toBe(true);
    expect(resolved[0].questions).toEqual([
      {
        id: "custom_1",
        label: "Pergunta legada personalizada",
        required: true,
        type: "long_text",
      },
    ]);
  });
});
