'use strict';

// Sandboxed IndexedDB storage for SnapUrgency cards & images.
// Photos never touch the system Photos album and auto-purge after 14 days in cold storage.
(function (root) {
  const DB_NAME = 'snap-urgency-db';
  const DB_VERSION = 1;
  const STORE = 'cards';
  const RETENTION_DAYS = 14;
  const RETENTION_MS = RETENTION_DAYS * 86400000;
  const SCHEMA_VERSION = 1;

  let memoryFallback = [];
  let usingMemory = false;
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        usingMemory = true;
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            const store = db.createObjectStore(STORE, { keyPath: 'id' });
            store.createIndex('createdAt', 'createdAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          usingMemory = true;
          resolve(null);
        };
        req.onblocked = () => {
          usingMemory = true;
          resolve(null);
        };
      } catch {
        usingMemory = true;
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function listCards() {
    const db = await openDB();
    if (!db || usingMemory) return memoryFallback.slice();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve(memoryFallback.slice());
      } catch {
        resolve(memoryFallback.slice());
      }
    });
  }

  async function putCard(card) {
    const record = { ...card, schemaVersion: SCHEMA_VERSION };
    const db = await openDB();
    if (!db || usingMemory) {
      const idx = memoryFallback.findIndex(c => c.id === record.id);
      if (idx >= 0) memoryFallback[idx] = record;
      else memoryFallback.push(record);
      return record;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => {
          memoryFallback.push(record);
          resolve(record);
        };
      } catch {
        memoryFallback.push(record);
        resolve(record);
      }
    });
  }

  async function deleteCard(id) {
    const db = await openDB();
    memoryFallback = memoryFallback.filter(c => c.id !== id);
    if (!db || usingMemory) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function clearAllCards() {
    const db = await openDB();
    memoryFallback = [];
    if (!db || usingMemory) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  // Delete every card whose age exceeds RETENTION_DAYS (14 days cold-storage hard purge).
  async function purgeExpired(nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const cards = await listCards();
    const expired = cards.filter(c => (now - (c.createdAt || now)) >= RETENTION_MS);
    for (const c of expired) await deleteCard(c.id);
    const active = cards.filter(c => (now - (c.createdAt || now)) < RETENTION_MS);
    return { active, purgedCount: expired.length };
  }

  function daysRemaining(card, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const age = Math.max(0, now - (card.createdAt || now));
    return Math.max(0, Math.ceil((RETENTION_MS - age) / 86400000));
  }

  function safeReadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.schemaVersion === SCHEMA_VERSION) {
        return parsed;
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  function safeWriteJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify({ ...value, schemaVersion: SCHEMA_VERSION }));
      return true;
    } catch {
      return false;
    }
  }

  const api = {
    RETENTION_DAYS,
    RETENTION_MS,
    SCHEMA_VERSION,
    isMemoryFallback: () => usingMemory,
    openDB,
    listCards,
    putCard,
    deleteCard,
    clearAllCards,
    purgeExpired,
    daysRemaining,
    safeReadJSON,
    safeWriteJSON
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SnapDB = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
