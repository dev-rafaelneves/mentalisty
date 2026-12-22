import {
  collection,
  deleteDoc as fsDeleteDoc,
  doc,
  getDoc as fsGetDoc,
  getDocs,
  query,
  setDoc as fsSetDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { getFirebaseClientDb } from "./client";

export interface CollectionEqualityFilter {
  field: string;
  value: string | number | boolean | null;
}

export interface MentalistyStore {
  readonly driver: "firestore-client" | "memory";
  getDoc<T extends Record<string, unknown>>(docPath: string): Promise<T | null>;
  setDoc<T extends Record<string, unknown>>(docPath: string, data: T): Promise<void>;
  updateDoc<T extends Record<string, unknown>>(
    docPath: string,
    patch: Partial<T>,
  ): Promise<void>;
  deleteDoc(docPath: string): Promise<void>;
  listCollection<T extends Record<string, unknown>>(
    collectionPath: string,
    filters?: CollectionEqualityFilter[],
  ): Promise<Array<T & { id: string }>>;
}

function normalizePath(p: string): string {
  return p.replace(/^\/+|\/+$/g, "");
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as T;
}

// =============================================================================
// Production Driver: Firebase Client Web SDK (100% Spark Plan)
// =============================================================================

export class ClientFirestoreStore implements MentalistyStore {
  readonly driver = "firestore-client" as const;
  private readonly db: Firestore;

  constructor(db: Firestore) {
    this.db = db;
  }

  async getDoc<T extends Record<string, unknown>>(
    docPath: string,
  ): Promise<T | null> {
    const snap = await fsGetDoc(doc(this.db, normalizePath(docPath)));
    if (!snap.exists()) return null;
    return snap.data() as T;
  }

  async setDoc<T extends Record<string, unknown>>(
    docPath: string,
    data: T,
  ): Promise<void> {
    await fsSetDoc(doc(this.db, normalizePath(docPath)), stripUndefined(data));
  }

  async updateDoc<T extends Record<string, unknown>>(
    docPath: string,
    patch: Partial<T>,
  ): Promise<void> {
    await fsSetDoc(
      doc(this.db, normalizePath(docPath)),
      stripUndefined(patch as Record<string, unknown>),
      { merge: true },
    );
  }

  async deleteDoc(docPath: string): Promise<void> {
    await fsDeleteDoc(doc(this.db, normalizePath(docPath)));
  }

  async listCollection<T extends Record<string, unknown>>(
    collectionPath: string,
    filters?: CollectionEqualityFilter[],
  ): Promise<Array<T & { id: string }>> {
    const colRef = collection(this.db, normalizePath(collectionPath));
    const snap =
      filters && filters.length > 0
        ? await getDocs(
            query(
              colRef,
              ...filters.map((f) => where(f.field, "==", f.value)),
            ),
          )
        : await getDocs(colRef);
    return snap.docs.map((d) => ({
      ...(d.data() as T),
      id: d.id,
    }));
  }
}

// =============================================================================
// Offline Test Driver: In-Memory Firestore-Compatible Document Store
// =============================================================================

export class MemoryDocumentStore implements MentalistyStore {
  readonly driver = "memory" as const;
  private data: Map<string, Record<string, unknown>> = new Map();

  async getDoc<T extends Record<string, unknown>>(
    docPath: string,
  ): Promise<T | null> {
    const row = this.data.get(normalizePath(docPath));
    return row ? (structuredClone(row) as T) : null;
  }

  async setDoc<T extends Record<string, unknown>>(
    docPath: string,
    data: T,
  ): Promise<void> {
    this.data.set(normalizePath(docPath), structuredClone(stripUndefined(data)));
  }

  async updateDoc<T extends Record<string, unknown>>(
    docPath: string,
    patch: Partial<T>,
  ): Promise<void> {
    const key = normalizePath(docPath);
    const existing = this.data.get(key) ?? {};
    this.data.set(
      key,
      structuredClone({ ...existing, ...stripUndefined(patch as Record<string, unknown>) }),
    );
  }

  async deleteDoc(docPath: string): Promise<void> {
    this.data.delete(normalizePath(docPath));
  }

  async listCollection<T extends Record<string, unknown>>(
    collectionPath: string,
    filters?: CollectionEqualityFilter[],
  ): Promise<Array<T & { id: string }>> {
    const prefix = `${normalizePath(collectionPath)}/`;
    const results: Array<T & { id: string }> = [];

    for (const [fullPath, value] of this.data.entries()) {
      if (!fullPath.startsWith(prefix)) continue;
      const remainder = fullPath.slice(prefix.length);
      if (!remainder || remainder.includes("/")) continue;
      if (
        filters &&
        filters.length > 0 &&
        !filters.every((f) => value[f.field] === f.value)
      ) {
        continue;
      }
      results.push({
        ...(structuredClone(value) as T),
        id: remainder,
      });
    }

    return results;
  }
}

let cachedClientStore: MentalistyStore | null = null;

export function getStore(): MentalistyStore {
  if (!cachedClientStore) {
    cachedClientStore = new ClientFirestoreStore(getFirebaseClientDb());
  }
  return cachedClientStore;
}
