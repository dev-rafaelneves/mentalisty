export interface WhatsAppTemplateVariables {
  paciente?: string;
  data?: string;
  hora?: string;
  link?: string;
  valor?: string;
  referencia?: string;
  pix?: string;
  titular?: string;
}

export function normalizeBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function renderWhatsAppTemplate(
  template: string,
  variables: WhatsAppTemplateVariables,
): string {
  const map: Record<string, string> = {
    "{paciente}": variables.paciente ?? "",
    "{data}": variables.data ?? "",
    "{hora}": variables.hora ?? "",
    "{link}": variables.link ? `Link da sessão: ${variables.link}` : "",
    "{valor}": variables.valor ?? "",
    "{referencia}": variables.referencia ?? "",
    "{pix}": variables.pix ?? "",
    "{titular}": variables.titular ?? "",
  };

  let output = template;
  for (const [token, value] of Object.entries(map)) {
    output = output.split(token).join(value);
  }

  return output.replace(/\s{2,}/g, " ").trim();
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeBrazilianPhone(phone);
  const encodedText = encodeURIComponent(message);
  if (!normalized) {
    return `https://wa.me/?text=${encodedText}`;
  }
  return `https://wa.me/${normalized}?text=${encodedText}`;
}
