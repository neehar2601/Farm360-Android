import type { Db } from './db';
import { profileRepo, farmsRepo } from './farms';
import { cropsRepo } from './crops';
import { inventoryRepo } from './inventory';
import { financeRepo } from './finance';
import { dashboardRepo } from './dashboard';
import { workersRepo } from './workers';

export * from './db';
export * from './util';
export * from './farms';
export * from './crops';
export * from './inventory';
export * from './finance';
export * from './dashboard';
export * from './workers';
export * from './demoSeed';

/** One entry point exposing every repository bound to a database. */
export function createRepos(db: Db) {
  return {
    profile: profileRepo(db),
    farms: farmsRepo(db),
    crops: cropsRepo(db),
    inventory: inventoryRepo(db),
    finance: financeRepo(db),
    dashboard: dashboardRepo(db),
    workers: workersRepo(db),
  };
}
export type Repos = ReturnType<typeof createRepos>;
