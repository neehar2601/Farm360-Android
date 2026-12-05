/**
 * Migration 003 — Crop Processing & Multi-Unit (grade, unit) Stock Buckets.
 *
 * Mirrors farm360_farm migration 007:
 *  - Adds output_quantity, output_unit, and notes to crop_segregations so one
 *    unified Segregate operation handles same-unit grade sorting, same-unit
 *    drying/shrinkage (e.g. 400 kg -> 120 kg Dried Parchment), and cross-unit
 *    processing (e.g. 600 pieces -> 250 kg Dehusked).
 *  - Backward-compatible: existing rows keep output_quantity = NULL and
 *    output_unit = NULL, treated as COALESCE(output_quantity, quantity) and
 *    COALESCE(output_unit, unit).
 */
export const migration003 = [
  `ALTER TABLE crop_segregations ADD COLUMN output_quantity REAL CHECK (output_quantity IS NULL OR output_quantity > 0)`,
  `ALTER TABLE crop_segregations ADD COLUMN output_unit TEXT CHECK (output_unit IS NULL OR length(trim(output_unit)) > 0)`,
  `ALTER TABLE crop_segregations ADD COLUMN notes TEXT`,
  `CREATE INDEX IF NOT EXISTS idx_crop_harvests_crop_grade_unit ON crop_harvests (crop_id, grade, unit)`,
  `CREATE INDEX IF NOT EXISTS idx_crop_sales_crop_grade_unit ON crop_sales (crop_id, grade, unit)`,
  `CREATE INDEX IF NOT EXISTS idx_crop_segregations_crop_source ON crop_segregations (crop_id, source_grade, unit)`,
];
