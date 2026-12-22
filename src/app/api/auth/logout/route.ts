import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  clearSessionTwoFactorState,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session-cookie";
import { sha256Hex } from "@/lib/crypto";

export async function POST() {
  const cookieStore = await cookies();
  const existing = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (existing) {
    await clearSessionTwoFactorState(sha256Hex(existing)).catch(() => {});
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
