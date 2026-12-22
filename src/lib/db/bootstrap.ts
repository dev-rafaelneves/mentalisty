import { getDbBundle } from "./index";
import { runMigrations } from "./migrate";
import { seedPlans } from "./seed";

declare global {
  var __mentalistyDbReadyPromise: Promise<void> | undefined;
}

/**
 * Ensures PGlite local development databases have migrations and default plans
 * applied automatically on startup. For production PostgreSQL, run `npm run db:migrate`
 * and `npm run db:seed` as part of the deployment pipeline.
 */
export async function ensureDatabaseReady(): Promise<void> {
  const bundle = getDbBundle();
  if (bundle.driver !== "pglite") {
    return;
  }

  if (!globalThis.__mentalistyDbReadyPromise) {
    globalThis.__mentalistyDbReadyPromise = (async () => {
      await runMigrations(bundle);
      await seedPlans(bundle.db);
    })().catch((err) => {
      globalThis.__mentalistyDbReadyPromise = undefined;
      throw err;
    });
  }

  await globalThis.__mentalistyDbReadyPromise;
}
