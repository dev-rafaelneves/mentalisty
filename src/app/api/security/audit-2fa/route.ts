import { NextResponse } from "next/server";
import { z } from "zod";
import { auditLog } from "@/lib/audit";
import { requireSessionContext, UnauthorizedError } from "@/lib/session";

const bodySchema = z.object({
  event: z.enum(["TWO_FACTOR_ENABLED", "TWO_FACTOR_DISABLED"]),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireSessionContext({ redirectOnUnauth: false });
    const parsed = bodySchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Evento de auditoria inválido." },
        { status: 400 },
      );
    }

    await auditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: parsed.data.event,
      resourceType: "user_security",
      resourceId: ctx.userId,
      metadata: { method: "totp" },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[audit-2fa] Error:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
