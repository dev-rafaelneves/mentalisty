import {
  DEFAULT_ANAMNESIS_SCHEMA,
  type AnamnesisAudience,
  type AnamnesisQuestionItem,
  type AnamnesisQuestionType,
  type AnamnesisTemplateDoc,
  type EvolutionApproach,
  type EvolutionTemplateDoc,
  type OrganizationSettingsDoc,
} from "@/lib/firebase/types";

export const ANAMNESIS_AUDIENCE_META: Record<
  AnamnesisAudience,
  { label: string; shortLabel: string }
> = {
  ADULT: { label: "Adulto", shortLabel: "Adulto" },
  CHILD_TEEN: {
    label: "Infantil / Adolescente",
    shortLabel: "Infantil / Teen",
  },
  COUPLE: { label: "Casal", shortLabel: "Casal" },
  CUSTOM: { label: "Personalizado", shortLabel: "Personalizado" },
};

export const ANAMNESIS_QUESTION_TYPE_META: Record<
  AnamnesisQuestionType,
  { label: string; description: string }
> = {
  long_text: {
    label: "Texto longo",
    description: "Parágrafo aberto para relatos mais detalhados",
  },
  short_text: {
    label: "Texto curto",
    description: "Resposta direta em uma linha (ex.: profissão, escola)",
  },
  yes_no: {
    label: "Sim / Não",
    description: "Escolha Sim ou Não com campo opcional para detalhes",
  },
  single_choice: {
    label: "Escolha única",
    description: "Paciente escolhe uma entre opções pré-definidas",
  },
};

export const EVOLUTION_APPROACH_META: Record<
  EvolutionApproach,
  { label: string; shortLabel: string }
> = {
  SOAP: { label: "SOAP (Objetivo CFP)", shortLabel: "SOAP" },
  TCC: { label: "TCC (Cognitivo-Comportamental)", shortLabel: "TCC" },
  PSICANALISE: { label: "Psicanálise / Psicodinâmica", shortLabel: "Psicanálise" },
  FENOMENOLOGIA: {
    label: "Fenomenologia / Humanista",
    shortLabel: "Humanista",
  },
  TRIAGEM: { label: "Triagem / Avaliação Inicial", shortLabel: "Triagem" },
  ENCERRAMENTO: { label: "Encerramento / Alta", shortLabel: "Encerramento" },
  CUSTOM: { label: "Personalizado", shortLabel: "Personalizado" },
};

const PRESET_EPOCH = "2026-01-01T00:00:00.000Z";

