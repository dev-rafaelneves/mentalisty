import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDb, type MentalistyDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/bootstrap";
import { member, organization, session as authSessionTable } from "@/lib/db/schema";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";

export interface SessionContext {
  userId: string;
  userEmail: string;
  userName: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  sessionId: string;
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
    sessionId: string;
    activeOrganizationId?: string | null;
  },
  db: MentalistyDb = getDb(),
): Promise<{ organizationId: string; organizationName: string; role: string }> {
  let orgId = params.activeOrganizationId ?? null;

  if (!orgId) {
    const ensured = await ensurePersonalOrganizationForUser(
      { userId: params.userId, userName: params.userName },
      db,
    );
    orgId = ensured.organizationId;

    await db
      .update(authSessionTable)
      .set({ activeOrganizationId: orgId })
      .where(eq(authSessionTable.id, params.sessionId));
  }

  const [membership] = await db
    .select({
      organizationId: member.organizationId,
      role: member.role,
      organizationName: organization.name,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(and(eq(member.organizationId, orgId), eq(member.userId, params.userId)))
    .limit(1);

  if (!membership) {
    throw new ForbiddenTenantError();
  }

  return membership;
}

export async function getOptionalSessionContext(): Promise<SessionContext | null> {
  await ensureDatabaseReady();
  const reqHeaders = await headers();
  const result = await getAuth().api.getSession({
    headers: reqHeaders,
  });

  if (!result?.session || !result?.user) {
    return null;
  }

  const membership = await resolveTenantMembership({
    userId: result.user.id,
    userName: result.user.name,
    sessionId: result.session.id,
    activeOrganizationId:
      (result.session as { activeOrganizationId?: string | null })
        .activeOrganizationId ?? null,
  });

  const forwardedFor = reqHeaders.get("x-forwarded-for");
  const ipAddress =
    forwardedFor?.split(",")[0]?.trim() ||
    reqHeaders.get("x-real-ip") ||
    result.session.ipAddress ||
    null;

  return {
    userId: result.user.id,
    userEmail: result.user.email,
    userName: result.user.name,
    emailVerified: Boolean(result.user.emailVerified),
    twoFactorEnabled: Boolean(
      (result.user as { twoFactorEnabled?: boolean | null }).twoFactorEnabled,
    ),
    sessionId: result.session.id,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
    ipAddress,
    userAgent: reqHeaders.get("user-agent") || result.session.userAgent || null,
  };
}

/**
 * Enforces an authenticated session with verified active organization membership.
 * In Server Components (`redirectOnUnauth: true`), redirects to `/entrar`.
 * In Server Actions / Route Handlers (`redirectOnUnauth: false`), throws UnauthorizedError.
 */
export async function requireSessionContext(options?: {
  redirectOnUnauth?: boolean;
}): Promise<SessionContext> {
  const ctx = await getOptionalSessionContext();
  if (!ctx) {
    if (options?.redirectOnUnauth) {
      redirect("/entrar");
    }
    throw new UnauthorizedError();
  }
  return ctx;
}
