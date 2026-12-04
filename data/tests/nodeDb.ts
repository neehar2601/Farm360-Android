import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlParam } from '../db';
import { migrate } from '../../db';

/** node:sqlite-backed Db used only by tests (mirrors the expo-sqlite adapter semantics). */
export function nodeDb(): Db {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  let depth = 0;
  const db: Db = {
    async run(sql, params: SqlParam[] = []) { raw.prepare(sql).run(...params); },
    async all(sql, params: SqlParam[] = []) { return raw.prepare(sql).all(...params) as any[]; },
    async get(sql, params: SqlParam[] = []) { return (raw.prepare(sql).get(...params) as any) ?? null; },
    async tx(fn) {
      if (depth > 0) return fn();
      depth++; raw.exec('BEGIN');
      try { const r = await fn(); raw.exec('COMMIT'); return r; }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
      finally { depth--; }
    },
  };
  return db;
}

export async function freshDb() {
  const db = nodeDb();
  await migrate(db);
  return db;
}
