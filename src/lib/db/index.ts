import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { Pool } from "pg";
import * as schema from "./schema";

export type MentalistyDb =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

type DbDriver = "node-postgres" | "pglite";

interface DbBundle {
  db: MentalistyDb;
  driver: DbDriver;
  pglite?: PGlite;
  pool?: Pool;
}

declare global {
  var __mentalistyDbBundle: DbBundle | undefined;
}

export function resolveDatabaseDriver(
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): { driver: DbDriver; target: string } {
  const url = (databaseUrl ?? "").trim();
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    return { driver: "node-postgres", target: url };
  }
  if (url.startsWith("pglite://")) {
    return { driver: "pglite", target: url.slice("pglite://".length) };
  }
  if (url === "memory://") {
    return { driver: "pglite", target: "memory://" };
  }
  return { driver: "pglite", target: ".data/pglite" };
}

export function createDbBundle(
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): DbBundle {
  const { driver, target } = resolveDatabaseDriver(databaseUrl);

  if (driver === "node-postgres") {
    const pool = new Pool({
      connectionString: target,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    const db = drizzleNodePg(pool, { schema });
    return { db, driver, pool };
  }

  const dataDir =
    target === "memory://"
      ? undefined
      : path.isAbsolute(target)
        ? target
        : path.resolve(process.cwd(), target);

  if (dataDir) {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  }

  const pglite = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(pglite, { schema });
  return { db, driver, pglite };
}

export function getDbBundle(): DbBundle {
  if (!globalThis.__mentalistyDbBundle) {
    globalThis.__mentalistyDbBundle = createDbBundle();
  }
  return globalThis.__mentalistyDbBundle;
}

export function getDb(): MentalistyDb {
  return getDbBundle().db;
}

export async function closeDb(): Promise<void> {
  const bundle = globalThis.__mentalistyDbBundle;
  if (!bundle) return;
  if (bundle.pool) {
    await bundle.pool.end();
  }
  if (bundle.pglite) {
    await bundle.pglite.close();
  }
  globalThis.__mentalistyDbBundle = undefined;
}
