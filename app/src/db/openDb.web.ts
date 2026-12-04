import initSqlJs, { type Database } from 'sql.js';
import type { Db, SqlParam } from '@data';

const IDB_NAME = 'farm360_sqlite_db';
const IDB_STORE = 'files';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBytes(key: string): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result ? new Uint8Array(req.result) : null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function saveBytes(key: string, bytes: Uint8Array): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function queryRows(raw: Database, sql: string, params: SqlParam[] = []): any[] {
  const stmt = raw.prepare(sql);
  try {
    if (params.length) stmt.bind(params);
    const out: any[] = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    return out;
  } finally {
    stmt.free();
  }
}

/** Browser SQLite driver backed by sql.js (WASM) with automatic IndexedDB persistence. */
export async function openDb(name: string): Promise<Db> {
  const SQL = await initSqlJs({ locateFile: () => '/sql-wasm.wasm' });
  const saved = await loadBytes(name);
  const raw = saved ? new SQL.Database(saved) : new SQL.Database();
  raw.run('PRAGMA foreign_keys = ON;');

  let depth = 0;
  const persist = () => saveBytes(name, raw.export());

  return {
    async run(sql, params: SqlParam[] = []) {
      raw.run(sql, params);
      if (depth === 0) await persist();
    },
    async all(sql, params: SqlParam[] = []) {
      return queryRows(raw, sql, params);
    },
    async get(sql, params: SqlParam[] = []) {
      const rows = queryRows(raw, sql, params);
      return rows[0] ?? null;
    },
    async tx(fn) {
      if (depth > 0) return fn();
      depth++;
      raw.run('BEGIN');
      try {
        const r = await fn();
        raw.run('COMMIT');
        await persist();
        return r;
      } catch (e) {
        try { raw.run('ROLLBACK'); } catch { /* noop */ }
        throw e;
      } finally {
        depth--;
      }
    },
  };
}
