import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  confirmTwoFactorSetup,
  disableTwoFactor,
  startTwoFactorSetup,
  verifyTwoFactorForLogin,
} from "@/lib/auth/two-factor";
import { isSessionTwoFactorVerified } from "@/lib/auth/session-cookie";
import { LocalDocumentStore } from "@/lib/firebase/store";
import type { UserTwoFactorDoc } from "@/lib/firebase/types";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import {
  base32Decode,
  base32Encode,
  buildTotpUri,
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from "./totp";

describe("Server-side RFC 6238 TOTP & AES-256-GCM 2FA lifecycle", () => {
  beforeAll(() => {
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    process.env.ENCRYPTION_MASTER_KEY_V1 = crypto
      .randomBytes(32)
      .toString("hex");
  });

  it("encodes/decodes Base32, builds otpauth URI, and verifies TOTP codes with window tolerance", () => {
    const raw = crypto.randomBytes(20);
    const encoded = base32Encode(raw);
    expect(base32Decode(encoded).equals(raw)).toBe(true);

    const secret = generateTotpSecret();
    const uri = buildTotpUri({ secret, accountName: "psi@mentalisty.test" });
    expect(uri.startsWith("otpauth://totp/Mentalisty%3Apsi%40mentalisty.test?")).toBe(
      true,
    );

    const t0 = 1_766_400_000_000;
    const code = generateTotpCode(secret, t0);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, { timestampMs: t0 })).toBe(true);
    // Adjacent 30s window still accepted
    expect(verifyTotpCode(secret, code, { timestampMs: t0 + 30_000 })).toBe(true);
    // Far window rejected
    expect(verifyTotpCode(secret, code, { timestampMs: t0 + 180_000 })).toBe(false);
    expect(verifyTotpCode(secret, "000000", { timestampMs: t0 })).toBe(false);

    const backups = generateBackupCodes(8);
    expect(backups).toHaveLength(8);
    expect(backups[0]).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
  });

  it("encrypts TOTP secret in Firestore, verifies login with TOTP & single-use backup codes, and disables cleanly", async () => {
    const store = new LocalDocumentStore(null);
    const userId = crypto.randomUUID();
    const { organizationId } = await ensurePersonalOrganizationForUser(
      { userId, userName: "Dra. 2FA", userEmail: "2fa@mentalisty.test" },
      store,
    );

    const setup = await startTwoFactorSetup(
      { userId, userEmail: "2fa@mentalisty.test", organizationId },
      store,
    );
    expect(setup.backupCodes).toHaveLength(8);

    // Extract secret from URI to simulate authenticator app
    const secretParam = new URL(setup.totpURI).searchParams.get("secret")!;
    expect(secretParam).toBeTruthy();

    // Stored doc must hold encrypted secret (never plaintext secret)
    const rawDoc = await store.getDoc<UserTwoFactorDoc>(
      `users_two_factor/${userId}`,
    );
    expect(rawDoc?.pendingSecretEnc?.startsWith("v1:")).toBe(true);
    expect(rawDoc?.pendingSecretEnc).not.toContain(secretParam);

    // Confirm 2FA activation with valid code
    const sessionHash1 = "sess-hash-1";
    const validCode = generateTotpCode(secretParam);
    const confirmRes = await confirmTwoFactorSetup(
      { userId, organizationId, sessionHash: sessionHash1 },
      validCode,
      store,
    );
    expect(confirmRes.ok).toBe(true);
    expect(await isSessionTwoFactorVerified(sessionHash1, userId, store)).toBe(
      true,
    );

    // New login session starts unverified until backup code is used
    const sessionHash2 = "sess-hash-2";
    expect(await isSessionTwoFactorVerified(sessionHash2, userId, store)).toBe(
      false,
    );

    const backupCode = setup.backupCodes[0];
    const loginVerify = await verifyTwoFactorForLogin(
      { userId, sessionHash: sessionHash2, code: backupCode, useBackupCode: true },
      store,
    );
    expect(loginVerify.ok).toBe(true);
    expect(await isSessionTwoFactorVerified(sessionHash2, userId, store)).toBe(
      true,
    );

    // Reusing the same backup code must fail (single-use)
    const reuseBackup = await verifyTwoFactorForLogin(
      { userId, sessionHash: "sess-hash-3", code: backupCode, useBackupCode: true },
      store,
    );
    expect(reuseBackup.ok).toBe(false);

    // Disable 2FA cleanly
    await disableTwoFactor({ userId, organizationId }, store);
    const afterDisable = await store.getDoc<UserTwoFactorDoc>(
      `users_two_factor/${userId}`,
    );
    expect(afterDisable?.enabled).toBe(false);
    expect(afterDisable?.secretEnc).toBeNull();
  });
});
