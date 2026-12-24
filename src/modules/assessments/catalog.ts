import type {
  AssessmentSeverityTone,
  AssessmentSubscaleScore,
  ClinicalScaleCode,
} from "@/lib/firebase/types";

export interface ClinicalScaleOption {
  value: number;
  label: string;
}

export interface ClinicalScaleQuestion {
  id: string;
  number: number;
  text: string;
  subscale?: "depression" | "anxiety" | "stress";
  isRiskItem?: boolean;
}

export interface ClinicalScaleDefinition {
  code: ClinicalScaleCode;
  name: string;
  shortName: string;
  subtitle: string;
  referencePeriod: string;
  instruction: string;
  maxScore: number;
  options: ClinicalScaleOption[];
  questions: ClinicalScaleQuestion[];
  ethicalNotice: string;
}

const PHQ_GAD_OPTIONS: ClinicalScaleOption[] = [
  { value: 0, label: "Nenhuma vez" },
  { value: 1, label: "Vários dias" },
  { value: 2, label: "Mais da metade dos dias" },
  { value: 3, label: "Quase todos os dias" },
];

const DASS_OPTIONS: ClinicalScaleOption[] = [
  { value: 0, label: "Não se aplicou de maneira alguma" },
  { value: 1, label: "Aplicou-se em algum grau ou por pouco tempo" },
  { value: 2, label: "Aplicou-se em grau considerável ou por boa parte do tempo" },
  { value: 3, label: "Aplicou-se muito ou na maioria do tempo" },
];

export const ETHICAL_SCREENING_DISCLAIMER =
  "Instrumento de rastreio e acompanhamento longitudinal (domínio público / não restrito SATEPSI). A pontuação apoia o monitoramento clínico e não substitui avaliação diagnóstica psicológica ou médica.";

export const CLINICAL_SCALES_CATALOG: Record<
  ClinicalScaleCode,
  ClinicalScaleDefinition
