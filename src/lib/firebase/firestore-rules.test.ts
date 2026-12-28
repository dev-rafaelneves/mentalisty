import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const rulesText = readFileSync(resolve(ROOT, "firestore.rules"), "utf-8").replace(
  /\r\n/g,
  "\n",
);
const firebaseJson = JSON.parse(
  readFileSync(resolve(ROOT, "firebase.json"), "utf-8"),
) as {
  hosting?: {
    public?: string;
    cleanUrls?: boolean;
    headers?: Array<{
      source: string;
      headers: Array<{ key: string; value: string }>;
    }>;
  };
};

function extractMatchBlock(source: string, matchHeader: string): string {
  const startIdx = source.indexOf(matchHeader);
  expect(startIdx, `Missing rule block: ${matchHeader}`).toBeGreaterThan(-1);
  const openBrace = source.indexOf("{", startIdx + matchHeader.length);
  let depth = 0;
  for (let i = openBrace; i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(startIdx, i + 1);
      }
    }
  }
  throw new Error(`Unclosed brace for ${matchHeader}`);
}

describe("Phase 5 — Firestore Security Rules & Firebase Hosting Hardening Audit", () => {
  it("enforces default deny-all fallback and strict multi-tenant membership helper", () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain("function isOrgMember(orgId)");
    expect(rulesText).toContain(
      "exists(/databases/$(database)/documents/organizations/$(orgId)/members/$(request.auth.uid))",
    );

    const fallback = extractMatchBlock(rulesText, "match /{document=**}");
    expect(fallback).toContain("allow read, write: if false;");
  });

  it("blocks physical deletes on all clinical, patient, financial, and audit collections (CFP 5-year retention)", () => {
    const protectedBlocks = [
      "match /users/{uid}",
      "match /psychologist_profiles/{uid}",
      "match /organizations/{orgId}",
      "match /patients/{patientId}",
      "match /anamneses/{patientId}",
      "match /recurrence_rules/{ruleId}",
      "match /sessions/{sessionId}",
      "match /clinical_evolutions/{evoId}",
      "match /addendums/{addendumId}",
      "match /private_notes/{noteId}",
      "match /billing_packages/{pkgId}",
      "match /financial_entries/{entryId}",
      "match /clinic_expenses/{expenseId}",
      "match /cfp_documents/{docId}",
      "match /therapeutic_contracts/{contractId}",
      "match /clinical_assessments/{assessmentId}",
      "match /audit_logs/{logId}",
    ];

    for (const header of protectedBlocks) {
      const block = extractMatchBlock(rulesText, header);
      expect(
        block,
        `Expected no physical delete in ${header}`,
      ).toMatch(/allow\s+(?:update,\s*)?delete:\s*if\s+false;/);
    }
  });

  it("enforces CFP immutability on finalized clinical_evolutions and append-only addendums", () => {
    const evoBlock = extractMatchBlock(
      rulesText,
      "match /clinical_evolutions/{evoId}",
    );
    expect(evoBlock).toContain("request.resource.data.status == 'DRAFT'");
    expect(evoBlock).toContain("resource.data.status == 'DRAFT'");
    expect(evoBlock).toContain("request.resource.data.status == 'FINALIZED'");
    expect(evoBlock).toContain("request.resource.data.finalizedAt != null");
    expect(evoBlock).toContain("request.resource.data.contentSha256 != null");

    const addBlock = extractMatchBlock(rulesText, "match /addendums/{addendumId}");
    expect(addBlock).toContain(".data.status == 'FINALIZED'");
    expect(addBlock).toContain("allow update, delete: if false;");

    const schedBlock = extractMatchBlock(
      rulesText,
      "match /schedule_blocks/{blockId}",
    );
    expect(schedBlock).toContain("isOrgMember(orgId)");
    expect(schedBlock).toContain("request.resource.data.organizationId == orgId");

    const cfpDocBlock = extractMatchBlock(
      rulesText,
      "match /cfp_documents/{docId}",
    );
    expect(cfpDocBlock).toContain("request.resource.data.status == 'DRAFT'");
    expect(cfpDocBlock).toContain("resource.data.status == 'DRAFT'");
    expect(cfpDocBlock).toContain("request.resource.data.status == 'FINALIZED'");
    expect(cfpDocBlock).toContain("request.resource.data.finalizedAt != null");
    expect(cfpDocBlock).toContain("request.resource.data.contentSha256 != null");
    expect(cfpDocBlock).toContain("allow delete: if false;");

    const contractBlock = extractMatchBlock(
      rulesText,
      "match /therapeutic_contracts/{contractId}",
    );
    expect(contractBlock).toContain("resource.data.status != 'SIGNED'");
    expect(contractBlock).toContain("allow delete: if false;");

    const pubContractBlock = extractMatchBlock(
      rulesText,
      "match /public_contracts/{token}",
    );
    expect(pubContractBlock).toContain("allow list: if false;");
    expect(pubContractBlock).toContain("resource.data.signedAt == null");
    expect(pubContractBlock).toContain("request.resource.data.acceptedTerms == true");
    expect(pubContractBlock).toContain("request.resource.data.contentSha256 is string");
    expect(pubContractBlock).toContain("request.resource.data.contentSha256.size() == 64");
    expect(pubContractBlock).toContain("request.resource.data.renderedBody == resource.data.renderedBody");

    const pubAssessmentBlock = extractMatchBlock(
      rulesText,
      "match /public_assessments/{token}",
    );
    expect(pubAssessmentBlock).toContain("allow list: if false;");
    expect(pubAssessmentBlock).toContain("resource.data.submittedAt == null");
    expect(pubAssessmentBlock).toContain("request.resource.data.answers is map");
    expect(pubAssessmentBlock).toContain("request.resource.data.answers.size() >= 7");
    expect(pubAssessmentBlock).toContain("request.resource.data.scaleCode == resource.data.scaleCode");
  });

  it("enforces exclusive author UID access on private_notes (Registro Documental)", () => {
    const noteBlock = extractMatchBlock(
      rulesText,
      "match /private_notes/{noteId}",
    );
    expect(noteBlock).toContain(
      "allow list: if isOrgMember(orgId)\n          && resource.data.authorUserId == request.auth.uid;",
    );
    expect(noteBlock).toContain("resource.data.authorUserId == request.auth.uid");
    expect(noteBlock).toContain(
      "request.resource.data.authorUserId == request.auth.uid",
    );
  });

  it("locks public_intakes against enumeration and requires single-use LGPD consent", () => {
    const intakeBlock = extractMatchBlock(
      rulesText,
      "match /public_intakes/{token}",
    );
    expect(intakeBlock).toContain("allow list: if false;");
    expect(intakeBlock).toContain("resource.data.usedAt == null");
    expect(intakeBlock).toContain(
      "resource.data.expiresAtMs > request.time.toMillis()",
    );
    expect(intakeBlock).toContain(
      "request.resource.data.lgpdConsentAccepted == true",
    );
  });

  it("enforces Firebase Hosting static Spark config and HTTP security headers", () => {
    expect(firebaseJson.hosting?.public).toBe("out");
    expect(firebaseJson.hosting?.cleanUrls).toBe(true);

    const allHeaders = firebaseJson.hosting?.headers ?? [];
    const globalRule = allHeaders.find((h) => h.source === "**");
    expect(globalRule).toBeDefined();
    const headerMap = new Map(
      (globalRule?.headers ?? []).map((h) => [h.key, h.value]),
    );
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );

    const anamneseRule = allHeaders.find((h) =>
      h.source.includes("anamnese"),
    );
    expect(anamneseRule).toBeDefined();
    expect(
      anamneseRule?.headers.some(
        (h) => h.key === "Cache-Control" && h.value.includes("no-store"),
      ),
    ).toBe(true);

    const contratoRule = allHeaders.find((h) =>
      h.source.includes("contrato"),
    );
    expect(contratoRule).toBeDefined();
    expect(
      contratoRule?.headers.some(
        (h) => h.key === "Cache-Control" && h.value.includes("no-store"),
      ),
    ).toBe(true);

    const escalaRule = allHeaders.find((h) => h.source.includes("escala"));
    expect(escalaRule).toBeDefined();
    expect(
      escalaRule?.headers.some(
        (h) => h.key === "Cache-Control" && h.value.includes("no-store"),
      ),
    ).toBe(true);
    expect(
      escalaRule?.headers.some(
        (h) => h.key === "Referrer-Policy" && h.value === "no-referrer",
      ),
    ).toBe(true);

    // v1.5 Fase 1 — CSP, HSTS, COOP, X-Permitted-Cross-Domain-Policies, and private no-store on dashboard routes
    expect(headerMap.get("Strict-Transport-Security")).toContain("max-age=63072000");
    expect(headerMap.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(headerMap.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headerMap.get("Content-Security-Policy")).toContain("object-src 'none'");
    expect(headerMap.get("Cross-Origin-Opener-Policy")).toBe("same-origin-allow-popups");
    expect(headerMap.get("X-Permitted-Cross-Domain-Policies")).toBe("none");

    const dashboardCacheRule = allHeaders.find((h) => h.source.includes("painel"));
    expect(dashboardCacheRule).toBeDefined();
    expect(
      dashboardCacheRule?.headers.some(
        (h) =>
          h.key === "Cache-Control" &&
          h.value.includes("private") &&
          h.value.includes("no-store"),
      ),
    ).toBe(true);
  });

  it("blocks privilege escalation on organizations/subscription, binds audit_logs to caller UID, locks completed assessments, and whitelists public link updates (v1.5 Fase 1)", () => {
    const orgBlock = extractMatchBlock(rulesText, "match /organizations/{orgId}");
    expect(orgBlock).toContain("allow update: if isOrgOwner(orgId)");
    expect(orgBlock).toContain("request.resource.data.ownerUserId == resource.data.ownerUserId");

    const subBlock = extractMatchBlock(rulesText, "match /subscription/{docId}");
    expect(subBlock).toContain("request.resource.data.planSlug == 'beta_free'");
    expect(subBlock).toContain("allow update, delete: if false;");

    const auditBlock = extractMatchBlock(rulesText, "match /audit_logs/{logId}");
    expect(auditBlock).toContain("request.resource.data.organizationId == orgId");
    expect(auditBlock).toContain("request.resource.data.actorUserId == request.auth.uid");

    const assessmentBlock = extractMatchBlock(
      rulesText,
      "match /clinical_assessments/{assessmentId}",
    );
    expect(assessmentBlock).toContain("resource.data.status != 'COMPLETED'");

    for (const pubHeader of [
      "match /public_intakes/{token}",
      "match /public_contracts/{token}",
      "match /public_assessments/{token}",
    ]) {
      const block = extractMatchBlock(rulesText, pubHeader);
      expect(block, `${pubHeader} must whitelist affectedKeys`).toContain(
        "request.resource.data.diff(resource.data).affectedKeys().hasOnly(",
      );
    }
  });
});
