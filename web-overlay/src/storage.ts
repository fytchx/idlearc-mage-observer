import type { RawTelemetryEvent } from './adapters/adapter.interface';
import type { HighWaterMarks, SnapshotDiff } from '../../engine/src/types';
import { sanitize } from './sanitize';

const DB_NAME = 'idlearc_observer_db';
const DB_VERSION = 2;
const MAX_RAW_EVENTS = 400;
const MAX_BUILD_DIFFS = 150;

export interface StoredRawEvent {
  id?: number;
  t: number;
  kind: RawTelemetryEvent['kind'];
  src: string;
  bytes: number;
  data: unknown;
}

const STORES = [
  'raw_events',
  'rollups_1m',
  'builds',
  'build_diffs',
  'high_water_marks',
  'experiments',
  'calibration',
  'wiki_observations',
  'alerts_log',
] as const;

export class ObserverStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private rawCount = 0;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('raw_events')) {
          db.createObjectStore('raw_events', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('rollups_1m')) {
          db.createObjectStore('rollups_1m', { keyPath: 'minuteTs' });
        }
        if (!db.objectStoreNames.contains('builds')) {
          db.createObjectStore('builds', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('build_diffs')) {
          db.createObjectStore('build_diffs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('high_water_marks')) {
          db.createObjectStore('high_water_marks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('experiments')) {
          db.createObjectStore('experiments', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('calibration')) {
          db.createObjectStore('calibration', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('wiki_observations')) {
          db.createObjectStore('wiki_observations', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('alerts_log')) {
          db.createObjectStore('alerts_log', { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('raw_events', 'readonly');
          const cReq = tx.objectStore('raw_events').count();
          cReq.onsuccess = () => {
            this.rawCount = cReq.result || 0;
          };
        } catch {
          // Ignore count failure on open.
        }
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  async appendRaw(ev: RawTelemetryEvent): Promise<void> {
    try {
      const db = await this.open();
      const record: StoredRawEvent = {
        t: ev.t,
        kind: ev.kind,
        src: ev.src,
        bytes: ev.bytes,
        data: sanitize(ev.data),
      };
      await new Promise<void>((resolve) => {
        const tx = db.transaction('raw_events', 'readwrite');
        const store = tx.objectStore('raw_events');
        store.add(record);
        this.rawCount++;
        if (this.rawCount > MAX_RAW_EVENTS) {
          const toDelete = this.rawCount - MAX_RAW_EVENTS;
          let removed = 0;
          const curReq = store.openCursor();
          curReq.onsuccess = () => {
            const cur = curReq.result;
            if (cur && removed < toDelete) {
              cur.delete();
              removed++;
              this.rawCount--;
              cur.continue();
            }
          };
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Never break gameplay on storage failure.
    }
  }

  async appendDiff(diff: SnapshotDiff): Promise<void> {
    try {
      const db = await this.open();
      await new Promise<void>((resolve) => {
        const tx = db.transaction('build_diffs', 'readwrite');
        const store = tx.objectStore('build_diffs');
        store.put(sanitize(diff));
        const countReq = store.count();
        countReq.onsuccess = () => {
          if (countReq.result > MAX_BUILD_DIFFS) {
            const toDelete = countReq.result - MAX_BUILD_DIFFS;
            let removed = 0;
            const curReq = store.openCursor();
            curReq.onsuccess = () => {
              const cur = curReq.result;
              if (cur && removed < toDelete) {
                cur.delete();
                removed++;
                cur.continue();
              }
            };
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore storage errors.
    }
  }

  async saveHighWaterMarks(marks: HighWaterMarks): Promise<void> {
    try {
      const db = await this.open();
      await new Promise<void>((resolve) => {
        const tx = db.transaction('high_water_marks', 'readwrite');
        tx.objectStore('high_water_marks').put({ id: 'active', marks: sanitize(marks) });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore storage errors.
    }
  }

  async loadHighWaterMarks(): Promise<HighWaterMarks | null> {
    try {
      const db = await this.open();
      return await new Promise<HighWaterMarks | null>((resolve) => {
        const tx = db.transaction('high_water_marks', 'readonly');
        const req = tx.objectStore('high_water_marks').get('active');
        req.onsuccess = () => resolve((req.result?.marks as HighWaterMarks) || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async exportAll(): Promise<Record<string, unknown>> {
    const db = await this.open();
    const out: Record<string, unknown> = {
      db: DB_NAME,
      version: DB_VERSION,
      exportedAt: new Date().toISOString(),
    };
    for (const name of STORES) {
      out[name] = await new Promise<unknown[]>((resolve) => {
        const tx = db.transaction(name, 'readonly');
        const req = tx.objectStore(name).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
    }
    return out;
  }

  async getRawCount(): Promise<number> {
    return this.rawCount;
  }
}
