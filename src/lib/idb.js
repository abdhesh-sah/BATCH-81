// Lightweight Promise-based IndexedDB wrapper with safe in-memory fallback.
const DB_NAME = 'ACEM-2081-hub-v1';
const DB_VERSION = 1;
const STORES = ['photos', 'notes', 'profiles', 'kv'];

const mem = new Map(STORES.map((s) => [s, new Map()]));
let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, name === 'kv' ? { keyPath: 'key' } : { keyPath: 'id' });
          }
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

function txRun(storeName, mode, fn) {
  return openDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

export async function idbGetAll(storeName) {
  const res = await txRun(storeName, 'readonly', (s) => s.getAll());
  if (res !== null) return res;
  return [...(mem.get(storeName)?.values() || [])];
}

export async function idbGet(storeName, key) {
  const res = await txRun(storeName, 'readonly', (s) => s.get(key));
  if (res !== null && res !== undefined) return res;
  return mem.get(storeName)?.get(key) ?? null;
}

export async function idbPut(storeName, value) {
  const key = storeName === 'kv' ? value.key : value.id;
  mem.get(storeName)?.set(key, value);
  await txRun(storeName, 'readwrite', (s) => s.put(value));
  return value;
}

export async function idbDelete(storeName, key) {
  mem.get(storeName)?.delete(key);
  await txRun(storeName, 'readwrite', (s) => s.delete(key));
}
