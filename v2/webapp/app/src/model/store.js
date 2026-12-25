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
      /** All or none. */
      async putAll(/** @type {any[]} */ list) { for (const c of structuredClone(list)) characters.set(c.id, c); },
      async delete(/** @type {string} */ id) { characters.delete(id); },
    },
    boxes: {
      async get(/** @type {number} */ epoch, /** @type {string} */ cid) { return boxes.get(boxKey(epoch, cid)) ?? null; },
      /** Adds to what is remembered: the revision seen and the log position are written at different times. */
      async put(/** @type {any} */ r) { boxes.set(boxKey(r.epoch, r.cid), { ...boxes.get(boxKey(r.epoch, r.cid)), ...r }); },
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
  const askToPersist = () => {
    if (asked) return;
    asked = true;
    navigator.storage?.persist?.().catch(() => {});
  };
  return {
    persistent: true,
    characters: {
      all: () => run('characters', 'readonly', (s) => s.getAll()),
      get: async (/** @type {string} */ id) => (await run('characters', 'readonly', (s) => s.get(id))) ?? null,
      async put(/** @type {any} */ c) {
        await run('characters', 'readwrite', (s) => s.put(c));
        askToPersist();
      },
      /** All or none: one transaction. */
      async putAll(/** @type {any[]} */ list) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('characters', 'readwrite');
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error ?? new Error('storage error'));
          try {
            for (const c of list) tx.objectStore('characters').put(c);
          } catch (e) {
            tx.abort();
            reject(e);
          }
        });
        askToPersist();
      },
      delete: (/** @type {string} */ id) => run('characters', 'readwrite', (s) => s.delete(id)),
    },
    boxes: {
      get: async (/** @type {number} */ epoch, /** @type {string} */ cid) =>
        (await run('boxes', 'readonly', (s) => s.get(boxKey(epoch, cid)))) ?? null,
      async put(/** @type {any} */ r) {
        const key = boxKey(r.epoch, r.cid);
        const old = await run('boxes', 'readonly', (s) => s.get(key));
        await run('boxes', 'readwrite', (s) => s.put({ ...old, ...r, key }));
      },
    },
  };
}