export function buildDefaultAnamnesisTemplates(
  nowIso: string = PRESET_EPOCH,
): AnamnesisTemplateDoc[] {
  return [
    {
      id: "tpl_adult_default",
      name: "Anamnese Adulto (Padrão)",
      audience: "ADULT",
      description:
        "Roteiro objetivo para acolhimento inicial de pacientes adultos.",
      isDefault: true,
      updatedAt: nowIso,
      questions: [
        {
          id: "main_complaint",
          label: "O que motivou a busca pela psicoterapia neste momento?",
          type: "long_text",
          placeholder:
            "Conte com suas palavras o que tem trazido desconforto ou o que gostaria de trabalhar...",
          required: true,
        },
        {
          id: "previous_therapy",
          label:
            "Já realizou acompanhamento psicológico ou psiquiátrico anteriormente?",
          type: "yes_no",
          placeholder: "Se sim, conte brevemente quando e como foi a experiência",
          required: false,
        },
        {
          id: "medications",
          label: "Faz uso contínuo de alguma medicação?",
          type: "yes_no",
          placeholder: "Se sim, informe quais medicações e há quanto tempo",
          required: false,
        },
        {
          id: "sleep_routine",
          label: "Como você avalia seu sono e nível de energia ultimamente?",
          type: "single_choice",
          options: [
            "Bom e regular",
            "Oscila ao longo da semana",
            "Dificuldade frequente / cansaço constante",
          ],
          required: false,
        },
        {
          id: "expectations",
          label: "Quais são suas expectativas em relação ao processo terapêutico?",
          type: "long_text",
          placeholder:
            "O que gostaria de alcançar ou compreender melhor com os atendimentos?",
          required: false,
        },
      ],
    },
    {
      id: "tpl_child_teen",
      name: "Anamnese Infantil / Adolescente",
      audience: "CHILD_TEEN",
      description:
        "Para preenchimento pelos pais ou responsáveis antes da entrevista inicial.",
      isDefault: false,
      updatedAt: nowIso,
      questions: [
        {
          id: "guardian_relation",
          label: "Quem está preenchendo este formulário e qual o parentesco?",
          type: "short_text",
          placeholder: "Ex.: Mãe, Pai, Responsável legal",
          required: true,
        },
        {
          id: "child_main_complaint",
          label:
            "Quais comportamentos, sentimentos ou dificuldades motivaram a busca por atendimento?",
          type: "long_text",
          placeholder:
            "Descreva desde quando observaram esses sinais e em quais ambientes aparecem...",
          required: true,
        },
        {
          id: "school_context",
          label: "Como está a adaptação escolar, aprendizagem e convivência com colegas?",
          type: "long_text",
          placeholder: "Série atual, rendimento, relatos da escola...",
          required: false,
        },
        {
          id: "development_health",
          label:
            "Há histórico de acompanhamentos (fonoaudiologia, neuropediatria, psiquiatria) ou uso de medicação?",
          type: "yes_no",
          placeholder: "Se sim, informe especialidades, diagnósticos prévios ou medicações",
          required: false,
        },
        {
          id: "family_routine",
          label: "Quem mora com a criança/adolescente e como é a rotina em casa?",
          type: "long_text",
          placeholder: "Dinâmica familiar, sono, telas, atividades de lazer...",
          required: false,
        },
      ],
    },
    {
      id: "tpl_couple",
      name: "Anamnese de Casal",
      audience: "COUPLE",
      description:
        "Levantamento inicial para terapia de casal com foco em demanda e comunicação.",
      isDefault: false,
      updatedAt: nowIso,
      questions: [
        {
          id: "relationship_duration",
          label: "Há quanto tempo vocês estão juntos e qual a configuração atual?",
          type: "short_text",
          placeholder: "Ex.: 4 anos, moram juntos, sem filhos",
          required: true,
        },
        {
          id: "couple_main_complaint",
          label:
            "O que motivou a busca pela terapia de casal neste momento?",
          type: "long_text",
          placeholder:
            "Principais desafios atuais, episódios recentes ou temas recorrentes...",
          required: true,
        },
        {
          id: "couple_communication",
          label: "Como costumam lidar com desacordos ou conflitos no dia a dia?",
          type: "single_choice",
          options: [
            "Conversamos e chegamos a acordos na maioria das vezes",
            "Evitamos falar sobre o assunto para não brigar",
            "Discussões intensas com dificuldade de resolução",
            "Oscila muito dependendo do tema",
          ],
          required: false,
        },
        {
          id: "couple_previous_therapy",
          label: "Algum dos dois (ou o casal) já fez psicoterapia antes?",
          type: "yes_no",
          placeholder: "Se sim, conte brevemente",
          required: false,
        },
        {
          id: "couple_goals",
          label: "O que esperam construir ou transformar com o processo terapêutico?",
          type: "long_text",
          placeholder: "Objetivos individuais e compartilhados para a relação...",
          required: false,
        },
      ],
    },
  ];
}

