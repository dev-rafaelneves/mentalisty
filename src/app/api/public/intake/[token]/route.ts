import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db/bootstrap";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  IntakeTokenError,
  submitPublicIntake,
} from "@/modules/patients/service";
import { publicIntakeSubmissionSchema } from "@/modules/patients/validators";

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    await ensureDatabaseReady();
    const { token } = await context.params;
    const ipAddress = extractClientIp(request);

    // Sliding window rate limit: max 10 attempts per 10 minutes per IP
    const limit = checkRateLimit(`intake:${ipAddress}`, {
      maxRequests: 10,
      windowMs: 10 * 60 * 1000,
    });

    if (!limit.allowed) {
      return NextResponse.json(
        {
          error:
            "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSec) },
        },
      );
    }

    const body = await request.json();
    const parsed = publicIntakeSubmissionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Verifique os campos obrigatórios antes de enviar.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const result = await submitPublicIntake(token, parsed.data, {
      ipAddress,
      userAgent: request.headers.get("user-agent"),
    });

    return NextResponse.json(
      {
        ok: true,
        organizationName: result.organizationName,
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    if (error instanceof IntakeTokenError) {
      const status =
        error.code === "INVALID" ? 404 : error.code === "USED" ? 409 : 410;
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status },
      );
    }

    if (error instanceof Error && error.message.startsWith("Responda a pergunta")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("[public-intake] Unexpected error:", error);
    return NextResponse.json(
      { error: "Não foi possível salvar sua anamnese. Tente novamente." },
      { status: 500 },
    );
  }
}
