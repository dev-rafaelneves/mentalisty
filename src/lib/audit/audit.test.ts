import { describe, expect, it } from "vitest";
import { sanitizeAuditMetadata } from "./index";

describe("Audit metadata sanitization", () => {
  it("redacts sensitive clinical and secret keys while keeping safe operational fields", () => {
    const sanitized = sanitizeAuditMetadata({
      planSlug: "beta_free",
      crpConfigured: true,
      content: "Texto clínico que nunca deve ir para auditoria",
      private_note: "Hipótese sigilosa",
      cpf: "52998224725",
      nested: {
        password: "secret",
        duration: 50,
      },
    });

    expect(sanitized).toEqual({
      planSlug: "beta_free",
      crpConfigured: true,
      content: "[REDACTED]",
      private_note: "[REDACTED]",
      cpf: "[REDACTED]",
      nested: {
        password: "[REDACTED]",
        duration: 50,
      },
    });
  });
});
