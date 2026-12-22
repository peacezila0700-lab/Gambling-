const IDB_DB_NAME = 'bangkok_grand_save_v1';
const IDB_STORE_NAME = 'kv';
const IDB_KEY_STATE = 'game_state';
const IDB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
let writeChain: Promise<void> = Promise.resolve();

function openSaveDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/**
 * Persists a serialized game state snapshot asynchronously into IndexedDB off the main UI frame.
 * Coalesces sequential writes safely without blocking rendering or touch input.
 */
export function writeGameStateIdbAsync<T>(state: T): Promise<void> {
  writeChain = writeChain
    .then(async () => {
      const db = await openSaveDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
          tx.objectStore(IDB_STORE_NAME).put(state, IDB_KEY_STATE);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    })
    .catch(() => {
      // Non-fatal; synchronous emergency localStorage flush remains intact on exit
    });
  return writeChain;
}

/**
 * Reads the latest game state snapshot from IndexedDB if available.
 */
export async function readGameStateIdbAsync<T>(): Promise<T | null> {
  const db = await openSaveDb();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_STORE_NAME).get(IDB_KEY_STATE);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
