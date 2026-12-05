import type { Db } from '../data/db';
import { migration001 } from './migrations/001_init';
import { migration002 } from './migrations/002_workers';
import { migration003 } from './migrations/003_crop_processing';
import { migration004 } from './migrations/004_worker_piece_rate';
import { migration005 } from './migrations/005_service_expenses';

/** Ordered list of migrations. Index + 1 === schema version stored in PRAGMA user_version. */
export const MIGRATIONS: string[][] = [migration001, migration002, migration003, migration004, migration005];

export const DB_NAME = 'farm360.db';

/** Applies any pending migrations. Safe to call on every app start. */
export async function migrate(db: Db): Promise<number> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  for (; version < MIGRATIONS.length; version++) {
    await db.tx(async () => {
      for (const stmt of MIGRATIONS[version]) await db.run(stmt);
    });
    await db.run(`PRAGMA user_version = ${version + 1}`);
  }
  return version;
}
