import type { FileRecord, ScanSession } from './types';

const DB_NAME = 'quiet-lens-dedupe';
const DB_VERSION = 1;
const SESSION_STORE = 'sessions';
const FILE_STORE = 'files';
const SESSION_INDEX = 'sessionId';

let databasePromise: Promise<IDBDatabase> | null = null;

function requestAsPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 请求失败'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 事务失败'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 事务中止'));
  });
}

export function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SESSION_STORE)) {
        database.createObjectStore(SESSION_STORE, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(FILE_STORE)) {
        const files = database.createObjectStore(FILE_STORE, { keyPath: 'key' });
        files.createIndex(SESSION_INDEX, 'sessionId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'));
  });

  return databasePromise;
}

export async function putSession(session: ScanSession): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(SESSION_STORE, 'readwrite');
  transaction.objectStore(SESSION_STORE).put(session);
  await transactionDone(transaction);
}

export async function getSession(id: string): Promise<ScanSession | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction(SESSION_STORE, 'readonly');
  const result = await requestAsPromise<ScanSession | undefined>(
    transaction.objectStore(SESSION_STORE).get(id),
  );
  await transactionDone(transaction);
  return result;
}

export async function listSessions(): Promise<ScanSession[]> {
  const database = await openDatabase();
  const transaction = database.transaction(SESSION_STORE, 'readonly');
  const sessions = await requestAsPromise<ScanSession[]>(
    transaction.objectStore(SESSION_STORE).getAll(),
  );
  await transactionDone(transaction);
  return sessions.sort((left, right) => right.updatedAt - left.updatedAt);
}

export async function deleteSession(id: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction([SESSION_STORE, FILE_STORE], 'readwrite');
  transaction.objectStore(SESSION_STORE).delete(id);
  const index = transaction.objectStore(FILE_STORE).index(SESSION_INDEX);
  const cursorRequest = index.openKeyCursor(IDBKeyRange.only(id));
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) return;
    transaction.objectStore(FILE_STORE).delete(cursor.primaryKey);
    cursor.continue();
  };
  await transactionDone(transaction);
}

export async function getSessionFiles(sessionId: string): Promise<FileRecord[]> {
  const database = await openDatabase();
  const transaction = database.transaction(FILE_STORE, 'readonly');
  const files = await requestAsPromise<FileRecord[]>(
    transaction.objectStore(FILE_STORE).index(SESSION_INDEX).getAll(IDBKeyRange.only(sessionId)),
  );
  await transactionDone(transaction);
  return files;
}

export async function putFiles(records: FileRecord[]): Promise<void> {
  if (records.length === 0) return;
  const database = await openDatabase();
  const batchSize = 256;
  for (let index = 0; index < records.length; index += batchSize) {
    const transaction = database.transaction(FILE_STORE, 'readwrite');
    const store = transaction.objectStore(FILE_STORE);
    for (const record of records.slice(index, index + batchSize)) store.put(record);
    await transactionDone(transaction);
  }
}

export async function clearSessionFiles(sessionId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(FILE_STORE, 'readwrite');
  const index = transaction.objectStore(FILE_STORE).index(SESSION_INDEX);
  const cursorRequest = index.openKeyCursor(IDBKeyRange.only(sessionId));
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) return;
    transaction.objectStore(FILE_STORE).delete(cursor.primaryKey);
    cursor.continue();
  };
  await transactionDone(transaction);
}

export async function countSessionFiles(sessionId: string): Promise<number> {
  const database = await openDatabase();
  const transaction = database.transaction(FILE_STORE, 'readonly');
  const count = await requestAsPromise<number>(
    transaction.objectStore(FILE_STORE).index(SESSION_INDEX).count(IDBKeyRange.only(sessionId)),
  );
  await transactionDone(transaction);
  return count;
}
