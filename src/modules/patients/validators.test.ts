import { describe, expect, it } from "vitest";
import {
  patientFormSchema,
  publicIntakeSubmissionSchema,
} from "./validators";

describe("Phase 1 patient & LGPD public intake validators", () => {
  it("requires payerName when payerIsPatient is false", () => {
    const missingPayer = patientFormSchema.safeParse({
      fullName: "João Pedro Silva",
      payerIsPatient: false,
      payerName: "",
      billingMode: "PER_SESSION",
      defaultModality: "ONLINE",
    });
    expect(missingPayer.success).toBe(false);

    const validThirdPartyPayer = patientFormSchema.safeParse({
      fullName: "João Pedro Silva",
      payerIsPatient: false,
      payerName: "Mariana Silva",
      payerCpf: "529.982.247-25",
      billingMode: "PACKAGE_MONTHLY",
      defaultModality: "IN_PERSON",
    });
    expect(validThirdPartyPayer.success).toBe(true);
  });

  it("rejects public intake submission without explicit LGPD consent", () => {
    const withoutConsent = publicIntakeSubmissionSchema.safeParse({
      fullName: "Ana Paula Costa",
      phoneWhatsapp: "(11) 99876-5432",
      payerIsPatient: true,
      answers: { main_complaint: "Ansiedade" },
      lgpdConsentAccepted: false,
    });
    expect(withoutConsent.success).toBe(false);

    const withConsent = publicIntakeSubmissionSchema.safeParse({
      fullName: "Ana Paula Costa",
      phoneWhatsapp: "(11) 99876-5432",
      cpf: "529.982.247-25",
      payerIsPatient: true,
      answers: { main_complaint: "Ansiedade no trabalho" },
      lgpdConsentAccepted: true,
    });
    expect(withConsent.success).toBe(true);
  });
});