export function buildDefaultEvolutionTemplates(
  nowIso: string = PRESET_EPOCH,
): EvolutionTemplateDoc[] {
  return [
    {
      id: "evo_soap",
      name: "SOAP (Objetivo CFP)",
      approach: "SOAP",
      description:
        "Estrutura sucinta e objetiva: Subjetivo, Objetivo, Avaliação e Plano.",
      defaultRecordType: "SESSION_EVOLUTION",
      defaultProcedures: "Escuta clínica qualificada, manejo verbal e planejamento terapêutico",
      isFavorite: true,
      updatedAt: nowIso,
      contentTemplate: `## Subjetivo (Relato do paciente)
- Principais demandas e acontecimentos trazidos na sessão:

## Objetivo (Observação clínica)
- Estado emocional observado, postura, discurso e engajamento:

## Avaliação (Síntese técnica)
- Evolução em relação aos objetivos terapêuticos:

## Plano (Encaminhamentos)
- Foco para as próximas sessões e combinações:`,
    },
    {
      id: "evo_tcc",
      name: "TCC — Terapia Cognitivo-Comportamental",
      approach: "TCC",
      description:
        "Foco em pauta da sessão, pensamentos automáticos, reestruturação e plano de ação.",
      defaultRecordType: "SESSION_EVOLUTION",
      defaultProcedures:
        "Psicoeducação, registro de pensamentos automáticos e reestruturação cognitiva",
      isFavorite: true,
      updatedAt: nowIso,
      contentTemplate: `## Verificação de humor e revisão da semana
- Estado de humor e revisão do plano de ação anterior:

## Pauta trabalhada na sessão
- Situações-gatilho, pensamentos automáticos e crenças identificadas:

## Intervenções cognitivas e comportamentais
- Técnicas aplicadas e respostas observadas:

## Plano de ação entre sessões
- Exercícios ou experimentos comportamentais acordados:`,
    },
    {
      id: "evo_psicanalise",
      name: "Psicanálise / Psicodinâmica",
      approach: "PSICANALISE",
      description:
        "Registro sucinto dos significantes, conflitos emergentes e intervenções analíticas.",
      defaultRecordType: "SESSION_EVOLUTION",
      defaultProcedures:
        "Escuta analítica, atenção flutuante, pontuações e manejo transferencial",
      isFavorite: false,
      updatedAt: nowIso,
      contentTemplate: `## Temas e associações emergentes
- Conteúdos trazidos na associação livre e repetições observadas:

## Intervenções e manejos realizados
- Pontuações, escansões ou elaborações trabalhadas em sessão:

## Impressão clínica e continuidade
- Efeitos observados e direção do tratamento:`,
    },
    {
      id: "evo_fenomenologia",
      name: "Fenomenologia / Humanista",
      approach: "FENOMENOLOGIA",
      description:
        "Síntese da experiência vivida, sentidos emergentes e recursos do cliente.",
      defaultRecordType: "SESSION_EVOLUTION",
      defaultProcedures:
        "Escuta empática, clarificação fenomenológica e facilitação de elaboração",
      isFavorite: false,
      updatedAt: nowIso,
      contentTemplate: `## Experiência vivida trazida na sessão
- Fenômenos, sentimentos e significados relatados:

## Intervenções e exploração de sentidos
- Reflexões facilitadas e recursos internos mobilizados:

## Síntese do encontro
- Percepção de movimento no processo terapêutico:`,
    },
    {
      id: "evo_triagem",
      name: "Sessão de Triagem / Avaliação Inicial",
      approach: "TRIAGEM",
      description:
        "Primeiro encontro para acolhimento, levantamento de demanda e contrato terapêutico.",
      defaultRecordType: "INITIAL_EVALUATION",
      defaultProcedures:
        "Entrevista clínica inicial, anamnese, avaliação de demanda e contrato terapêutico",
      isFavorite: false,
      updatedAt: nowIso,
      contentTemplate: `## Demanda inicial e contexto atual
- Queixa principal, tempo de evolução e impactos na rotina:

## Histórico relevante e rede de apoio
- Acompanhamentos prévios, saúde geral e suportes disponíveis:

## Contrato terapêutico e encaminhamentos
- Frequência acordada, objetivos iniciais e plano de acompanhamento:`,
    },
    {
      id: "evo_encerramento",
      name: "Sessão de Encerramento / Alta",
      approach: "ENCERRAMENTO",
      description:
        "Registro conclusivo do processo terapêutico, metas alcançadas e orientações finais.",
      defaultRecordType: "DISCHARGE_SUMMARY",
      defaultProcedures:
        "Devolutiva de encerramento, revisão de ganhos terapêuticos e prevenção de recaída",
      isFavorite: false,
      updatedAt: nowIso,
      contentTemplate: `## Motivo do encerramento
- Alta acordada, término de ciclo ou encaminhamento:

## Síntese da evolução e objetivos alcançados
- Principais avanços observados ao longo do acompanhamento:

## Orientações e recomendações finais
- Estratégias de manutenção e orientações de retorno caso necessário:`,
    },
  ];
}

