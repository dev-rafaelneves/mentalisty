import { auditLog } from "@/lib/audit";
import { decryptString, encryptString, sha256Hex } from "@/lib/crypto";
import {
  buildTotpUri,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/crypto/totp";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type { UserDoc, UserTwoFactorDoc } from "@/lib/firebase/types";
import { markSessionTwoFactorVerified } from "./session-cookie";

function normalizeBackupCode(code: string): string {
  return code.trim().toUpperCase();
}

export async function startTwoFactorSetup(
  ctx: {
    userId: string;
    userEmail: string;
    organizationId: string;
  },
  store: MentalistyStore = getStore(),
): Promise<{ totpURI: string; backupCodes: string[] }> {
  const secret = generateTotpSecret();
  const backupCodes = generateBackupCodes(8);

  const encrypted = encryptString(secret, {
    organizationId: ctx.organizationId,
    entityType: "user_two_factor_secret",
    entityId: ctx.userId,
  });

  const existing = await store.getDoc<UserTwoFactorDoc>(
    `users_two_factor/${ctx.userId}`,
  );

  await store.setDoc<UserTwoFactorDoc>(`users_two_factor/${ctx.userId}`, {
    userId: ctx.userId,
    organizationId: ctx.organizationId,
    enabled: existing?.enabled ?? false,
    pendingSecretEnc: encrypted.ciphertext,
    secretEnc: existing?.secretEnc ?? null,
    backupCodeHashes: backupCodes.map((c) => sha256Hex(normalizeBackupCode(c))),
    keyVersion: encrypted.keyVersion,
    updatedAt: new Date().toISOString(),
  });

  return {
    totpURI: buildTotpUri({
      secret,
      accountName: ctx.userEmail,
      issuer: "Mentalisty",
    }),
    backupCodes,
  };
}

export async function confirmTwoFactorSetup(
  ctx: {
    userId: string;
    organizationId: string;
    sessionHash: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  code: string,
  store: MentalistyStore = getStore(),
): Promise<{ ok: boolean; error?: string }> {
  const doc = await store.getDoc<UserTwoFactorDoc>(
    `users_two_factor/${ctx.userId}`,
  );
  if (!doc?.pendingSecretEnc) {
    return {
      ok: false,
      error: "Inicie a configuração do 2FA primeiro para gerar o QR Code.",
    };
  }

  const secret = decryptString(doc.pendingSecretEnc, {
    organizationId: doc.organizationId,
    entityType: "user_two_factor_secret",
    entityId: ctx.userId,
  });

  if (!verifyTotpCode(secret, code)) {
    return {
      ok: false,
      error: "Código TOTP inválido. Confira o horário do seu celular e tente novamente.",
    };
  }

  const now = new Date().toISOString();
  await store.setDoc<UserTwoFactorDoc>(`users_two_factor/${ctx.userId}`, {
    ...doc,
    enabled: true,
    secretEnc: doc.pendingSecretEnc,
    pendingSecretEnc: null,
    updatedAt: now,
  });

  await store.updateDoc<UserDoc>(`users/${ctx.userId}`, {
    twoFactorEnabled: true,
    updatedAt: now,
  });

  await markSessionTwoFactorVerified(ctx.sessionHash, ctx.userId, store);

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "TWO_FACTOR_ENABLED",
      resourceType: "user_security",
      resourceId: ctx.userId,
      metadata: { method: "totp_server_encrypted" },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );

  return { ok: true };
}

export async function verifyTwoFactorForLogin(
  params: {
    userId: string;
    sessionHash: string;
    code: string;
    useBackupCode: boolean;
  },
  store: MentalistyStore = getStore(),
): Promise<{ ok: boolean; error?: string }> {
  const doc = await store.getDoc<UserTwoFactorDoc>(
    `users_two_factor/${params.userId}`,
  );
  if (!doc || !doc.enabled || !doc.secretEnc) {
    await markSessionTwoFactorVerified(params.sessionHash, params.userId, store);
    return { ok: true };
  }

  if (params.useBackupCode) {
    const codeHash = sha256Hex(normalizeBackupCode(params.code));
    if (!doc.backupCodeHashes.includes(codeHash)) {
      return { ok: false, error: "Código de recuperação inválido ou já utilizado." };
    }

    const remaining = doc.backupCodeHashes.filter((h) => h !== codeHash);
    await store.updateDoc<UserTwoFactorDoc>(`users_two_factor/${params.userId}`, {
      backupCodeHashes: remaining,
      updatedAt: new Date().toISOString(),
    });
    await markSessionTwoFactorVerified(params.sessionHash, params.userId, store);
    return { ok: true };
  }

  const secret = decryptString(doc.secretEnc, {
    organizationId: doc.organizationId,
    entityType: "user_two_factor_secret",
    entityId: params.userId,
  });

  if (!verifyTotpCode(secret, params.code)) {
    return { ok: false, error: "Código TOTP inválido. Tente novamente." };
  }

  await markSessionTwoFactorVerified(params.sessionHash, params.userId, store);
  return { ok: true };
}

export async function disableTwoFactor(
  ctx: {
    userId: string;
    organizationId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  store: MentalistyStore = getStore(),
): Promise<void> {
  const now = new Date().toISOString();
  await store.setDoc<UserTwoFactorDoc>(`users_two_factor/${ctx.userId}`, {
    userId: ctx.userId,
    organizationId: ctx.organizationId,
    enabled: false,
    pendingSecretEnc: null,
    secretEnc: null,
    backupCodeHashes: [],
    keyVersion: 1,
    updatedAt: now,
  });

  await store.updateDoc<UserDoc>(`users/${ctx.userId}`, {
    twoFactorEnabled: false,
    updatedAt: now,
  });

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "TWO_FACTOR_DISABLED",
      resourceType: "user_security",
      resourceId: ctx.userId,
      metadata: { method: "totp_server_encrypted" },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );
}
