/**
 * Centralized legal operator & DPO (Encarregado pelo Tratamento de Dados Pessoais)
 * identity for LGPD (Lei nº 13.709/2018 Art. 41 / Res. CD/ANPD nº 18/2024),
 * Marco Civil da Internet (Lei nº 12.965/2014), and Decreto nº 7.962/2013.
 *
 * All fields can be customized via NEXT_PUBLIC_* environment variables before
 * building/deploying without changing code.
 */

export const LEGAL_DOCUMENTS_VERSION = {
  terms: "2.0",
  privacy: "2.0",
  dpa: "1.0",
  effectiveDateLabel: "Dezembro de 2026 (adequado ao marco 2026–2027)",
} as const;

export interface LegalOperatorInfo {
  platformName: string;
  operatorName: string;
  operatorDocumentLabel: string;
  dpoName: string;
  dpoEmail: string;
  supportEmail: string;
  cityState: string;
  dataSubjectResponseDays: number;
  anpdIncidentNotificationBusinessDays: number;
}

export function getLegalOperatorInfo(): LegalOperatorInfo {
  return {
    platformName: "Mentalisty",
    operatorName:
      process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() ||
      "Mentalisty Tecnologia em Gestão Clínica (Operação Independente)",
    operatorDocumentLabel:
      process.env.NEXT_PUBLIC_OPERATOR_DOC?.trim() ||
      "Cadastro fiscal do operador informado mediante solicitação ao canal oficial de privacidade",
    dpoName:
      process.env.NEXT_PUBLIC_DPO_NAME?.trim() ||
      "Encarregado pelo Tratamento de Dados (DPO) — Mentalisty",
    dpoEmail:
      process.env.NEXT_PUBLIC_DPO_EMAIL?.trim() ||
      "privacidade@mentalisty.com.br",
    supportEmail:
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() ||
      "suporte@mentalisty.com.br",
    cityState:
      process.env.NEXT_PUBLIC_LEGAL_CITY_STATE?.trim() || "Brasil",
    dataSubjectResponseDays: 15,
    anpdIncidentNotificationBusinessDays: 3,
  };
}
