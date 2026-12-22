import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import path from "node:path";
import { getStore, type MentalistyStore } from "./store";
import type { PlanDoc } from "./types";

interface PlanSeedItem {
  slug: string;
  name: string;
  maxActivePatients: number | null;
  maxMembers: number;
  priceMonthlyCents: number;
  isActive: boolean;
}

export const DEFAULT_PLANS: PlanSeedItem[] = [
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
];

export async function seedPlans(
  store: MentalistyStore = getStore(),
): Promise<void> {
  const now = new Date().toISOString();
  for (const plan of DEFAULT_PLANS) {
    const existing = await store.getDoc<PlanDoc>(`plans/${plan.slug}`);
    if (!existing) {
      await store.setDoc<PlanDoc>(`plans/${plan.slug}`, {
        ...plan,
        createdAt: now,
      });
    }
  }
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  seedPlans()
    .then(() => {
      console.log("[db:seed] Default plans seeded in Firestore/store successfully.");
    })
    .catch((err) => {
      console.error("[db:seed] Failed to seed plans:", err);
      process.exit(1);
    });
}
