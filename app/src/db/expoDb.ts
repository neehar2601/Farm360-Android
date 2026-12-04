import * as SQLite from 'expo-sqlite';
import type { Db, SqlParam } from '@data';

/** Adapts expo-sqlite to the data layer's `Db` interface. */
export async function openExpoDb(name: string): Promise<Db> {
  const raw = await SQLite.openDatabaseAsync(name);
  await raw.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  let depth = 0;
  const db: Db = {
    async run(sql, params: SqlParam[] = []) { await raw.runAsync(sql, params); },
    async all(sql, params: SqlParam[] = []) { return (await raw.getAllAsync(sql, params)) as any[]; },
    async get(sql, params: SqlParam[] = []) { return ((await raw.getFirstAsync(sql, params)) as any) ?? null; },
    async tx(fn) {
      if (depth > 0) return fn(); // nested calls join the outer transaction
      depth++;
      await raw.execAsync('BEGIN');
      try {
        const r = await fn();
        await raw.execAsync('COMMIT');
        return r;
      } catch (e) {
        await raw.execAsync('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
  };
  return db;
}
