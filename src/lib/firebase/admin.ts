import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export type BackendMode = "firebase" | "local";

export function resolveBackendMode(
  env: NodeJS.ProcessEnv = process.env,
): BackendMode {
  const explicit = (env.MENTALISTY_BACKEND_MODE ?? "auto").trim().toLowerCase();
  if (explicit === "firebase") return "firebase";
  if (explicit === "local") return "local";

  // Auto-detect Firebase runtime (App Hosting / Cloud Run / Service Account / Emulators)
  if (
    env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    env.GOOGLE_APPLICATION_CREDENTIALS ||
    env.FIRESTORE_EMULATOR_HOST ||
    env.FIREBASE_AUTH_EMULATOR_HOST ||
    env.K_SERVICE ||
    env.FIREBASE_CONFIG
  ) {
    return "firebase";
  }

  return "local";
}

function parseServiceAccount(raw: string): ServiceAccount {
  const trimmed = raw.trim();
  const jsonStr = trimmed.startsWith("{")
    ? trimmed
    : Buffer.from(trimmed, "base64").toString("utf8");
  return JSON.parse(jsonStr) as ServiceAccount;
}

export function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.GCLOUD_PROJECT ||
    "mentalisty";

  const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawSa) {
    return initializeApp({
      credential: cert(parseServiceAccount(rawSa)),
      projectId,
    });
  }

  // Emulators don't require real GCP credentials
  if (
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  ) {
    return initializeApp({ projectId });
  }

  // Firebase App Hosting / Cloud Run uses Application Default Credentials automatically
  return initializeApp({
    credential: applicationDefault(),
    projectId,
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminFirestore(): Firestore {
  const db = getFirestore(getFirebaseAdminApp());
  return db;
}
