import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CryptoConfigError,
  DecryptionError,
  decryptJson,
  decryptString,
  encryptJson,
  encryptString,
  generateSecureToken,
  reEncryptString,
  sha256Hex,
} from "./index";

const KEY_V1 = crypto.randomBytes(32).toString("hex");
const KEY_V2 = crypto.randomBytes(32).toString("base64");

const TEST_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  ENCRYPTION_ACTIVE_KEY_VERSION: "1",
  ENCRYPTION_MASTER_KEY_V1: KEY_V1,
  ENCRYPTION_MASTER_KEY_V2: KEY_V2,
};

const AAD_TENANT_A = {
  organizationId: "org-tenant-a",
  entityType: "clinical_evolution",
  entityId: "evo-001",
};

describe("AES-256-GCM application encryption (src/lib/crypto)", () => {
  it("encrypts and decrypts UTF-8 clinical text with accents and line breaks", () => {
    const plaintext =
      "Sessão 04: Paciente relata melhora na qualidade do sono após técnicas de higiene do sono.\nPróximo foco: reestruturação cognitiva (TCC).";

    const encrypted = encryptString(plaintext, AAD_TENANT_A, { env: TEST_ENV });
    expect(encrypted.keyVersion).toBe(1);
    expect(encrypted.ciphertext.startsWith("v1:")).toBe(true);
    expect(encrypted.ciphertext).not.toContain("reestruturação");

    const decrypted = decryptString(encrypted.ciphertext, AAD_TENANT_A, {
      env: TEST_ENV,
    });
    expect(decrypted).toBe(plaintext);
  });

  it("uses a unique random IV on every encryption call", () => {
    const first = encryptString("mesmo texto sigiloso", AAD_TENANT_A, {
      env: TEST_ENV,
    });
    const second = encryptString("mesmo texto sigiloso", AAD_TENANT_A, {
      env: TEST_ENV,
    });

    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(decryptString(first.ciphertext, AAD_TENANT_A, { env: TEST_ENV })).toBe(
      "mesmo texto sigiloso",
    );
    expect(decryptString(second.ciphertext, AAD_TENANT_A, { env: TEST_ENV })).toBe(
      "mesmo texto sigiloso",
    );
  });

  it("rejects decryption when organizationId, entityType, or entityId AAD differs (prevents ciphertext swapping)", () => {
    const { ciphertext } = encryptString("Nota sigilosa do Tenant A", AAD_TENANT_A, {
      env: TEST_ENV,
    });

    expect(() =>
      decryptString(
        ciphertext,
        { ...AAD_TENANT_A, organizationId: "org-tenant-b" },
        { env: TEST_ENV },
      ),
    ).toThrow(DecryptionError);

    expect(() =>
      decryptString(
        ciphertext,
        { ...AAD_TENANT_A, entityType: "private_note" },
        { env: TEST_ENV },
      ),
    ).toThrow(DecryptionError);

    expect(() =>
      decryptString(
        ciphertext,
        { ...AAD_TENANT_A, entityId: "evo-002" },
        { env: TEST_ENV },
      ),
    ).toThrow(DecryptionError);
  });

  it("rejects tampered ciphertext, IV, or authTag", () => {
    const { ciphertext } = encryptString("Conteúdo íntegro", AAD_TENANT_A, {
      env: TEST_ENV,
    });
    const [ver, ivB64, tagB64, ctB64] = ciphertext.split(":");

    // Tamper ciphertext byte
    const ctBuf = Buffer.from(ctB64, "base64");
    ctBuf[0] ^= 0xff;
    expect(() =>
      decryptString(`${ver}:${ivB64}:${tagB64}:${ctBuf.toString("base64")}`, AAD_TENANT_A, {
        env: TEST_ENV,
      }),
    ).toThrow(DecryptionError);

    // Tamper authTag byte
    const tagBuf = Buffer.from(tagB64, "base64");
    tagBuf[0] ^= 0xff;
    expect(() =>
      decryptString(`${ver}:${ivB64}:${tagBuf.toString("base64")}:${ctB64}`, AAD_TENANT_A, {
        env: TEST_ENV,
      }),
    ).toThrow(DecryptionError);

    // Tamper IV byte
    const ivBuf = Buffer.from(ivB64, "base64");
    ivBuf[0] ^= 0xff;
    expect(() =>
      decryptString(`${ver}:${ivBuf.toString("base64")}:${tagB64}:${ctB64}`, AAD_TENANT_A, {
        env: TEST_ENV,
      }),
    ).toThrow(DecryptionError);
  });

  it("supports zero-downtime key rotation across hex and base64 master keys", () => {
    const v1Encrypted = encryptString("Histórico antigo v1", AAD_TENANT_A, {
      keyVersion: 1,
      env: TEST_ENV,
    });

    const rotatedEnv: NodeJS.ProcessEnv = {
      ...TEST_ENV,
      ENCRYPTION_ACTIVE_KEY_VERSION: "2",
    };

    // Can still decrypt v1 payload when v2 is active
    expect(decryptString(v1Encrypted.ciphertext, AAD_TENANT_A, { env: rotatedEnv })).toBe(
      "Histórico antigo v1",
    );

    // Re-encrypts to v2
    const v2Encrypted = reEncryptString(v1Encrypted.ciphertext, AAD_TENANT_A, {
      env: rotatedEnv,
    });
    expect(v2Encrypted.keyVersion).toBe(2);
    expect(v2Encrypted.ciphertext.startsWith("v2:")).toBe(true);
    expect(decryptString(v2Encrypted.ciphertext, AAD_TENANT_A, { env: rotatedEnv })).toBe(
      "Histórico antigo v1",
    );
  });

  it("encrypts and decrypts structured JSON (anamnesis answers)", () => {
    const anamnesis = {
      main_complaint: "Ansiedade laboral há 6 meses",
      medications: "Nenhuma",
    };
    const encrypted = encryptJson(anamnesis, AAD_TENANT_A, { env: TEST_ENV });
    const decoded = decryptJson<typeof anamnesis>(encrypted.ciphertext, AAD_TENANT_A, {
      env: TEST_ENV,
    });
    expect(decoded).toEqual(anamnesis);
  });

  it("throws CryptoConfigError when master key is missing or wrong length", () => {
    expect(() =>
      encryptString("teste", AAD_TENANT_A, { env: { NODE_ENV: "test" } }),
    ).toThrow(CryptoConfigError);

    expect(() =>
      encryptString("teste", AAD_TENANT_A, {
        env: { NODE_ENV: "test", ENCRYPTION_MASTER_KEY_V1: "short-key" },
      }),
    ).toThrow(CryptoConfigError);
  });

  it("produces deterministic SHA-256 hex hashes and high-entropy URL-safe tokens", () => {
    const h1 = sha256Hex("evolucao-finalizada");
    const h2 = sha256Hex("evolucao-finalizada");
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);

    const t1 = generateSecureToken(32);
    const t2 = generateSecureToken(32);
    expect(t1).not.toBe(t2);
    expect(t1).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
