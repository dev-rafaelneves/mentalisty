import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimiter } from "@/lib/rate-limit";
import {
  patientFormSchema,
  publicIntakeSubmissionSchema,
} from "./validators";

describe("Phase 1 validators & rate limiter", () => {
  beforeEach(() => {
    resetRateLimiter();
  });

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

  it("enforces sliding-window rate limits per IP and recovers after window elapses", () => {
    const t0 = 1_700_000_000_000;
    const opts = { maxRequests: 2, windowMs: 60_000 };

    expect(checkRateLimit("ip:1.2.3.4", { ...opts, nowMs: t0 }).allowed).toBe(true);
    expect(checkRateLimit("ip:1.2.3.4", { ...opts, nowMs: t0 + 1000 }).allowed).toBe(true);

    const blocked = checkRateLimit("ip:1.2.3.4", { ...opts, nowMs: t0 + 2000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // Different IP is unaffected
    expect(checkRateLimit("ip:5.6.7.8", { ...opts, nowMs: t0 + 2000 }).allowed).toBe(true);

    // Original IP recovers after window expires
    expect(checkRateLimit("ip:1.2.3.4", { ...opts, nowMs: t0 + 61_000 }).allowed).toBe(true);
  });
});
