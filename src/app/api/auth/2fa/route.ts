import { NextResponse } from "next/server";
import { z } from "zod";
import {
  confirmTwoFactorSetup,
  disableTwoFactor,
  startTwoFactorSetup,
  verifyTwoFactorForLogin,
} from "@/lib/auth/two-factor";
import {
  requireSessionContext,
  TwoFactorPendingError,
  UnauthorizedError,
} from "@/lib/session";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("confirm"), code: z.string().min(6).max(16) }),
  z.object({
    action: z.literal("verify"),
    code: z.string().min(6).max(20),
    useBackupCode: z.boolean().default(false),
  }),
  z.object({ action: z.literal("disable") }),
]);

export async function POST(request: Request) {
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Requisição de 2FA inválida." },
        { status: 400 },
      );
    }

    const allowPendingTwoFactor = parsed.data.action === "verify";
    const ctx = await requireSessionContext({
      redirectOnUnauth: false,
      allowPendingTwoFactor,
    });

    if (parsed.data.action === "start") {
      const setup = await startTwoFactorSetup({
        userId: ctx.userId,
        userEmail: ctx.userEmail,
        organizationId: ctx.organizationId,
      });
      return NextResponse.json({ ok: true, ...setup });
    }

    if (parsed.data.action === "confirm") {
      const res = await confirmTwoFactorSetup(
        {
          userId: ctx.userId,
          organizationId: ctx.organizationId,
          sessionHash: ctx.sessionHash,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        },
        parsed.data.code,
      );
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === "verify") {
      const res = await verifyTwoFactorForLogin({
        userId: ctx.userId,
        sessionHash: ctx.sessionHash,
        code: parsed.data.code,
        useBackupCode: parsed.data.useBackupCode,
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    await disableTwoFactor({
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof TwoFactorPendingError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[api/auth/2fa] Error:", error);
    return NextResponse.json({ error: "Erro interno no 2FA." }, { status: 500 });
  }
}
