import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  isSessionTwoFactorVerified,
  SESSION_COOKIE_NAME,
  verifySessionCookieValue,
} from "@/lib/auth/session-cookie";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  OrganizationDoc,
  OrganizationMemberDoc,
  UserDoc,
} from "@/lib/firebase/types";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";

export interface SessionContext {
  userId: string;
  userEmail: string;
  userName: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  twoFactorVerified: boolean;
  sessionHash: string;
  organizationId: string;
  organizationName: string;
  role: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export class UnauthorizedError extends Error {
  constructor(message = "Sessão não autenticada.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class TwoFactorPendingError extends Error {
  constructor(message = "Verificação em 2 etapas pendente.") {
    super(message);
    this.name = "TwoFactorPendingError";
  }
}

export class ForbiddenTenantError extends Error {
  constructor(message = "Usuário não pertence à organização ativa.") {
    super(message);
    this.name = "ForbiddenTenantError";
  }
}

export async function resolveTenantMembership(
  params: {
    userId: string;
    userName: string;
    userEmail?: string;
    activeOrganizationId?: string | null;
  },
  store: MentalistyStore = getStore(),
): Promise<{ organizationId: string; organizationName: string; role: string }> {
  let orgId = params.activeOrganizationId ?? null;

  if (!orgId) {
    const ensured = await ensurePersonalOrganizationForUser(
      {
        userId: params.userId,
        userName: params.userName,
        userEmail: params.userEmail,
      },
      store,
    );
    orgId = ensured.organizationId;
  }

  const membership = await store.getDoc<OrganizationMemberDoc>(
    `organizations/${orgId}/members/${params.userId}`,
  );
  if (!membership) {
    throw new ForbiddenTenantError();
  }

  const orgDoc = await store.getDoc<OrganizationDoc>(`organizations/${orgId}`);
  if (!orgDoc) {
    throw new ForbiddenTenantError();
  }

  return {
    organizationId: orgDoc.id,
    organizationName: orgDoc.name,
    role: membership.role,
  };
}

export async function getOptionalSessionContext(options?: {
  allowPendingTwoFactor?: boolean;
}): Promise<SessionContext | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  const store = getStore();
  const verified = await verifySessionCookieValue(sessionCookie, store);
  if (!verified) return null;

  const userDoc = await store.getDoc<UserDoc>(`users/${verified.uid}`);
  const twoFactorEnabled = Boolean(userDoc?.twoFactorEnabled);
  const twoFactorVerified = twoFactorEnabled
    ? await isSessionTwoFactorVerified(verified.sessionHash, verified.uid, store)
    : true;

  if (twoFactorEnabled && !twoFactorVerified && !options?.allowPendingTwoFactor) {
    return null;
  }

  const membership = await resolveTenantMembership(
    {
      userId: verified.uid,
      userName: verified.name,
      userEmail: verified.email,
      activeOrganizationId: userDoc?.activeOrganizationId ?? null,
    },
    store,
  );

  const reqHeaders = await headers();
  const forwardedFor = reqHeaders.get("x-forwarded-for");
  const ipAddress =
    forwardedFor?.split(",")[0]?.trim() ||
    reqHeaders.get("x-real-ip") ||
    null;

  return {
    userId: verified.uid,
    userEmail: verified.email,
    userName: verified.name,
    emailVerified: verified.emailVerified,
    twoFactorEnabled,
    twoFactorVerified,
    sessionHash: verified.sessionHash,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
    ipAddress,
    userAgent: reqHeaders.get("user-agent") || null,
  };
}

/**
 * Enforces an authenticated session with verified 2FA (when enabled) and active organization membership.
 */
export async function requireSessionContext(options?: {
  redirectOnUnauth?: boolean;
  allowPendingTwoFactor?: boolean;
}): Promise<SessionContext> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    if (options?.redirectOnUnauth) redirect("/entrar");
    throw new UnauthorizedError();
  }

  const store = getStore();
  const verified = await verifySessionCookieValue(sessionCookie, store);
  if (!verified) {
    if (options?.redirectOnUnauth) redirect("/entrar");
    throw new UnauthorizedError();
  }

  const userDoc = await store.getDoc<UserDoc>(`users/${verified.uid}`);
  const twoFactorEnabled = Boolean(userDoc?.twoFactorEnabled);
  const twoFactorVerified = twoFactorEnabled
    ? await isSessionTwoFactorVerified(verified.sessionHash, verified.uid, store)
    : true;

  if (twoFactorEnabled && !twoFactorVerified && !options?.allowPendingTwoFactor) {
    if (options?.redirectOnUnauth) redirect("/verificar-2fa");
    throw new TwoFactorPendingError();
  }

  const membership = await resolveTenantMembership(
    {
      userId: verified.uid,
      userName: verified.name,
      userEmail: verified.email,
      activeOrganizationId: userDoc?.activeOrganizationId ?? null,
    },
    store,
  );

  const reqHeaders = await headers();
  const forwardedFor = reqHeaders.get("x-forwarded-for");
  const ipAddress =
    forwardedFor?.split(",")[0]?.trim() ||
    reqHeaders.get("x-real-ip") ||
    null;

  return {
    userId: verified.uid,
    userEmail: verified.email,
    userName: verified.name,
    emailVerified: verified.emailVerified,
    twoFactorEnabled,
    twoFactorVerified,
    sessionHash: verified.sessionHash,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
    ipAddress,
    userAgent: reqHeaders.get("user-agent") || null,
  };
}
