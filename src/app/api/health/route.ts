import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, resolveDatabaseDriver } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/bootstrap";

export async function GET() {
  try {
    await ensureDatabaseReady();
    const db = getDb();
    await db.execute(sql`select 1 as ok`);
    const { driver } = resolveDatabaseDriver();

    return NextResponse.json({
      status: "ok",
      service: "mentalisty",
      phase: 1,
      databaseDriver: driver,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[health] Check failed:", error);
    return NextResponse.json(
      {
        status: "error",
        service: "mentalisty",
        message: "Database connectivity failed",
      },
      { status: 503 },
    );
  }
}
