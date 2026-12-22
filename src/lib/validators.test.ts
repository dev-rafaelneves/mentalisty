import { describe, expect, it } from "vitest";
import {
  CRP_REGEX,
  formatCentsToBrl,
  formatCpf,
  formatPhoneBr,
  isValidCpf,
  parseBrlToCents,
} from "./validators";
import {
  buildWhatsAppUrl,
  normalizeBrazilianPhone,
  renderWhatsAppTemplate,
} from "./whatsapp";

describe("Domain validators & WhatsApp helpers", () => {
  it("validates Brazilian CRP formats", () => {
    expect(CRP_REGEX.test("06/123456")).toBe(true);
    expect(CRP_REGEX.test("05/54321")).toBe(true);
    expect(CRP_REGEX.test("6/12345")).toBe(false);
    expect(CRP_REGEX.test("CRP 06/123456")).toBe(false);
  });

  it("validates and formats Brazilian CPF", () => {
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-00")).toBe(false);
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
  });

  it("parses and formats BRL values accurately in cents", () => {
    expect(parseBrlToCents("180,00")).toBe(18000);
    expect(parseBrlToCents("R$ 1.250,50")).toBe(125050);
    expect(formatCentsToBrl(18000)).toContain("180,00");
  });

  it("formats Brazilian phone numbers cleanly", () => {
    expect(formatPhoneBr("62995602341")).toBe("(62) 99560-2341");
    expect(formatPhoneBr("+5562995602341")).toBe("(62) 99560-2341");
    expect(formatPhoneBr("1132224455")).toBe("(11) 3222-4455");
    expect(formatPhoneBr(null)).toBe("");
  });

  it("normalizes Brazilian WhatsApp numbers and builds wa.me URLs", () => {
    expect(normalizeBrazilianPhone("(11) 99888-7766")).toBe("5511998887766");
    expect(normalizeBrazilianPhone("+55 21 98765-4321")).toBe("5521987654321");

    const rendered = renderWhatsAppTemplate(
      "Olá {paciente}, sessão dia {data} às {hora}. {link}",
      {
        paciente: "Lucas",
        data: "23/12",
        hora: "15:00",
        link: "https://meet.google.com/abc",
      },
    );
    expect(rendered).toBe(
      "Olá Lucas, sessão dia 23/12 às 15:00. Link da sessão: https://meet.google.com/abc",
    );

    const url = buildWhatsAppUrl("(11) 99888-7766", rendered);
    expect(url.startsWith("https://wa.me/5511998887766?text=")).toBe(true);
  });
});
