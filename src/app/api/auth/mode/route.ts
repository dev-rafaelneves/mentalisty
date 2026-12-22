import { NextResponse } from "next/server";
import { resolveBackendMode } from "@/lib/firebase/admin";

export async function GET() {
  return NextResponse.json({
    mode: resolveBackendMode(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "mentalisty",
  });
}
