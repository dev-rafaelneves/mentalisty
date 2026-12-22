import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createServerSessionFromFirebaseIdToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session-cookie";
import { resolveBackendMode } from "@/lib/firebase/admin";
import { getStore } from "@/lib/firebase/store";
import type { UserDoc } from "@/lib/firebase/types";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";

const sessionSchema = z.object({
  idToken: z.string().min(20),
  displayName: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  try {
    if (resolveBackendMode() !== "firebase") {
      return NextResponse.json(
        { error: "Sessão Firebase indisponível em modo local." },
        { status: 400 },
      );
    }

    const parsed = sessionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Token inválido." }, { status: 400 });
    }

    const verified = await createServerSessionFromFirebaseIdToken(
      parsed.data.idToken,
    );

    const store = getStore();
    await ensurePersonalOrganizationForUser(
      {
        userId: verified.uid,
        userName: parsed.data.displayName || verified.name || verified.email,
        userEmail: verified.email,
        emailVerified: verified.emailVerified,
      },
      store,
    );

    const userDoc = await store.getDoc<UserDoc>(`users/${verified.uid}`);
    const twoFactorRequired = Boolean(userDoc?.twoFactorEnabled);

    const response = NextResponse.json({
      ok: true,
      twoFactorRequired,
    });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      verified.sessionCookie,
      getSessionCookieOptions(),
    );
    return response;
  } catch (error) {
    console.error("[auth/session] Error creating Firebase session cookie:", error);
    return NextResponse.json(
      { error: "Não foi possível autenticar a sessão no servidor." },
      { status: 401 },
    );
  }
}
