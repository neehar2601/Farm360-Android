import type { Db } from './db';
import type { AreaUnit } from './farms';
import {
  AppError, newId, nowIso, requireDate, requirePositive, requireText, round4, toPaise, toRupees,
} from './util';

export type CropType = 'seasonal' | 'perennial';
export const UNSEGREGATED = 'Unsegregated';

export interface Crop {
  id: string; farmId: string; name: string; variety: string | null; cropType: CropType;
  harvestUnit: string; areaPlanted: number | null; areaUnit: AreaUnit; plantingDate: string;
  expectedHarvestDate: string | null; isArchived: boolean; notes: string | null;
}
export interface CropInput {
  name: string; variety?: string | null; cropType?: CropType; harvestUnit?: string;
  areaPlanted?: number | null; areaUnit?: AreaUnit; plantingDate: string;
  expectedHarvestDate?: string | null; notes?: string | null;
}
export interface StockBucket { grade: string; unit: string; quantity: number }
export interface Harvest { id: string; quantity: number; unit: string; grade: string; harvestDate: string; notes: string | null }
export interface Segregation {
  id: string; sourceGrade: string; targetGrade: string; quantity: number; unit: string;
  outputQuantity: number; outputUnit: string; date: string; notes: string | null;
}
export interface SegregationBatchInput {
  targetGrade: string;
  quantity: number;
  outputQuantity?: number | null;
  outputUnit?: string | null;
}
export interface Sale {
  id: string; grade: string; quantity: number; unit: string; unitPrice: number; totalAmount: number;
  buyerName: string | null; saleDate: string; notes: string | null;
}
export interface CropDetail {
  crop: Crop; harvests: Harvest[]; segregations: Segregation[]; sales: Sale[];
  stock: StockBucket[]; totalHarvested: number; totalSold: number; totalRevenue: number;
}

const mapCrop = (r: any): Crop => ({
  id: r.id, farmId: r.farm_id, name: r.name, variety: r.variety, cropType: r.crop_type,
  harvestUnit: r.harvest_unit, areaPlanted: r.area_planted, areaUnit: r.area_unit,
  plantingDate: r.planting_date, expectedHarvestDate: r.expected_harvest_date,
  isArchived: !!r.is_archived, notes: r.notes,
});

