/**
 * Migration 004 — Per-Day Piece-Rate / Custom Wages on worker_attendance.
 *
 * Mirrors farm360_worker migration 010:
 *  - wage_type: 'DAILY' (default, uses worker_wage_history) or 'PIECE_RATE'
 *    (uses work_quantity * unit_rate or direct custom_wage_paise).
 *  - Backward-compatible: all existing rows default to wage_type = 'DAILY'.
 */
export const migration004 = [
  `ALTER TABLE worker_attendance ADD COLUMN wage_type TEXT NOT NULL DEFAULT 'DAILY' CHECK (wage_type IN ('DAILY','PIECE_RATE'))`,
  `ALTER TABLE worker_attendance ADD COLUMN work_quantity REAL CHECK (work_quantity IS NULL OR work_quantity > 0)`,
  `ALTER TABLE worker_attendance ADD COLUMN work_unit TEXT`,
  `ALTER TABLE worker_attendance ADD COLUMN unit_rate_paise INTEGER CHECK (unit_rate_paise IS NULL OR unit_rate_paise >= 0)`,
  `ALTER TABLE worker_attendance ADD COLUMN custom_wage_paise INTEGER CHECK (custom_wage_paise IS NULL OR custom_wage_paise >= 0)`,
];
