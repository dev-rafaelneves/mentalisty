import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signLocalSessionToken,
  verifyPasswordLocal,
} from "@/lib/auth/session-cookie";
import { resolveBackendMode } from "@/lib/firebase/admin";
import { getStore } from "@/lib/firebase/store";
import type { UserDoc } from "@/lib/firebase/types";

const signinSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  if (resolveBackendMode() !== "local") {
    return NextResponse.json(
      { error: "Use o login via Firebase Auth Client SDK." },
      { status: 400 },
    );
  }

  const parsed = signinSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "E-mail ou senha inválidos." },
      { status: 400 },
    );
  }

  const store = getStore();
  const users = await store.listCollection<UserDoc>("users");
  const found = users.find((u) => u.email.toLowerCase() === parsed.data.email);

  if (
    !found?.localPasswordHash ||
    !verifyPasswordLocal(parsed.data.password, found.localPasswordHash)
  ) {
    return NextResponse.json(
      { error: "E-mail ou senha inválidos." },
      { status: 401 },
    );
  }

  const token = signLocalSessionToken({ uid: found.id, email: found.email });
  const response = NextResponse.json({
    ok: true,
    twoFactorRequired: Boolean(found.twoFactorEnabled),
  });
  response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return response;
}
