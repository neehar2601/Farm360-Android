/**
 * Migration 005 — Manual Equipment Rentals & Hired Service Expenses (service_payments).
 *
 * Mirrors farm360_farm migration 009:
 *  - Lets farmers log direct machine/harvester/tractor rentals or hired services
 *    (with optional qty × unit_rate, crop_id, activity_type, payment_method, notes).
 *  - Flows automatically into Finance summary, Transactions ledger, Crop P&L, and
 *    Dashboard 6-month expense trend.
 */
export const migration005 = [
  `CREATE TABLE service_payments (
     id              TEXT PRIMARY KEY,
     farm_id         TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     source_type     TEXT NOT NULL DEFAULT 'EQUIPMENT_RENTAL' CHECK (source_type IN ('MARKETPLACE','EQUIPMENT_RENTAL','HIRED_SERVICE')),
     sp_name         TEXT NOT NULL,
     service_name    TEXT NOT NULL,
     amount_paise    INTEGER NOT NULL CHECK (amount_paise > 0),
     payment_method  TEXT NOT NULL DEFAULT 'CASH',
     paid_date       TEXT NOT NULL,
     crop_id         TEXT REFERENCES crops(id) ON DELETE SET NULL,
     activity_type   TEXT,
     quantity        REAL CHECK (quantity IS NULL OR quantity > 0),
     unit            TEXT,
     unit_rate_paise INTEGER CHECK (unit_rate_paise IS NULL OR unit_rate_paise >= 0),
     notes           TEXT,
     created_at      TEXT NOT NULL
   )`,
  `CREATE INDEX idx_service_payments_farm_date ON service_payments (farm_id, paid_date DESC)`,
  `CREATE INDEX idx_service_payments_farm_crop ON service_payments (farm_id, crop_id)`,
];