/**
 * Resolves the organization's anamnesis templates safely.
 * - If the org already has `anamnesisTemplates`, returns them (ensuring 1 default).
 * - Otherwise seeds from defaults, preserving any custom `defaultAnamnesisSchema`
 *   the psychologist might already have stored in Firestore.
 */
export function resolveOrganizationAnamnesisTemplates(
  settings?: Pick<
    OrganizationSettingsDoc,
    "anamnesisTemplates" | "defaultAnamnesisSchema"
  > | null,
): AnamnesisTemplateDoc[] {
  const stored = settings?.anamnesisTemplates;
  if (Array.isArray(stored) && stored.length > 0) {
    const hasDefault = stored.some((t) => t.isDefault);
    return stored.map((t, idx) => ({
      ...t,
      isDefault: hasDefault ? Boolean(t.isDefault) : idx === 0,
      questions: t.questions.map((q) => ({
        ...q,
        type: q.type ?? "long_text",
      })),
    }));
  }

  const defaults = buildDefaultAnamnesisTemplates();
  const legacySchema = settings?.defaultAnamnesisSchema;
  if (
    Array.isArray(legacySchema) &&
    legacySchema.length > 0 &&
    !isIdenticalLegacySchema(legacySchema, DEFAULT_ANAMNESIS_SCHEMA)
  ) {
    defaults[0] = {
      ...defaults[0],
      questions: legacySchema.map((q) => ({
        ...q,
        type: q.type ?? "long_text",
      })),
    };
  }
  return defaults;
}

function isIdenticalLegacySchema(
  a: AnamnesisQuestionItem[],
  b: AnamnesisQuestionItem[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (item, i) => item.id === b[i].id && item.label === b[i].label,
  );
}

export function resolveOrganizationEvolutionTemplates(
  settings?: Pick<OrganizationSettingsDoc, "evolutionTemplates"> | null,
): EvolutionTemplateDoc[] {
  const stored = settings?.evolutionTemplates;
  if (Array.isArray(stored) && stored.length > 0) {
    return stored;
  }
  return buildDefaultEvolutionTemplates();
}

export function pickDefaultAnamnesisTemplate(
  templates: AnamnesisTemplateDoc[],
): AnamnesisTemplateDoc {
  return (
    templates.find((t) => t.isDefault) ??
    templates[0] ??
    buildDefaultAnamnesisTemplates()[0]
  );
}

export function findAnamnesisTemplateById(
  templates: AnamnesisTemplateDoc[],
  templateId?: string | null,
): AnamnesisTemplateDoc {
  if (templateId) {
    const found = templates.find((t) => t.id === templateId);
    if (found) return found;
  }
  return pickDefaultAnamnesisTemplate(templates);
}

// =============================================================================
// Yes/No Answer Helpers (clean human-readable storage in Record<string, string>)
// =============================================================================

export function formatYesNoAnswer(
  choice: "Sim" | "Não" | "",
  details?: string,
): string {
  if (!choice) return "";
  const trimmed = details?.trim() ?? "";
  return trimmed ? `${choice} — ${trimmed}` : choice;
}

export function parseYesNoAnswer(raw?: string | null): {
  choice: "Sim" | "Não" | "";
  details: string;
} {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return { choice: "", details: "" };

  const match = /^(Sim|N[aã]o)(?:\s*[—\-:]\s*(.*))?$/is.exec(trimmed);
  if (!match) {
    // Legacy free-text answer on a yes_no question: preserve text in details
    return { choice: "Sim", details: trimmed };
  }
  const normalizedChoice = match[1].toLowerCase().startsWith("s")
    ? ("Sim" as const)
    : ("Não" as const);
  return {
    choice: normalizedChoice,
    details: (match[2] ?? "").trim(),
  };
}