export const cropsRepo = (db: Db) => ({
  async list(farmId: string, archived = false): Promise<Crop[]> {
    const rows = await db.all(
      `SELECT * FROM crops WHERE farm_id = ? AND is_archived = ? ORDER BY planting_date DESC, created_at DESC`,
      [farmId, archived ? 1 : 0],
    );
    return rows.map(mapCrop);
  },

  async get(id: string): Promise<Crop> {
    const r = await db.get('SELECT * FROM crops WHERE id = ?', [id]);
    if (!r) throw new AppError('Crop not found', 'NOT_FOUND');
    return mapCrop(r);
  },

  async create(farmId: string, input: CropInput): Promise<Crop> {
    const farm = await db.get<any>('SELECT is_active FROM farms WHERE id = ?', [farmId]);
    if (!farm) throw new AppError('Farm not found', 'NOT_FOUND');
    if (!farm.is_active) throw new AppError('Cannot add crops to an archived farm', 'FARM_DELETED');
    const id = newId(); const ts = nowIso();
    await db.run(
      `INSERT INTO crops (id,farm_id,name,variety,crop_type,harvest_unit,area_planted,area_unit,planting_date,expected_harvest_date,notes,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id, farmId, requireText(input.name, 'Crop name'), input.variety?.trim() || null,
        input.cropType ?? 'seasonal', (input.harvestUnit || 'kg').trim(),
        input.areaPlanted == null ? null : requirePositive(input.areaPlanted, 'Area planted'),
        input.areaUnit ?? 'acres', requireDate(input.plantingDate, 'Planting date'),
        input.expectedHarvestDate ? requireDate(input.expectedHarvestDate, 'Expected harvest date') : null,
        input.notes?.trim() || null, ts, ts,
      ],
    );
    return this.get(id);
  },

  async update(id: string, input: CropInput): Promise<Crop> {
    const cur = await this.get(id);
    await db.run(
      `UPDATE crops SET name=?, variety=?, crop_type=?, harvest_unit=?, area_planted=?, area_unit=?, planting_date=?, expected_harvest_date=?, notes=?, updated_at=? WHERE id=?`,
      [
        requireText(input.name, 'Crop name'), input.variety?.trim() || null, input.cropType ?? cur.cropType,
        (input.harvestUnit || cur.harvestUnit).trim(),
        input.areaPlanted == null ? null : requirePositive(input.areaPlanted, 'Area planted'),
        input.areaUnit ?? cur.areaUnit, requireDate(input.plantingDate, 'Planting date'),
        input.expectedHarvestDate ? requireDate(input.expectedHarvestDate, 'Expected harvest date') : null,
        input.notes?.trim() || null, nowIso(), id,
      ],
    );
    return this.get(id);
  },

  async setArchived(id: string, archived: boolean) {
    await this.get(id);
    await db.run('UPDATE crops SET is_archived=?, updated_at=? WHERE id=?', [archived ? 1 : 0, nowIso(), id]);
  },

  async remove(id: string) {
    await this.get(id);
    await db.run('DELETE FROM crops WHERE id = ?', [id]);
  },

  /** Stock per (grade, unit) bucket = harvested + segregated/processed-in − segregated/processed-out − sold. */
  async stockByBucket(cropId: string): Promise<StockBucket[]> {
    const rows = await db.all<{ grade: string; unit: string; qty: number }>(
      `SELECT grade, unit, SUM(qty) AS qty FROM (
         SELECT grade, unit, quantity AS qty FROM crop_harvests WHERE crop_id = ?1
         UNION ALL SELECT target_grade AS grade, COALESCE(output_unit, unit) AS unit, COALESCE(output_quantity, quantity) AS qty FROM crop_segregations WHERE crop_id = ?1
         UNION ALL SELECT source_grade AS grade, unit, -quantity AS qty FROM crop_segregations WHERE crop_id = ?1
         UNION ALL SELECT grade, unit, -quantity AS qty FROM crop_sales WHERE crop_id = ?1
       ) GROUP BY grade, unit`,
      [cropId],
    );
    return rows
      .map((r) => ({ grade: r.grade, unit: r.unit, quantity: round4(r.qty) }))
      .filter((r) => r.quantity > 0.00005)
      .sort((a, b) => {
        if (a.grade === UNSEGREGATED && b.grade !== UNSEGREGATED) return -1;
        if (b.grade === UNSEGREGATED && a.grade !== UNSEGREGATED) return 1;
        return a.grade.localeCompare(b.grade) || a.unit.localeCompare(b.unit);
      });
  },

  async addHarvest(
    cropId: string,
    input: { quantity: number; unit?: string; grade?: string; harvestDate: string; notes?: string | null },
  ): Promise<void> {
    const crop = await this.get(cropId);
    const unit = (input.unit || crop.harvestUnit).trim();
    if (!unit) throw new AppError('Unit is required');
    await db.run(
      `INSERT INTO crop_harvests (id,farm_id,crop_id,quantity,unit,grade,harvest_date,notes,created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        newId(), crop.farmId, cropId, requirePositive(input.quantity, 'Quantity'), unit,
        input.grade?.trim() || UNSEGREGATED, requireDate(input.harvestDate, 'Harvest date'),
        input.notes?.trim() || null, nowIso(),
      ],
    );
  },

  /**
   * Unified grade sorting, drying/shrinkage, and cross-unit processing.
   * Supports either a single batch ({ targetGrade, quantity, outputQuantity?, outputUnit? })
   * or multiple batches ({ batches: [...] }) in one atomic transaction.
   */
  async segregate(
    cropId: string,
    input:
      | {
          sourceGrade?: string; sourceUnit?: string; date: string; notes?: string | null;
          batches: SegregationBatchInput[];
        }
      | {
          sourceGrade?: string; sourceUnit?: string; targetGrade: string; quantity: number;
          outputQuantity?: number | null; outputUnit?: string | null; date: string; notes?: string | null;
        },
  ): Promise<void> {
    const crop = await this.get(cropId);
    const sourceGrade = input.sourceGrade?.trim() || UNSEGREGATED;
    const sourceUnit = (input.sourceUnit || crop.harvestUnit).trim();
    const date = requireDate(input.date, 'Date');
    const notes = input.notes?.trim() || null;

    const rawBatches: SegregationBatchInput[] =
      'batches' in input
        ? input.batches
        : [{ targetGrade: input.targetGrade, quantity: input.quantity, outputQuantity: input.outputQuantity, outputUnit: input.outputUnit }];

    if (!rawBatches.length) throw new AppError('Add at least one output batch');

    const normalized = rawBatches.map((b, idx) => {
      const targetGrade = requireText(b.targetGrade, `Batch ${idx + 1} target grade`);
      const qty = requirePositive(b.quantity, `Batch ${idx + 1} input quantity`);
      const hasCustomOutQty = b.outputQuantity !== undefined && b.outputQuantity !== null;
      const outQty = hasCustomOutQty ? requirePositive(b.outputQuantity, `Batch ${idx + 1} output quantity`) : qty;
      const outUnit = b.outputUnit?.trim() || sourceUnit;
      const isConversion = outUnit !== sourceUnit || Math.abs(outQty - qty) > 0.00005;
      if (targetGrade === sourceGrade && outUnit === sourceUnit && !isConversion) {
        throw new AppError(`Batch ${idx + 1}: target grade or output unit/quantity must differ from source`);
      }
      return {
        targetGrade,
        qty,
        outQtyCol: isConversion ? outQty : null,
        outUnitCol: outUnit !== sourceUnit ? outUnit : null,
      };
    });

    const totalIn = round4(normalized.reduce((s, b) => s + b.qty, 0));

    await db.tx(async () => {
      const avail = (await this.stockByBucket(cropId)).find((s) => s.grade === sourceGrade && s.unit === sourceUnit)?.quantity ?? 0;
      if (totalIn > avail + 0.00005) {
        throw new AppError(`Only ${avail} ${sourceUnit} available in "${sourceGrade}"`, 'INSUFFICIENT_STOCK');
      }
      const ts = nowIso();
      for (const b of normalized) {
        await db.run(
          `INSERT INTO crop_segregations (id,farm_id,crop_id,source_grade,target_grade,quantity,unit,output_quantity,output_unit,date,notes,created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          [newId(), crop.farmId, cropId, sourceGrade, b.targetGrade, b.qty, sourceUnit, b.outQtyCol, b.outUnitCol, date, notes, ts],
        );
      }
    });
  },

  /** Bucket-locked crop sale: validates stock in the exact (grade, unit) bucket. */
  async sell(
    cropId: string,
    input: { grade?: string; unit?: string; quantity: number; unitPrice: number; buyerName?: string | null; saleDate: string; notes?: string | null },
  ): Promise<void> {
    const crop = await this.get(cropId);
    const grade = input.grade?.trim() || UNSEGREGATED;
    const unit = (input.unit || crop.harvestUnit).trim();
    const qty = requirePositive(input.quantity, 'Quantity');
    const unitPaise = toPaise(requirePositive(input.unitPrice, 'Price'));
    const totalPaise = Math.round(qty * unitPaise);
    if (totalPaise <= 0) throw new AppError('Total amount must be greater than 0');
    await db.tx(async () => {
      const avail = (await this.stockByBucket(cropId)).find((s) => s.grade === grade && s.unit === unit)?.quantity ?? 0;
      if (qty > avail + 0.00005) {
        throw new AppError(`Only ${avail} ${unit} available in "${grade}"`, 'INSUFFICIENT_STOCK');
      }
      await db.run(
        `INSERT INTO crop_sales (id,farm_id,crop_id,grade,quantity,unit,unit_price_paise,total_amount_paise,buyer_name,sale_date,notes,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          newId(), crop.farmId, cropId, grade, qty, unit, unitPaise, totalPaise,
          input.buyerName?.trim() || null, requireDate(input.saleDate, 'Sale date'), input.notes?.trim() || null, nowIso(),
        ],
      );
    });
  },

  async detail(cropId: string): Promise<CropDetail> {
    const crop = await this.get(cropId);
    const [h, sg, sl, stock] = await Promise.all([
      db.all<any>('SELECT * FROM crop_harvests WHERE crop_id = ? ORDER BY harvest_date DESC, created_at DESC', [cropId]),
      db.all<any>('SELECT * FROM crop_segregations WHERE crop_id = ? ORDER BY date DESC, created_at DESC', [cropId]),
      db.all<any>('SELECT * FROM crop_sales WHERE crop_id = ? ORDER BY sale_date DESC, created_at DESC', [cropId]),
      this.stockByBucket(cropId),
    ]);
    const harvests: Harvest[] = h.map((r) => ({
      id: r.id, quantity: r.quantity, unit: r.unit, grade: r.grade, harvestDate: r.harvest_date, notes: r.notes,
    }));
    const segregations: Segregation[] = sg.map((r) => ({
      id: r.id,
      sourceGrade: r.source_grade,
      targetGrade: r.target_grade,
      quantity: r.quantity,
      unit: r.unit,
      outputQuantity: r.output_quantity ?? r.quantity,
      outputUnit: r.output_unit ?? r.unit,
      date: r.date,
      notes: r.notes ?? null,
    }));
    const sales: Sale[] = sl.map((r) => ({
      id: r.id, grade: r.grade, quantity: r.quantity, unit: r.unit, unitPrice: toRupees(r.unit_price_paise),
      totalAmount: toRupees(r.total_amount_paise), buyerName: r.buyer_name, saleDate: r.sale_date, notes: r.notes,
    }));
    return {
      crop, harvests, segregations, sales, stock,
      totalHarvested: round4(harvests.reduce((s, x) => s + x.quantity, 0)),
      totalSold: round4(sales.reduce((s, x) => s + x.quantity, 0)),
      totalRevenue: Math.round(sales.reduce((s, x) => s + x.totalAmount, 0) * 100) / 100,
    };
  },

  async deleteSale(saleId: string) { await db.run('DELETE FROM crop_sales WHERE id = ?', [saleId]); },

  async deleteHarvest(harvestId: string, cropId: string) {
    await db.tx(async () => {
      const h = await db.get<any>('SELECT * FROM crop_harvests WHERE id = ?', [harvestId]);
      if (!h) throw new AppError('Harvest not found', 'NOT_FOUND');
      await db.run('DELETE FROM crop_harvests WHERE id = ?', [harvestId]);
      // Deleting a harvest must not leave negative stock for any (grade, unit) bucket.
      const neg = await db.all<{ grade: string; unit: string; qty: number }>(
        `SELECT grade, unit, SUM(qty) AS qty FROM (
           SELECT grade, unit, quantity AS qty FROM crop_harvests WHERE crop_id = ?1
           UNION ALL SELECT target_grade AS grade, COALESCE(output_unit, unit) AS unit, COALESCE(output_quantity, quantity) AS qty FROM crop_segregations WHERE crop_id = ?1
           UNION ALL SELECT source_grade AS grade, unit, -quantity AS qty FROM crop_segregations WHERE crop_id = ?1
           UNION ALL SELECT grade, unit, -quantity AS qty FROM crop_sales WHERE crop_id = ?1
         ) GROUP BY grade, unit HAVING SUM(qty) < -0.00005`,
        [cropId],
      );
      if (neg.length) throw new AppError('This harvest is already segregated, processed, or sold; remove those entries first', 'IN_USE');
    });
  },
});
