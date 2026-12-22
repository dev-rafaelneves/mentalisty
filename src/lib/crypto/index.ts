import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const KEY_LENGTH_BYTES = 32;

export interface EncryptionAadContext {
  organizationId: string;
  entityType: string;
  entityId: string;
}

export interface EncryptedPayload {
  ciphertext: string;
  keyVersion: number;
}

export class CryptoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CryptoConfigError";
  }
}

export class DecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecryptionError";
  }
}

function buildAadBuffer(ctx: EncryptionAadContext): Buffer {
  if (!ctx.organizationId || !ctx.entityType || !ctx.entityId) {
    throw new CryptoConfigError(
      "AAD context requires non-empty organizationId, entityType, and entityId.",
    );
  }
  return Buffer.from(
    `${ctx.organizationId}:${ctx.entityType}:${ctx.entityId}`,
    "utf8",
  );
}

function parseKeyMaterial(raw: string, envName: string): Buffer {
  const trimmed = raw.trim();
  let key: Buffer;

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    key = Buffer.from(trimmed, "hex");
  } else {
    key = Buffer.from(trimmed, "base64");
  }

  if (key.length !== KEY_LENGTH_BYTES) {
    throw new CryptoConfigError(
      `${envName} must decode to exactly ${KEY_LENGTH_BYTES} bytes (64 hex chars or 32-byte base64).`,
    );
  }

  return key;
}

export function getActiveKeyVersion(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env.ENCRYPTION_ACTIVE_KEY_VERSION ?? "1";
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new CryptoConfigError(
      "ENCRYPTION_ACTIVE_KEY_VERSION must be a positive integer.",
    );
  }
  return parsed;
}

export function getMasterKeyForVersion(
  version: number,
  env: NodeJS.ProcessEnv = process.env,
): Buffer {
  const envName = `ENCRYPTION_MASTER_KEY_V${version}`;
  const raw = env[envName];
  if (!raw) {
    throw new CryptoConfigError(
      `Missing encryption master key environment variable: ${envName}`,
    );
  }
  return parseKeyMaterial(raw, envName);
}

/**
 * Encrypts a UTF-8 string using AES-256-GCM with tenant-scoped AAD
 * and key version prefix: `v<version>:<iv_b64>:<authTag_b64>:<ciphertext_b64>`.
 */
export function encryptString(
  plaintext: string,
  aadContext: EncryptionAadContext,
  options?: { keyVersion?: number; env?: NodeJS.ProcessEnv },
): EncryptedPayload {
  const env = options?.env ?? process.env;
  const keyVersion = options?.keyVersion ?? getActiveKeyVersion(env);
  const key = getMasterKeyForVersion(keyVersion, env);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const aad = buildAadBuffer(aadContext);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  cipher.setAAD(aad);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  const encoded = `v${keyVersion}:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;

  return {
    ciphertext: encoded,
    keyVersion,
  };
}

/**
 * Decrypts a versioned AES-256-GCM payload and verifies its authentication tag
 * against the tenant-scoped AAD context.
 */
export function decryptString(
  encodedPayload: string,
  aadContext: EncryptionAadContext,
  options?: { env?: NodeJS.ProcessEnv },
): string {
  const env = options?.env ?? process.env;
  const parts = encodedPayload.split(":");
  if (parts.length !== 4 || !parts[0].startsWith("v")) {
    throw new DecryptionError("Malformed encrypted payload format.");
  }

  const version = Number.parseInt(parts[0].slice(1), 10);
  if (!Number.isInteger(version) || version < 1) {
    throw new DecryptionError("Invalid key version in encrypted payload.");
  }

  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  if (iv.length !== IV_LENGTH_BYTES || authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new DecryptionError("Invalid IV or authentication tag length.");
  }

  const key = getMasterKeyForVersion(version, env);
  const aad = buildAadBuffer(aadContext);

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    throw new DecryptionError(
      "Failed to decrypt payload: authentication tag or AAD verification failed.",
    );
  }
}

export function encryptJson<T>(
  value: T,
  aadContext: EncryptionAadContext,
  options?: { keyVersion?: number; env?: NodeJS.ProcessEnv },
): EncryptedPayload {
  return encryptString(JSON.stringify(value), aadContext, options);
}

export function decryptJson<T>(
  encodedPayload: string,
  aadContext: EncryptionAadContext,
  options?: { env?: NodeJS.ProcessEnv },
): T {
  const raw = decryptString(encodedPayload, aadContext, options);
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new DecryptionError("Decrypted payload is not valid JSON.");
  }
}

/**
 * Re-encrypts a payload with the currently active key version (for zero-downtime key rotation).
 */
export function reEncryptString(
  encodedPayload: string,
  aadContext: EncryptionAadContext,
  options?: { targetKeyVersion?: number; env?: NodeJS.ProcessEnv },
): EncryptedPayload {
  const env = options?.env ?? process.env;
  const plaintext = decryptString(encodedPayload, aadContext, { env });
  const targetVersion = options?.targetKeyVersion ?? getActiveKeyVersion(env);
  return encryptString(plaintext, aadContext, {
    keyVersion: targetVersion,
    env,
  });
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
