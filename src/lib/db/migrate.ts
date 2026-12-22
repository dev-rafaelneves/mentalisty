import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import path from "node:path";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { closeDb, getDbBundle } from "./index";
import type * as schema from "./schema";

export async function runMigrations(
  bundle = getDbBundle(),
  migrationsFolder = path.resolve(process.cwd(), "drizzle"),
): Promise<void> {
  if (bundle.driver === "node-postgres") {
    await migrateNodePg(bundle.db as NodePgDatabase<typeof schema>, {
      migrationsFolder,
    });
  } else {
    await migratePglite(bundle.db as PgliteDatabase<typeof schema>, {
      migrationsFolder,
    });
  }
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  runMigrations()
    .then(async () => {
      console.log("[db:migrate] Migrations applied successfully.");
      await closeDb();
    })
    .catch(async (err) => {
      console.error("[db:migrate] Failed to apply migrations:", err);
      await closeDb();
      process.exit(1);
    });
}
