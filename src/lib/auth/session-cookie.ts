import crypto from "node:crypto";
import { getAdminAuth, resolveBackendMode } from "@/lib/firebase/admin";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type { TwoFactorSessionStateDoc, UserDoc } from "@/lib/firebase/types";
import { sha256Hex } from "@/lib/crypto";

// Firebase App Hosting forwards `__session` to Next.js SSR and Route Handlers
export const SESSION_COOKIE_NAME = "__session";
export const SESSION_TTL_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

function getSessionSecret(): string {
  return (
    process.env.SESSION_SIGNING_SECRET ||
    process.env.ENCRYPTION_MASTER_KEY_V1 ||
    "mentalisty-dev-session-signing-secret-min-32-chars"
  );
}

export function hashPasswordLocal(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordLocal(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

interface LocalSessionPayload {
  uid: string;
  email: string;
  exp: number;
  jti: string;
}

export function signLocalSessionToken(params: {
  uid: string;
  email: string;
  ttlMs?: number;
}): string {
  const payload: LocalSessionPayload = {
    uid: params.uid,
    email: params.email,
    exp: Date.now() + (params.ttlMs ?? SESSION_TTL_MS),
    jti: crypto.randomBytes(16).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
  return `local.${payloadB64}.${sig}`;
}

export function verifyLocalSessionToken(
  token: string,
): LocalSessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "local") return null;
  const [, payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as LocalSessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function createServerSessionFromFirebaseIdToken(
  idToken: string,
): Promise<{
  sessionCookie: string;
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}> {
  const adminAuth = getAdminAuth();
  const decoded = await adminAuth.verifyIdToken(idToken, true);
  const sessionCookie = await adminAuth.createSessionCookie(idToken, {
    expiresIn: SESSION_TTL_MS,
  });

  const userRecord = await adminAuth.getUser(decoded.uid);
  return {
    sessionCookie,
    uid: decoded.uid,
    email: userRecord.email ?? decoded.email ?? "",
    name: userRecord.displayName || decoded.name || "",
    emailVerified: Boolean(userRecord.emailVerified),
  };
}

export interface VerifiedSessionIdentity {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
  sessionHash: string;
}

export async function verifySessionCookieValue(
  cookieValue: string,
  store: MentalistyStore = getStore(),
): Promise<VerifiedSessionIdentity | null> {
  if (!cookieValue) return null;

  const mode = resolveBackendMode();
  const sessionHash = sha256Hex(cookieValue);

  if (mode === "firebase" && !cookieValue.startsWith("local.")) {
    try {
      const decoded = await getAdminAuth().verifySessionCookie(
        cookieValue,
        true,
      );
      const userDoc = await store.getDoc<UserDoc>(`users/${decoded.uid}`);
      return {
        uid: decoded.uid,
        email: decoded.email ?? userDoc?.email ?? "",
        name: userDoc?.name || decoded.name || decoded.email || "",
        emailVerified: Boolean(decoded.email_verified ?? userDoc?.emailVerified),
        sessionHash,
      };
    } catch {
      return null;
    }
  }

  // Local dev/test signed session token
  const localPayload = verifyLocalSessionToken(cookieValue);
  if (!localPayload) return null;

  const userDoc = await store.getDoc<UserDoc>(`users/${localPayload.uid}`);
  if (!userDoc) return null;

  return {
    uid: userDoc.id,
    email: userDoc.email,
    name: userDoc.name,
    emailVerified: userDoc.emailVerified,
    sessionHash,
  };
}

export async function isSessionTwoFactorVerified(
  sessionHash: string,
  userId: string,
  store: MentalistyStore = getStore(),
): Promise<boolean> {
  const doc = await store.getDoc<TwoFactorSessionStateDoc>(
    `two_factor_sessions/${sessionHash}`,
  );
  if (!doc) return false;
  return doc.userId === userId && doc.expiresAtMs > Date.now();
}

export async function markSessionTwoFactorVerified(
  sessionHash: string,
  userId: string,
  store: MentalistyStore = getStore(),
): Promise<void> {
  await store.setDoc<TwoFactorSessionStateDoc>(
    `two_factor_sessions/${sessionHash}`,
    {
      sessionHash,
      userId,
      verifiedAt: new Date().toISOString(),
      expiresAtMs: Date.now() + SESSION_TTL_MS,
    },
  );
}

export async function clearSessionTwoFactorState(
  sessionHash: string,
  store: MentalistyStore = getStore(),
): Promise<void> {
  await store.deleteDoc(`two_factor_sessions/${sessionHash}`);
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}
