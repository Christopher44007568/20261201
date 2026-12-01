import type { Checkpoint, DetectorState, RepairRecord } from '../core/types';
import type { DataSource } from '../worker/protocol';

/** 持久化会话：刷新页面后仍可从断点恢复（文件模式需重新选择同一文件） */
export interface StoredSession {
  id: string;
  name: string;
  source: DataSource;
  createdAt: number;
  updatedAt: number;
  /** 最近一次进度对应的状态（取消时也会保存） */
  state: DetectorState;
  checkpoints: Checkpoint[];
  repairs: RepairRecord[];
  status: 'running' | 'canceled' | 'done';
}

const DB_NAME = 'event-repair-console';
const DB_VERSION = 1;
const STORE = 'sessions';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = fn(transaction.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

export async function saveSession(session: StoredSession): Promise<void> {
  session.updatedAt = Date.now();
  await tx('readwrite', (store) => store.put(session));
}

export async function loadSession(id: string): Promise<StoredSession | undefined> {
  return tx('readonly', (store) => store.get(id) as IDBRequest<StoredSession | undefined>);
}

export async function listSessions(): Promise<StoredSession[]> {
  const all = await tx(
    'readonly',
    (store) => store.getAll() as IDBRequest<StoredSession[]>,
  );
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteSession(id: string): Promise<void> {
  await tx('readwrite', (store) => store.delete(id));
}
