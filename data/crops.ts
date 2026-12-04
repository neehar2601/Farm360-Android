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
export interface GradeStock { grade: string; quantity: number }
export interface Harvest { id: string; quantity: number; unit: string; grade: string; harvestDate: string; notes: string | null }
export interface Segregation { id: string; sourceGrade: string; targetGrade: string; quantity: number; unit: string; date: string }
export interface Sale {
  id: string; grade: string; quantity: number; unit: string; unitPrice: number; totalAmount: number;
  buyerName: string | null; saleDate: string; notes: string | null;
}
export interface CropDetail {
  crop: Crop; harvests: Harvest[]; segregations: Segregation[]; sales: Sale[];
  stock: GradeStock[]; totalHarvested: number; totalSold: number; totalRevenue: number;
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

  /** Stock per grade = harvested + segregated-in − segregated-out − sold. Zero rows are omitted. */
  async stockByGrade(cropId: string): Promise<GradeStock[]> {
    const rows = await db.all<{ grade: string; qty: number }>(
      `SELECT grade, SUM(qty) AS qty FROM (
         SELECT grade, quantity AS qty FROM crop_harvests WHERE crop_id = ?1
         UNION ALL SELECT target_grade, quantity FROM crop_segregations WHERE crop_id = ?1
         UNION ALL SELECT source_grade, -quantity FROM crop_segregations WHERE crop_id = ?1
         UNION ALL SELECT grade, -quantity FROM crop_sales WHERE crop_id = ?1
       ) GROUP BY grade`,
      [cropId],
    );
    return rows
      .map((r) => ({ grade: r.grade, quantity: round4(r.qty) }))
      .filter((r) => r.quantity > 0.00005)
      .sort((a, b) => (a.grade === UNSEGREGATED ? -1 : b.grade === UNSEGREGATED ? 1 : a.grade.localeCompare(b.grade)));
  },

  async addHarvest(
    cropId: string,
    input: { quantity: number; grade?: string; harvestDate: string; notes?: string | null },
  ): Promise<void> {
    const crop = await this.get(cropId);
    await db.run(
      `INSERT INTO crop_harvests (id,farm_id,crop_id,quantity,unit,grade,harvest_date,notes,created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        newId(), crop.farmId, cropId, requirePositive(input.quantity, 'Quantity'), crop.harvestUnit,
        input.grade?.trim() || UNSEGREGATED, requireDate(input.harvestDate, 'Harvest date'),
        input.notes?.trim() || null, nowIso(),
      ],
    );
  },

  async segregate(
    cropId: string,
    input: { sourceGrade?: string; targetGrade: string; quantity: number; date: string },
  ): Promise<void> {
    const crop = await this.get(cropId);
    const source = input.sourceGrade?.trim() || UNSEGREGATED;
    const target = requireText(input.targetGrade, 'Target grade');
    if (source === target) throw new AppError('Source and target grade must differ');
    const qty = requirePositive(input.quantity, 'Quantity');
    await db.tx(async () => {
      const avail = (await this.stockByGrade(cropId)).find((s) => s.grade === source)?.quantity ?? 0;
      if (qty > avail + 0.00005) throw new AppError(`Only ${avail} ${crop.harvestUnit} available in "${source}"`, 'INSUFFICIENT_STOCK');
      await db.run(
        `INSERT INTO crop_segregations (id,farm_id,crop_id,source_grade,target_grade,quantity,unit,date,created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
        [newId(), crop.farmId, cropId, source, target, qty, crop.harvestUnit, requireDate(input.date, 'Date'), nowIso()],
      );
    });
  },

  async sell(
    cropId: string,
    input: { grade?: string; quantity: number; unitPrice: number; buyerName?: string | null; saleDate: string; notes?: string | null },
  ): Promise<void> {
    const crop = await this.get(cropId);
    const grade = input.grade?.trim() || UNSEGREGATED;
    const qty = requirePositive(input.quantity, 'Quantity');
    const unitPaise = toPaise(requirePositive(input.unitPrice, 'Price'));
    const totalPaise = Math.round(qty * unitPaise);
    if (totalPaise <= 0) throw new AppError('Total amount must be greater than 0');
    await db.tx(async () => {
      const avail = (await this.stockByGrade(cropId)).find((s) => s.grade === grade)?.quantity ?? 0;
      if (qty > avail + 0.00005) throw new AppError(`Only ${avail} ${crop.harvestUnit} available in "${grade}"`, 'INSUFFICIENT_STOCK');
      await db.run(
        `INSERT INTO crop_sales (id,farm_id,crop_id,grade,quantity,unit,unit_price_paise,total_amount_paise,buyer_name,sale_date,notes,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          newId(), crop.farmId, cropId, grade, qty, crop.harvestUnit, unitPaise, totalPaise,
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
      this.stockByGrade(cropId),
    ]);
    const harvests: Harvest[] = h.map((r) => ({
      id: r.id, quantity: r.quantity, unit: r.unit, grade: r.grade, harvestDate: r.harvest_date, notes: r.notes,
    }));
    const segregations: Segregation[] = sg.map((r) => ({
      id: r.id, sourceGrade: r.source_grade, targetGrade: r.target_grade, quantity: r.quantity, unit: r.unit, date: r.date,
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
      // Deleting a harvest must not leave negative stock for any grade.
      const neg = await db.all<{ grade: string; qty: number }>(
        `SELECT grade, SUM(qty) AS qty FROM (
           SELECT grade, quantity AS qty FROM crop_harvests WHERE crop_id = ?1
           UNION ALL SELECT target_grade, quantity FROM crop_segregations WHERE crop_id = ?1
           UNION ALL SELECT source_grade, -quantity FROM crop_segregations WHERE crop_id = ?1
           UNION ALL SELECT grade, -quantity FROM crop_sales WHERE crop_id = ?1
         ) GROUP BY grade HAVING SUM(qty) < -0.00005`,
        [cropId],
      );
      if (neg.length) throw new AppError('This harvest is already segregated or sold; remove those entries first', 'IN_USE');
    });
  },
});
