import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionCookieOptions,
  hashPasswordLocal,
  SESSION_COOKIE_NAME,
  signLocalSessionToken,
} from "@/lib/auth/session-cookie";
import { resolveBackendMode } from "@/lib/firebase/admin";
import { getStore } from "@/lib/firebase/store";
import type { UserDoc } from "@/lib/firebase/types";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";

const signupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  if (resolveBackendMode() !== "local") {
    return NextResponse.json(
      { error: "Use o cadastro via Firebase Auth Client SDK." },
      { status: 400 },
    );
  }

  const parsed = signupSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Verifique nome, e-mail e senha (mínimo 8 caracteres)." },
      { status: 400 },
    );
  }

  const store = getStore();
  const existingUsers = await store.listCollection<UserDoc>("users");
  if (existingUsers.some((u) => u.email.toLowerCase() === parsed.data.email)) {
    return NextResponse.json(
      { error: "Já existe uma conta cadastrada com este e-mail." },
      { status: 409 },
    );
  }

  const uid = crypto.randomUUID();
  const now = new Date().toISOString();
  await store.setDoc<UserDoc>(`users/${uid}`, {
    id: uid,
    name: parsed.data.name,
    email: parsed.data.email,
    emailVerified: false,
    twoFactorEnabled: false,
    activeOrganizationId: null,
    localPasswordHash: hashPasswordLocal(parsed.data.password),
    createdAt: now,
    updatedAt: now,
  });

  await ensurePersonalOrganizationForUser(
    { userId: uid, userName: parsed.data.name, userEmail: parsed.data.email },
    store,
  );

  const token = signLocalSessionToken({ uid, email: parsed.data.email });
  const response = NextResponse.json({ ok: true, userId: uid });
  response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return response;
}
