/**
 * Migration 002 — Per-farm workers, effective-dated wage history, daily attendance,
 * and payroll transactions (Settle-and-Lock + Carryforward model).
 *
 * Mirrors farm360_worker migrations 001–009, collapsed into single-device SQLite:
 *  - Per-farm worker ownership (migration 009): each worker row belongs to one farm.
 *  - Money stored as INTEGER paise (1 INR = 100 paise).
 *  - Dates stored as ISO-8601 TEXT (YYYY-MM-DD); timestamps as ISO-8601 UTC TEXT.
 *  - Initial wage rate is always seeded in worker_wage_history at '1970-01-01'.
 */
export const migration002 = [
  `CREATE TABLE workers (
     id                     TEXT PRIMARY KEY,
     farm_id                TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     worker_code            TEXT,
     name                   TEXT NOT NULL,
     role                   TEXT,
     contact                TEXT,
     skills                 TEXT,
     location               TEXT,
     per_day_salary_paise   INTEGER NOT NULL DEFAULT 0 CHECK (per_day_salary_paise >= 0),
     loan_balance_paise     INTEGER NOT NULL DEFAULT 0 CHECK (loan_balance_paise >= 0),
     deposit_balance_paise  INTEGER NOT NULL DEFAULT 0 CHECK (deposit_balance_paise >= 0),
     settled_through        TEXT,
     is_active              INTEGER NOT NULL DEFAULT 1,
     inactive_since         TEXT,
     inactive_notes         TEXT,
     created_at             TEXT NOT NULL,
     updated_at             TEXT NOT NULL
   )`,
  `CREATE INDEX idx_workers_farm_active ON workers (farm_id, is_active)`,
  `CREATE INDEX idx_workers_farm_contact ON workers (farm_id, contact)`,

  `CREATE TABLE worker_wage_history (
     id                   TEXT PRIMARY KEY,
     worker_id            TEXT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
     farm_id              TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     per_day_salary_paise INTEGER NOT NULL CHECK (per_day_salary_paise >= 0),
     effective_from       TEXT NOT NULL,
     created_at           TEXT NOT NULL,
     UNIQUE (worker_id, farm_id, effective_from)
   )`,
  `CREATE INDEX idx_wage_history_lookup ON worker_wage_history (worker_id, farm_id, effective_from DESC)`,

  `CREATE TABLE worker_attendance (
     id            TEXT PRIMARY KEY,
     worker_id     TEXT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
     farm_id       TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     crop_id       TEXT REFERENCES crops(id) ON DELETE SET NULL,
     date          TEXT NOT NULL,
     status        TEXT NOT NULL CHECK (status IN ('P','H','A')),
     activity_type TEXT NOT NULL DEFAULT 'GENERAL',
     created_at    TEXT NOT NULL,
     UNIQUE (worker_id, farm_id, date)
   )`,
  `CREATE INDEX idx_att_farm_date ON worker_attendance (farm_id, date DESC)`,
  `CREATE INDEX idx_att_worker_date ON worker_attendance (worker_id, date DESC)`,
  `CREATE INDEX idx_att_farm_crop ON worker_attendance (farm_id, crop_id)`,
  `CREATE INDEX idx_att_farm_activity ON worker_attendance (farm_id, activity_type)`,

  `CREATE TABLE worker_transactions (
     id                      TEXT PRIMARY KEY,
     worker_id               TEXT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
     farm_id                 TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     type                    TEXT NOT NULL CHECK (type IN ('ADVANCE','LOAN_SETTLEMENT','SALARY_ACCRUAL','PAYOUT','BONUS','ADJUSTMENT')),
     activity_type           TEXT,
     amount_paise            INTEGER NOT NULL DEFAULT 0,
     gross_salary_paise      INTEGER NOT NULL DEFAULT 0,
     loan_deducted_paise     INTEGER NOT NULL DEFAULT 0,
     carry_forward_out_paise INTEGER NOT NULL DEFAULT 0,
     worked_days             REAL NOT NULL DEFAULT 0,
     from_date               TEXT,
     to_date                 TEXT,
     payment_date            TEXT NOT NULL,
     payment_mode            TEXT NOT NULL DEFAULT 'CASH',
     notes                   TEXT,
     created_at              TEXT NOT NULL
   )`,
  `CREATE INDEX idx_wtx_farm_date ON worker_transactions (farm_id, payment_date DESC)`,
  `CREATE INDEX idx_wtx_worker ON worker_transactions (worker_id, payment_date DESC)`,
  `CREATE INDEX idx_wtx_type ON worker_transactions (farm_id, type)`,
];
