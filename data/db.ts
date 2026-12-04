/**
 * Minimal async DB interface the data layer depends on.
 * - Android app: implemented on top of expo-sqlite (app/src/db/expoDb.ts).
 * - Tests: implemented on top of node:sqlite (data/tests/nodeDb.ts).
 */
export type SqlParam = string | number | null;

export interface Db {
  run(sql: string, params?: SqlParam[]): Promise<void>;
  all<T = any>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = any>(sql: string, params?: SqlParam[]): Promise<T | null>;
  /** Runs fn inside a transaction; rolls back if fn throws. */
  tx<T>(fn: () => Promise<T>): Promise<T>;
}