> = {
  PHQ9: {
    code: "PHQ9",
    name: "PHQ-9 — Questionário de Saúde do Paciente",
    shortName: "PHQ-9",
    subtitle: "Rastreio e acompanhamento longitudinal de sintomas depressivos (0–27)",
    referencePeriod: "Nas últimas 2 semanas",
    instruction:
      "Nas últimas 2 semanas, com que frequência você tem sido incomodado(a) por qualquer um dos problemas abaixo?",
    maxScore: 27,
    options: PHQ_GAD_OPTIONS,
    ethicalNotice: ETHICAL_SCREENING_DISCLAIMER,
    questions: [
      {
        id: "q1",
        number: 1,
        text: "Pouco interesse ou pouco prazer em fazer as coisas",
      },
      {
        id: "q2",
        number: 2,
        text: "Se sentir para baixo, deprimido(a) ou sem perspectiva",
      },
      {
        id: "q3",
        number: 3,
        text: "Dificuldade para pegar no sono ou permanecer dormindo, ou dormir demais",
      },
      {
        id: "q4",
        number: 4,
        text: "Se sentir cansado(a) ou com pouca energia",
      },
      {
        id: "q5",
        number: 5,
        text: "Falta de apetite ou comendo demais",
      },
      {
        id: "q6",
        number: 6,
        text: "Se sentir mal consigo mesmo(a) — ou achar que é um fracasso ou que decepcionou sua família ou a si mesmo(a)",
      },
      {
        id: "q7",
        number: 7,
        text: "Dificuldade para se concentrar nas coisas, como ler ou assistir televisão",
      },
      {
        id: "q8",
        number: 8,
        text: "Lentidão para se movimentar ou falar (a ponto de outras pessoas perceberem), ou o oposto: estar tão agitado(a) ou inquieto(a) que você fica andando de um lado para o outro muito mais do que de costume",
      },
      {
        id: "q9",
        number: 9,
        text: "Pensar em se ferir de alguma maneira ou que seria melhor estar morto(a)",
        isRiskItem: true,
      },
    ],
  },

  GAD7: {
    code: "GAD7",
    name: "GAD-7 — Escala de Ansiedade Generalizada",
    shortName: "GAD-7",
    subtitle: "Rastreio e acompanhamento longitudinal de sintomas ansiosos (0–21)",
    referencePeriod: "Nas últimas 2 semanas",
    instruction:
      "Nas últimas 2 semanas, com que frequência você tem sido incomodado(a) pelos problemas abaixo?",
    maxScore: 21,
    options: PHQ_GAD_OPTIONS,
    ethicalNotice: ETHICAL_SCREENING_DISCLAIMER,
    questions: [
      {
        id: "q1",
        number: 1,
        text: "Sentir-se nervoso(a), ansioso(a) ou muito tenso(a)",
      },
      {
        id: "q2",
        number: 2,
        text: "Não ser capaz de impedir ou de controlar as preocupações",
      },
      {
        id: "q3",
        number: 3,
        text: "Preocupar-se muito com diversas coisas",
      },
      {
        id: "q4",
        number: 4,
        text: "Dificuldade para relaxar",
      },
      {
        id: "q5",
        number: 5,
        text: "Ficar tão agitado(a) que se torna difícil permanecer sentado(a)",
      },
      {
        id: "q6",
        number: 6,
        text: "Ficar facilmente aborrecido(a) ou irritado(a)",
      },
      {
        id: "q7",
        number: 7,
        text: "Sentir medo como se algo horrível fosse acontecer",
      },
    ],
  },

  DASS21: {
    code: "DASS21",
    name: "DASS-21 — Escala de Depressão, Ansiedade e Estresse",
    shortName: "DASS-21",
    subtitle:
      "Três subescalas independentes (Depressão, Ansiedade e Estresse · 0–42 cada)",
    referencePeriod: "Na última semana",
    instruction:
      "Leia cada afirmação e escolha a opção que indica quanto ela se aplicou a você durante a última semana.",
    maxScore: 126,
    options: DASS_OPTIONS,
    ethicalNotice: ETHICAL_SCREENING_DISCLAIMER,
    questions: [
      {
        id: "q1",
        number: 1,
        subscale: "stress",
        text: "Achei difícil me acalmar",
      },
      {
        id: "q2",
        number: 2,
        subscale: "anxiety",
        text: "Senti minha boca seca",
      },
      {
        id: "q3",
        number: 3,
        subscale: "depression",
        text: "Não consegui vivenciar nenhum sentimento positivo",
      },
      {
        id: "q4",
        number: 4,
        subscale: "anxiety",
        text: "Tive dificuldade em respirar em alguns momentos (respiração ofegante ou falta de ar sem esforço físico)",
      },
      {
        id: "q5",
        number: 5,
        subscale: "depression",
        text: "Achei difícil ter iniciativa para fazer as coisas",
      },
      {
        id: "q6",
        number: 6,
        subscale: "stress",
        text: "Tive a tendência de reagir de forma exagerada às situações",
      },
      {
        id: "q7",
        number: 7,
        subscale: "anxiety",
        text: "Senti tremores (por exemplo, nas mãos)",
      },
      {
        id: "q8",
        number: 8,
        subscale: "stress",
        text: "Senti que estava sempre nervoso(a) ou consumindo muita energia nervosa",
      },
      {
        id: "q9",
        number: 9,
        subscale: "anxiety",
        text: "Preocupei-me com situações em que eu pudesse entrar em pânico e parecer ridículo(a)",
      },
      {
        id: "q10",
        number: 10,
        subscale: "depression",
        text: "Senti que não tinha nada a desejar ou esperar do futuro",
      },
      {
        id: "q11",
        number: 11,
        subscale: "stress",
        text: "Senti-me agitado(a)",
      },
      {
        id: "q12",
        number: 12,
        subscale: "stress",
        text: "Achei difícil relaxar",
      },
      {
        id: "q13",
        number: 13,
        subscale: "depression",
        text: "Senti-me depressivo(a) e sem ânimo",
      },
      {
        id: "q14",
        number: 14,
        subscale: "stress",
        text: "Fui intolerante com coisas que me impediam de continuar o que estava fazendo",
      },
      {
        id: "q15",
        number: 15,
        subscale: "anxiety",
        text: "Senti que ia entrar em pânico",
      },
      {
        id: "q16",
        number: 16,
        subscale: "depression",
        text: "Não consegui me entusiasmar com nada",
      },
      {
        id: "q17",
        number: 17,
        subscale: "depression",
        text: "Senti que não tinha valor como pessoa",
      },
      {
        id: "q18",
        number: 18,
        subscale: "stress",
        text: "Senti que estava um pouco emotivo(a) ou sensível demais",
      },
      {
        id: "q19",
        number: 19,
        subscale: "anxiety",
        text: "Sabia que meu coração estava alterado mesmo sem ter feito esforço físico (batimentos acelerados ou falhando)",
      },
      {
        id: "q20",
        number: 20,
        subscale: "anxiety",
        text: "Senti medo sem motivo",
      },
      {
        id: "q21",
        number: 21,
        subscale: "depression",
        text: "Senti que a vida não tinha sentido",
      },
    ],
  },
};

export const CLINICAL_SCALE_CODES: ClinicalScaleCode[] = [
  "PHQ9",
  "GAD7",
  "DASS21",
];

export interface ScoredClinicalScale {
  totalScore: number;
  maxScore: number;
  severityLabel: string;
  severityTone: AssessmentSeverityTone;
  subscales: AssessmentSubscaleScore[];
  riskAlertTriggered: boolean;
  riskAlertNote: string | null;
}

function classifyPhq9(score: number): {
  label: string;
  tone: AssessmentSeverityTone;
} {
  if (score <= 4) return { label: "Mínima / Ausente", tone: "success" };
  if (score <= 9) return { label: "Leve", tone: "warning" };
  if (score <= 14) return { label: "Moderada", tone: "warning" };
  if (score <= 19) return { label: "Moderadamente Grave", tone: "danger" };
  return { label: "Grave", tone: "danger" };
}

function classifyGad7(score: number): {
  label: string;
  tone: AssessmentSeverityTone;
} {
  if (score <= 4) return { label: "Mínima", tone: "success" };
  if (score <= 9) return { label: "Leve", tone: "warning" };
  if (score <= 14) return { label: "Moderada", tone: "warning" };
  return { label: "Grave", tone: "danger" };
}

