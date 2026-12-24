// @ts-check
// Local storage: IndexedDB, or memory when it cannot be opened. createMemoryStore has no browser needs.

const boxKey = (/** @type {number} */ epoch, /** @type {string} */ cid) => `${epoch}:${cid}`;

export function createMemoryStore() {
  const characters = new Map();
  const boxes = new Map();
  return {
    persistent: false,
    characters: {
      async all() { return [...characters.values()].map((c) => structuredClone(c)); },
      async get(/** @type {string} */ id) { return structuredClone(characters.get(id) ?? null); },
      async put(/** @type {any} */ c) { characters.set(c.id, structuredClone(c)); },
      async delete(/** @type {string} */ id) { characters.delete(id); },
    },
    boxes: {
      async get(/** @type {number} */ epoch, /** @type {string} */ cid) { return boxes.get(boxKey(epoch, cid)) ?? null; },
      async put(/** @type {any} */ r) { boxes.set(boxKey(r.epoch, r.cid), { ...r }); },
    },
  };
}

export async function openStore() {
  /** @type {IDBDatabase} */
  let db;
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('turnkeep', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('characters', { keyPath: 'id' });
        req.result.createObjectStore('boxes', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
  } catch {
    return createMemoryStore();
  }
  const run = (/** @type {string} */ name, /** @type {IDBTransactionMode} */ mode, /** @type {(s:IDBObjectStore)=>IDBRequest} */ fn) =>
    new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const req = fn(tx.objectStore(name));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  let asked = false;
  return {
    persistent: true,
    characters: {
      all: () => run('characters', 'readonly', (s) => s.getAll()),
      get: async (/** @type {string} */ id) => (await run('characters', 'readonly', (s) => s.get(id))) ?? null,
      async put(/** @type {any} */ c) {
        await run('characters', 'readwrite', (s) => s.put(c));
        if (!asked) {
          asked = true;
          navigator.storage?.persist?.().catch(() => {});
        }
      },
      delete: (/** @type {string} */ id) => run('characters', 'readwrite', (s) => s.delete(id)),
    },
    boxes: {
      get: async (/** @type {number} */ epoch, /** @type {string} */ cid) =>
        (await run('boxes', 'readonly', (s) => s.get(boxKey(epoch, cid)))) ?? null,
      put: (/** @type {any} */ r) => run('boxes', 'readwrite', (s) => s.put({ ...r, key: boxKey(r.epoch, r.cid) })),
    },
  };
}
