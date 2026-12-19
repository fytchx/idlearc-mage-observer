import type { CatalogEntry, SnapshotRecord } from './collector';

const DB_NAME = 'aetherlens_collector_v1';
const DB_VERSION = 1;
const STORE_CATALOG = 'catalog';
const STORE_SNAPSHOTS = 'snapshots';
const BASELINE_KEY = 'aetherlens_collector_baseline_v1';

const FLUSH_INTERVAL_MS = 5000;
const FLUSH_BATCH_CAP = 25;

/**
 * Throttled IndexedDB batch writer for collector state + localStorage baseline
 * for detecting new/changed keys across exports.
 */
export class CollectorStorage {
  private dbPromise: Promise<IDBDatabase | null>;
  private pendingCatalog = new Map<string, CatalogEntry>();
  private pendingSnapshots: SnapshotRecord[] = [];
  private timer: number | null = null;

  constructor() {
    this.dbPromise = this.openDb();
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_CATALOG)) {
            db.createObjectStore(STORE_CATALOG, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
            db.createObjectStore(STORE_SNAPSHOTS, { autoIncrement: true });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  enqueue(catalogEntries: CatalogEntry[], snapshot?: SnapshotRecord): void {
    for (const entry of catalogEntries) {
      this.pendingCatalog.set(entry.key, entry);
    }
    if (snapshot) {
      this.pendingSnapshots.push(snapshot);
    }

    if (this.pendingCatalog.size + this.pendingSnapshots.length >= FLUSH_BATCH_CAP) {
      void this.flush();
      return;
    }

    if (this.timer === null && typeof window !== 'undefined') {
      this.timer = window.setTimeout(() => {
        this.timer = null;
        void this.flush();
      }, FLUSH_INTERVAL_MS);
    }
  }

  async flush(): Promise<void> {
    if (this.timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.pendingCatalog.size === 0 && this.pendingSnapshots.length === 0) return;

    const db = await this.dbPromise;
    const catBatch = [...this.pendingCatalog.values()];
    const snapBatch = [...this.pendingSnapshots];
    this.pendingCatalog.clear();
    this.pendingSnapshots = [];

    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_CATALOG, STORE_SNAPSHOTS], 'readwrite');
        const catStore = tx.objectStore(STORE_CATALOG);
        for (const c of catBatch) catStore.put(c);
        const snapStore = tx.objectStore(STORE_SNAPSHOTS);
        for (const s of snapBatch) snapStore.add(s);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async clear(): Promise<void> {
    this.pendingCatalog.clear();
    this.pendingSnapshots = [];
    const db = await this.dbPromise;
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_CATALOG, STORE_SNAPSHOTS], 'readwrite');
        tx.objectStore(STORE_CATALOG).clear();
        tx.objectStore(STORE_SNAPSHOTS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  loadBaseline(): Record<string, string[]> | null {
    try {
      const raw = localStorage.getItem(BASELINE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as Record<string, string[]>;
    } catch {
      return null;
    }
  }

  saveBaseline(baseline: Record<string, string[]>): void {
    try {
      localStorage.setItem(BASELINE_KEY, JSON.stringify(baseline));
    } catch {
      // Ignore quota errors.
    }
  }
}
