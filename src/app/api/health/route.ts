import { NextResponse } from "next/server";
import { resolveBackendMode } from "@/lib/firebase/admin";
import { getStore } from "@/lib/firebase/store";

export async function GET() {
  try {
    const store = getStore();
    await store.ping();

    return NextResponse.json({
      status: "ok",
      service: "mentalisty",
      phase: 2,
      backend: "firebase",
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "mentalisty",
      backendMode: resolveBackendMode(),
      storeDriver: store.driver,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[health] Check failed:", error);
    return NextResponse.json(
      {
        status: "error",
        service: "mentalisty",
        message: "Firestore connectivity failed",
      },
      { status: 503 },
    );
  }
}