function classifyDassDepression(score: number): {
  label: string;
  tone: AssessmentSeverityTone;
} {
  if (score <= 9) return { label: "Normal", tone: "success" };
  if (score <= 13) return { label: "Leve", tone: "warning" };
  if (score <= 20) return { label: "Moderada", tone: "warning" };
  if (score <= 27) return { label: "Severa", tone: "danger" };
  return { label: "Extremamente Severa", tone: "danger" };
}

function classifyDassAnxiety(score: number): {
  label: string;
  tone: AssessmentSeverityTone;
} {
  if (score <= 7) return { label: "Normal", tone: "success" };
  if (score <= 9) return { label: "Leve", tone: "warning" };
  if (score <= 14) return { label: "Moderada", tone: "warning" };
  if (score <= 19) return { label: "Severa", tone: "danger" };
  return { label: "Extremamente Severa", tone: "danger" };
}

function classifyDassStress(score: number): {
  label: string;
  tone: AssessmentSeverityTone;
} {
  if (score <= 14) return { label: "Normal", tone: "success" };
  if (score <= 18) return { label: "Leve", tone: "warning" };
  if (score <= 25) return { label: "Moderado", tone: "warning" };
  if (score <= 33) return { label: "Severo", tone: "danger" };
  return { label: "Extremamente Severo", tone: "danger" };
}

export function scoreClinicalScale(
  scaleCode: ClinicalScaleCode,
  answers: Record<string, number>,
): ScoredClinicalScale {
  const def = CLINICAL_SCALES_CATALOG[scaleCode];

  for (const q of def.questions) {
    const v = answers[q.id];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 3) {
      throw new Error(
        `Responda o item ${q.number} da escala ${def.shortName} com um valor válido (0 a 3).`,
      );
    }
  }

  if (scaleCode === "PHQ9") {
    const totalScore = def.questions.reduce(
      (sum, q) => sum + (answers[q.id] ?? 0),
      0,
    );
    const band = classifyPhq9(totalScore);
    const q9Value = answers.q9 ?? 0;
    const riskAlertTriggered = q9Value > 0;
    return {
      totalScore,
      maxScore: def.maxScore,
      severityLabel: band.label,
      severityTone: band.tone,
      subscales: [],
      riskAlertTriggered,
      riskAlertNote: riskAlertTriggered
        ? `Atenção clínica (Item 9 do PHQ-9 = ${q9Value}/3): paciente indicou pensamentos de morte ou autoagressão nas últimas 2 semanas. Recomenda-se avaliação clínica direta de risco e manejo protetivo.`
        : null,
    };
  }

  if (scaleCode === "GAD7") {
    const totalScore = def.questions.reduce(
      (sum, q) => sum + (answers[q.id] ?? 0),
      0,
    );
    const band = classifyGad7(totalScore);
    return {
      totalScore,
      maxScore: def.maxScore,
      severityLabel: band.label,
      severityTone: band.tone,
      subscales: [],
      riskAlertTriggered: false,
      riskAlertNote: null,
    };
  }

  // DASS-21: each subscale sum is multiplied by 2 (Lovibond & Lovibond official scoring)
  let depRaw = 0;
  let anxRaw = 0;
  let strRaw = 0;

  for (const q of def.questions) {
    const v = answers[q.id] ?? 0;
    if (q.subscale === "depression") depRaw += v;
    else if (q.subscale === "anxiety") anxRaw += v;
    else if (q.subscale === "stress") strRaw += v;
  }

  const depScore = depRaw * 2;
  const anxScore = anxRaw * 2;
  const strScore = strRaw * 2;

  const depBand = classifyDassDepression(depScore);
  const anxBand = classifyDassAnxiety(anxScore);
  const strBand = classifyDassStress(strScore);

  const subscales: AssessmentSubscaleScore[] = [
    {
      key: "depression",
      label: "Depressão",
      score: depScore,
      maxScore: 42,
      severityLabel: depBand.label,
      severityTone: depBand.tone,
    },
    {
      key: "anxiety",
      label: "Ansiedade",
      score: anxScore,
      maxScore: 42,
      severityLabel: anxBand.label,
      severityTone: anxBand.tone,
    },
    {
      key: "stress",
      label: "Estresse",
      score: strScore,
      maxScore: 42,
      severityLabel: strBand.label,
      severityTone: strBand.tone,
    },
  ];

  const totalScore = depScore + anxScore + strScore;
  const worstTone: AssessmentSeverityTone = subscales.some(
    (s) => s.severityTone === "danger",
  )
    ? "danger"
    : subscales.some((s) => s.severityTone === "warning")
      ? "warning"
      : "success";

  const summaryLabel = `D: ${depBand.label} · A: ${anxBand.label} · E: ${strBand.label}`;

  return {
    totalScore,
    maxScore: def.maxScore,
    severityLabel: summaryLabel,
    severityTone: worstTone,
    subscales,
    riskAlertTriggered: false,
    riskAlertNote: null,
  };
}
