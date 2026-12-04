/**
 * Migration 001 — Initial standalone SQLite schema for Farm360 Android.
 *
 * Derived from the server-side `farm360_farm` PostgreSQL schema, simplified for a
 * single-user, on-device database:
 *   - No user_id / ownership columns (one local farmer per device).
 *   - UUIDs are generated in app code and stored as TEXT.
 *   - Dates are ISO-8601 TEXT (YYYY-MM-DD); timestamps are ISO-8601 UTC TEXT.
 *   - Money is stored as INTEGER paise (1 INR = 100 paise) to avoid float drift.
 *   - No cache tables / triggers: aggregates are computed with indexed queries.
 *
 * Every table has `updated_at` and `deleted_at`-style fields where useful so that a
 * future cloud-sync layer can be added without reshaping the schema.
 */
export const migration001 = [
  `CREATE TABLE profile (
     id             INTEGER PRIMARY KEY CHECK (id = 1),
     name           TEXT NOT NULL DEFAULT '',
     phone          TEXT,
     email          TEXT,
     village        TEXT,
     language       TEXT NOT NULL DEFAULT 'en',
     pin_hash       TEXT,
     biometric_lock INTEGER NOT NULL DEFAULT 0,
     active_farm_id TEXT,
     created_at     TEXT NOT NULL,
     updated_at     TEXT NOT NULL
   )`,

  `CREATE TABLE farms (
     id              TEXT PRIMARY KEY,
     name            TEXT NOT NULL,
     location        TEXT NOT NULL,
     total_area      REAL CHECK (total_area IS NULL OR total_area > 0),
     area_unit       TEXT NOT NULL DEFAULT 'acres' CHECK (area_unit IN ('acres','hectares')),
     is_active       INTEGER NOT NULL DEFAULT 1,
     deleted_at      TEXT,
     deletion_reason TEXT,
     created_at      TEXT NOT NULL,
     updated_at      TEXT NOT NULL
   )`,

  `CREATE TABLE crops (
     id                    TEXT PRIMARY KEY,
     farm_id               TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     name                  TEXT NOT NULL,
     variety               TEXT,
     crop_type             TEXT NOT NULL DEFAULT 'seasonal' CHECK (crop_type IN ('seasonal','perennial')),
     harvest_unit          TEXT NOT NULL DEFAULT 'kg',
     area_planted          REAL,
     area_unit             TEXT NOT NULL DEFAULT 'acres' CHECK (area_unit IN ('acres','hectares')),
     planting_date         TEXT NOT NULL,
     expected_harvest_date TEXT,
     is_archived           INTEGER NOT NULL DEFAULT 0,
     notes                 TEXT,
     created_at            TEXT NOT NULL,
     updated_at            TEXT NOT NULL
   )`,
  `CREATE INDEX idx_crops_farm_archived ON crops (farm_id, is_archived)`,

  `CREATE TABLE crop_harvests (
     id           TEXT PRIMARY KEY,
     farm_id      TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     crop_id      TEXT NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
     quantity     REAL NOT NULL CHECK (quantity > 0),
     unit         TEXT NOT NULL CHECK (length(trim(unit)) > 0),
     grade        TEXT NOT NULL DEFAULT 'Unsegregated',
     harvest_date TEXT NOT NULL,
     notes        TEXT,
     created_at   TEXT NOT NULL
   )`,
  `CREATE INDEX idx_crop_harvests_crop ON crop_harvests (crop_id)`,
  `CREATE INDEX idx_crop_harvests_farm_date ON crop_harvests (farm_id, harvest_date DESC)`,

  `CREATE TABLE crop_segregations (
     id           TEXT PRIMARY KEY,
     farm_id      TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     crop_id      TEXT NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
     source_grade TEXT NOT NULL DEFAULT 'Unsegregated',
     target_grade TEXT NOT NULL,
     quantity     REAL NOT NULL CHECK (quantity > 0),
     unit         TEXT NOT NULL CHECK (length(trim(unit)) > 0),
     date         TEXT NOT NULL,
     created_at   TEXT NOT NULL
   )`,
  `CREATE INDEX idx_crop_segregations_crop ON crop_segregations (crop_id)`,

  `CREATE TABLE crop_sales (
     id                 TEXT PRIMARY KEY,
     farm_id            TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     crop_id            TEXT NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
     grade              TEXT NOT NULL DEFAULT 'Unsegregated',
     quantity           REAL NOT NULL CHECK (quantity > 0),
     unit               TEXT NOT NULL CHECK (length(trim(unit)) > 0),
     unit_price_paise   INTEGER NOT NULL CHECK (unit_price_paise > 0),
     total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise > 0),
     buyer_name         TEXT,
     sale_date          TEXT NOT NULL,
     notes              TEXT,
     created_at         TEXT NOT NULL
   )`,
  `CREATE INDEX idx_crop_sales_farm_date ON crop_sales (farm_id, sale_date DESC)`,
  `CREATE INDEX idx_crop_sales_crop ON crop_sales (crop_id)`,

  `CREATE TABLE inventory_categories (
     id         TEXT PRIMARY KEY,
     farm_id    TEXT REFERENCES farms(id) ON DELETE CASCADE,
     name       TEXT NOT NULL,
     is_default INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     CHECK ((is_default = 1 AND farm_id IS NULL) OR (is_default = 0 AND farm_id IS NOT NULL))
   )`,

  `CREATE TABLE inventory_items (
     id                   TEXT PRIMARY KEY,
     farm_id              TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     category_id          TEXT NOT NULL REFERENCES inventory_categories(id) ON DELETE RESTRICT,
     name                 TEXT NOT NULL,
     unit                 TEXT NOT NULL,
     current_quantity     REAL NOT NULL DEFAULT 0 CHECK (current_quantity >= 0),
     avg_unit_cost_paise  INTEGER NOT NULL DEFAULT 0,
     notes                TEXT,
     created_at           TEXT NOT NULL,
     updated_at           TEXT NOT NULL
   )`,
  `CREATE INDEX idx_inventory_items_farm_cat ON inventory_items (farm_id, category_id)`,

  `CREATE TABLE inventory_transactions (
     id                 TEXT PRIMARY KEY,
     farm_id            TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
     item_id            TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
     crop_id            TEXT REFERENCES crops(id) ON DELETE SET NULL,
     type               TEXT NOT NULL CHECK (type IN ('buy','sell','use')),
     activity_type      TEXT,
     quantity           REAL NOT NULL CHECK (quantity > 0),
     unit_price_paise   INTEGER NOT NULL DEFAULT 0 CHECK (unit_price_paise >= 0),
     total_amount_paise INTEGER NOT NULL DEFAULT 0 CHECK (total_amount_paise >= 0),
     transaction_date   TEXT NOT NULL,
     notes              TEXT,
     created_at         TEXT NOT NULL
   )`,
  `CREATE INDEX idx_inv_tx_farm_date ON inventory_transactions (farm_id, transaction_date DESC)`,
  `CREATE INDEX idx_inv_tx_item ON inventory_transactions (item_id)`,
  `CREATE INDEX idx_inv_tx_crop ON inventory_transactions (crop_id)`,

  // Seed default inventory categories (same list as the server schema).
  ...[
    'Seeds', 'Plants/Seedlings', 'Fertiliser', 'Pesticides', 'Herbicides',
    'Fungicides', 'Bio-stimulants & Sprays', 'Fuel', 'Tools', 'Equipment',
    'Labour Supplies', 'Packaging', 'Other',
  ].map(
    (n, i) =>
      `INSERT INTO inventory_categories (id, farm_id, name, is_default, created_at)
       VALUES ('default-cat-${i + 1}', NULL, '${n.replace(/'/g, "''")}', 1, '2026-01-01T00:00:00.000Z')`,
  ),

  `INSERT INTO profile (id, name, created_at, updated_at)
   VALUES (1, '', strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
];
