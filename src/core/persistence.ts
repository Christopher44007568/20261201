import type { WorkspaceState } from './types';

const DB_NAME = 'manuscript-review-workspace';
const DB_VERSION = 1;
const STORE = 'kv';
const STATE_KEY = 'workspace-state';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export async function saveState(state: WorkspaceState): Promise<void> {
  await withStore('readwrite', (store) => store.put(state, STATE_KEY));
}

export async function loadState(): Promise<WorkspaceState | null> {
  const result = await withStore<WorkspaceState | undefined>('readonly', (store) =>
    store.get(STATE_KEY)
  );
  return result ?? null;
}
export async function clearState(): Promise<void> {
  await withStore('readwrite', (store) => store.delete(STATE_KEY));
}

export async function saveMarker<T>(key: string, marker: T): Promise<void> {
  await withStore('readwrite', (store) => store.put(marker, key));
}

export async function loadMarker<T>(key: string): Promise<T | null> {
  const result = await withStore<T | undefined>('readonly', (store) => store.get(key));
  return result ?? null;
}

export async function deleteMarker(key: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(key));
}

/** 防抖持久化器：状态高频变化时合并写入，页面隐藏/关闭前立即 flush */
export class StatePersister {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: WorkspaceState | null = null;
  private flushing = false;

  constructor(
    private readonly delayMs = 300,
    private readonly writer: (state: WorkspaceState) => Promise<void> = saveState
  ) {
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => {
        void this.flush();
      });
    }
  }

  schedule(state: WorkspaceState): void {
    this.pending = state;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.pending || this.flushing) return;
    this.flushing = true;
    const snapshot = this.pending;
    this.pending = null;
    try {
      await this.writer(snapshot);
    } finally {
      this.flushing = false;
      if (this.pending) void this.flush();
    }
  }
}
