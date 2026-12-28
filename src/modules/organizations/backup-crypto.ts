import {
  verifyWorkspaceBackupIntegrity,
  type WorkspaceBackupEnvelope,
} from "./backup";

export const BACKUP_KDF_ITERATIONS = 250_000;
export const BACKUP_MIN_PASSPHRASE_LENGTH = 10;

export interface EncryptedWorkspaceBackupEnvelope {
  format: "mentalisty-backup-encrypted-v1";
  algorithm: "AES-256-GCM";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  exportedAt: string;
  plaintextSha256: string;
}

function getWebCrypto(): Crypto {
  if (typeof globalThis === "undefined" || !globalThis.crypto?.subtle) {
    throw new Error(
      "Web Crypto API indisponível neste navegador para criptografia AES-256-GCM.",
    );
  }
  return globalThis.crypto;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(base64, "base64");
    const out = new Uint8Array(new ArrayBuffer(buf.length));
    out.set(buf);
    return out;
  }
  const binary = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const cryptoApi = getWebCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return cryptoApi.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    usage,
  );
}

export async function encryptWorkspaceBackup(
  envelope: WorkspaceBackupEnvelope,
  passphrase: string,
): Promise<EncryptedWorkspaceBackupEnvelope> {
  if (passphrase.length < BACKUP_MIN_PASSPHRASE_LENGTH) {
    throw new Error(
      `Use uma senha de criptografia com pelo menos ${BACKUP_MIN_PASSPHRASE_LENGTH} caracteres.`,
    );
  }

  const cryptoApi = getWebCrypto();
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  cryptoApi.getRandomValues(salt);
  cryptoApi.getRandomValues(iv);

  const aesKey = await deriveAesKey(
    passphrase,
    salt,
    BACKUP_KDF_ITERATIONS,
    ["encrypt"],
  );

  const plaintextBytes = new TextEncoder().encode(JSON.stringify(envelope));
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    plaintextBytes,
  );

  return {
    format: "mentalisty-backup-encrypted-v1",
    algorithm: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: BACKUP_KDF_ITERATIONS,
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(new Uint8Array(cipherBuffer)),
    exportedAt: envelope.payload.exportedAt,
    plaintextSha256: envelope.sha256Checksum,
  };
}

export async function decryptWorkspaceBackup(
  encrypted: EncryptedWorkspaceBackupEnvelope,
  passphrase: string,
): Promise<{
  envelope: WorkspaceBackupEnvelope;
  integrityValid: boolean;
}> {
  if (
    !encrypted ||
    encrypted.format !== "mentalisty-backup-encrypted-v1" ||
    encrypted.algorithm !== "AES-256-GCM" ||
    encrypted.kdf !== "PBKDF2-SHA256" ||
    !encrypted.saltBase64 ||
    !encrypted.ivBase64 ||
    !encrypted.ciphertextBase64
  ) {
    throw new Error(
      "Arquivo inválido: este JSON não está no formato de backup criptografado do Mentalisty.",
    );
  }

  if (!passphrase) {
    throw new Error("Informe a senha usada na criptografia do backup.");
  }

  const iterations =
    typeof encrypted.iterations === "number" && encrypted.iterations >= 100_000
      ? encrypted.iterations
      : BACKUP_KDF_ITERATIONS;

  const cryptoApi = getWebCrypto();
  const salt = base64ToBytes(encrypted.saltBase64);
  const iv = base64ToBytes(encrypted.ivBase64);
  const ciphertext = base64ToBytes(encrypted.ciphertextBase64);

  const aesKey = await deriveAesKey(passphrase, salt, iterations, ["decrypt"]);

  let plainBuffer: ArrayBuffer;
  try {
    plainBuffer = await cryptoApi.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      ciphertext,
    );
  } catch {
    throw new Error(
      "Senha incorreta ou arquivo de backup corrompido/adulterado.",
    );
  }

  const parsed = JSON.parse(
    new TextDecoder().decode(plainBuffer),
  ) as WorkspaceBackupEnvelope;

  const checksumMatchesPayload = await verifyWorkspaceBackupIntegrity(parsed);
  const checksumMatchesHeader =
    !encrypted.plaintextSha256 ||
    parsed.sha256Checksum === encrypted.plaintextSha256;

  return {
    envelope: parsed,
    integrityValid: checksumMatchesPayload && checksumMatchesHeader,
  };
}

export function downloadEncryptedWorkspaceBackup(
  encrypted: EncryptedWorkspaceBackupEnvelope,
  orgSlug = "consultorio",
): void {
  if (typeof window === "undefined") return;
  const dateStamp = encrypted.exportedAt.slice(0, 10);
  const safeSlug = orgSlug.replace(/[^a-z0-9-_]/gi, "-").toLowerCase();
  const filename = `mentalisty-backup-${safeSlug}-${dateStamp}.mentalisty.enc.json`;
  const jsonText = JSON.stringify(encrypted, null, 2);
  const blob = new Blob([jsonText], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
