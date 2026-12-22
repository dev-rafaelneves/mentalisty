import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import path from "node:path";
import { closeDb, getDb, type MentalistyDb } from "./index";
import { plans } from "./schema";

export const DEFAULT_PLANS = [
  {
    slug: "beta_free",
    name: "Beta Fechado",
    maxActivePatients: null,
    maxMembers: 1,
    priceMonthlyCents: 0,
    isActive: true,
  },
  {
    slug: "solo_pro",
    name: "Autônomo Pro",
    maxActivePatients: null,
    maxMembers: 1,
    priceMonthlyCents: 6900,
    isActive: true,
  },
  {
    slug: "clinic",
    name: "Clínica Multi-Profissional",
    maxActivePatients: null,
    maxMembers: 10,
    priceMonthlyCents: 19900,
    isActive: true,
  },
] as const;

export async function seedPlans(db: MentalistyDb = getDb()): Promise<void> {
  for (const plan of DEFAULT_PLANS) {
    await db
      .insert(plans)
      .values(plan)
      .onConflictDoNothing({ target: plans.slug });
  }
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  seedPlans()
    .then(async () => {
      console.log("[db:seed] Default plans seeded successfully.");
      await closeDb();
    })
    .catch(async (err) => {
      console.error("[db:seed] Failed to seed plans:", err);
      await closeDb();
      process.exit(1);
    });
}
