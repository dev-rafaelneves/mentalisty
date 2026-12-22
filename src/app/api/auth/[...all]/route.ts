import { toNextJsHandler } from "better-auth/next-js";
import { NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/db/bootstrap";

async function handleAuth(request: NextRequest) {
  await ensureDatabaseReady();
  const handler = toNextJsHandler(getAuth());
  if (request.method === "POST") {
    return handler.POST(request);
  }
  return handler.GET(request);
}

export async function GET(request: NextRequest) {
  return handleAuth(request);
}

export async function POST(request: NextRequest) {
  return handleAuth(request);
}
