import fs from "node:fs";
import path from "node:path";
import type { Firestore } from "firebase-admin/firestore";
import { getAdminFirestore, resolveBackendMode, type BackendMode } from "./admin";

export interface MentalistyStore {
  readonly driver: "firestore" | "local";
  getDoc<T extends Record<string, unknown>>(docPath: string): Promise<T | null>;
  setDoc<T extends Record<string, unknown>>(docPath: string, data: T): Promise<void>;
  updateDoc<T extends Record<string, unknown>>(
    docPath: string,
    patch: Partial<T>,
  ): Promise<void>;
  deleteDoc(docPath: string): Promise<void>;
  listCollection<T extends Record<string, unknown>>(
    collectionPath: string,
  ): Promise<Array<T & { id: string }>>;
  /**
   * Atomically verifies `predicate(current)` and writes `updater(current)` if true.
   * Backed by a real Firestore Transaction in production.
   */
  runConditionalUpdate<T extends Record<string, unknown>>(
    docPath: string,
    predicate: (current: T | null) => boolean,
    updater: (current: T | null) => T,
  ): Promise<boolean>;
  ping(): Promise<void>;
}

function normalizePath(p: string): string {
  return p.replace(/^\/+|\/+$/g, "");
}

function deepClone<T>(value: T): T {
  return structuredClone(value);
}

// =============================================================================
// Production Driver: Real Cloud Firestore via Firebase Admin SDK
// =============================================================================

export class FirestoreStore implements MentalistyStore {
  readonly driver = "firestore" as const;
  private readonly db: Firestore;

  constructor(db: Firestore) {
    this.db = db;
  }

  async getDoc<T extends Record<string, unknown>>(
    docPath: string,
  ): Promise<T | null> {
    const snap = await this.db.doc(normalizePath(docPath)).get();
    if (!snap.exists) return null;
    return snap.data() as T;
  }

  async setDoc<T extends Record<string, unknown>>(
    docPath: string,
    data: T,
  ): Promise<void> {
    await this.db.doc(normalizePath(docPath)).set(data);
  }

  async updateDoc<T extends Record<string, unknown>>(
    docPath: string,
    patch: Partial<T>,
  ): Promise<void> {
    await this.db.doc(normalizePath(docPath)).set(patch, { merge: true });
  }

  async deleteDoc(docPath: string): Promise<void> {
    await this.db.doc(normalizePath(docPath)).delete();
  }

  async listCollection<T extends Record<string, unknown>>(
    collectionPath: string,
  ): Promise<Array<T & { id: string }>> {
    const snap = await this.db.collection(normalizePath(collectionPath)).get();
    return snap.docs.map((doc) => ({
      ...(doc.data() as T),
      id: doc.id,
    }));
  }

  async runConditionalUpdate<T extends Record<string, unknown>>(
    docPath: string,
    predicate: (current: T | null) => boolean,
    updater: (current: T | null) => T,
  ): Promise<boolean> {
    const ref = this.db.doc(normalizePath(docPath));
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? (snap.data() as T) : null;
      if (!predicate(current)) {
        return false;
      }
      tx.set(ref, updater(current));
      return true;
    });
  }

  async ping(): Promise<void> {
    await this.db.collection("plans").limit(1).get();
  }
}

// =============================================================================
// Offline Dev / Test Driver: Firestore-Compatible Local Document Store
// =============================================================================

export class LocalDocumentStore implements MentalistyStore {
  readonly driver = "local" as const;
  private readonly filePath: string | null;
  private data: Map<string, Record<string, unknown>> = new Map();

  constructor(filePath?: string | null) {
    this.filePath = filePath ?? null;
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.filePath) return;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as Record<string, Record<string, unknown>>;
        this.data = new Map(Object.entries(parsed));
      }
    } catch {
      this.data = new Map();
    }
  }

  private flushToDisk(): void {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const obj: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of this.data.entries()) {
      obj[k] = v;
    }
    const tmpPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(obj), "utf8");
    fs.renameSync(tmpPath, this.filePath);
  }

  async getDoc<T extends Record<string, unknown>>(
    docPath: string,
  ): Promise<T | null> {
    if (this.filePath) this.loadFromDisk();
    const row = this.data.get(normalizePath(docPath));
    return row ? (deepClone(row) as T) : null;
  }

  async setDoc<T extends Record<string, unknown>>(
    docPath: string,
    data: T,
  ): Promise<void> {
    if (this.filePath) this.loadFromDisk();
    this.data.set(normalizePath(docPath), deepClone(data));
    this.flushToDisk();
  }

  async updateDoc<T extends Record<string, unknown>>(
    docPath: string,
    patch: Partial<T>,
  ): Promise<void> {
    if (this.filePath) this.loadFromDisk();
    const key = normalizePath(docPath);
    const existing = this.data.get(key) ?? {};
    this.data.set(key, deepClone({ ...existing, ...patch }));
    this.flushToDisk();
  }

  async deleteDoc(docPath: string): Promise<void> {
    if (this.filePath) this.loadFromDisk();
    this.data.delete(normalizePath(docPath));
    this.flushToDisk();
  }

  async listCollection<T extends Record<string, unknown>>(
    collectionPath: string,
  ): Promise<Array<T & { id: string }>> {
    if (this.filePath) this.loadFromDisk();
    const prefix = `${normalizePath(collectionPath)}/`;
    const results: Array<T & { id: string }> = [];

    for (const [fullPath, value] of this.data.entries()) {
      if (!fullPath.startsWith(prefix)) continue;
      const remainder = fullPath.slice(prefix.length);
      // Only direct children of the collection (no nested subcollections)
      if (!remainder || remainder.includes("/")) continue;
      results.push({
        ...(deepClone(value) as T),
        id: remainder,
      });
    }

    return results;
  }

  async runConditionalUpdate<T extends Record<string, unknown>>(
    docPath: string,
    predicate: (current: T | null) => boolean,
    updater: (current: T | null) => T,
  ): Promise<boolean> {
    if (this.filePath) this.loadFromDisk();
    const key = normalizePath(docPath);
    const existing = this.data.get(key);
    const current = existing ? (deepClone(existing) as T) : null;
    if (!predicate(current)) {
      return false;
    }
    this.data.set(key, deepClone(updater(current)));
    this.flushToDisk();
    return true;
  }

  async ping(): Promise<void> {
    // Local store is always ready
  }
}

declare global {
  var __mentalistyStore: MentalistyStore | undefined;
}

export function createStore(options?: {
  mode?: BackendMode;
  localStorePath?: string | null;
}): MentalistyStore {
  const mode = options?.mode ?? resolveBackendMode();
  if (mode === "firebase") {
    return new FirestoreStore(getAdminFirestore());
  }

  const configuredPath =
    options?.localStorePath !== undefined
      ? options.localStorePath
      : process.env.LOCAL_STORE_PATH === "memory://"
        ? null
        : path.resolve(
            process.cwd(),
            process.env.LOCAL_STORE_PATH || ".data/local-firestore.json",
          );

  return new LocalDocumentStore(configuredPath);
}

export function getStore(): MentalistyStore {
  if (!globalThis.__mentalistyStore) {
    globalThis.__mentalistyStore = createStore();
  }
  return globalThis.__mentalistyStore;
}

export function setStoreForTesting(store: MentalistyStore | undefined): void {
  globalThis.__mentalistyStore = store;
}
