import type { Db, SqlParam } from './db';
import { toRupees } from './util';
import { DAY_WAGE_SQL, EFFECTIVE_RATE_SQL } from './workers';

export type CropFilter = 'ALL' | 'UNTAGGED' | string;
export interface DateRange { from?: string | null; to?: string | null }

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  laborExpense: number;
  materialExpense: number;
  netProfit: number;
}
export type TxKind = 'CROP_SALE' | 'INVENTORY_SELL' | 'INVENTORY_BUY' | 'MATERIAL_USE' | 'LABOR_WORK';
export interface FinanceTx {
  id: string; kind: TxKind; category: 'income' | 'expense'; title: string; amount: number; date: string;
  notes: string | null; cropId: string | null; cropName: string | null; grade: string | null;
  quantity: number | null; unit: string | null; unitPrice: number | null; buyerName: string | null; activityType: string | null;
}
export interface CropPnL {
  cropId: string; cropName: string; variety: string | null; isArchived: boolean;
  revenue: number; materialCost: number; laborCost: number; totalExpense: number;
  netProfit: number; marginPct: number | null; saleCount: number;
  grades: { grade: string; quantity: number; unit: string; revenue: number }[];
}

const specificCrop = (c?: CropFilter) => !!c && c !== 'ALL' && c !== 'UNTAGGED' && c !== 'none';

/**
 * Builds a UNION ALL ledger query for a date range + crop filter, including worker labor wages.
 *  - ALL: crop sales + inventory sales (income); inventory purchases + worker labor (expense).
 *  - UNTAGGED: same, restricted to rows with crop_id IS NULL.
 *  - <cropId>: income tagged to the crop; expense = material usage (at avg cost) + worker labor tagged to the crop.
 */
function unionSql(farmId: string, range: DateRange, crop?: CropFilter) {
  const params: SqlParam[] = [];
  const add = (dateCol: string, cropCol: string) => {
    let sql = '';
    if (range.from) { sql += ` AND ${dateCol} >= ?`; params.push(range.from); }
    if (range.to) { sql += ` AND ${dateCol} <= ?`; params.push(range.to); }
    if (crop === 'UNTAGGED' || crop === 'none') sql += ` AND ${cropCol} IS NULL`;
    else if (specificCrop(crop)) { sql += ` AND ${cropCol} = ?`; params.push(crop!); }
    return sql;
  };
  const parts: string[] = [];
  const push = (sqlHead: string, f1: string, dateCol: string, cropCol: string) => {
    params.push(farmId);
    const flt = add(dateCol, cropCol);
    parts.push(`${sqlHead} ${f1}${flt}`);
  };

  push(
    `SELECT s.id, 'CROP_SALE' AS kind, 'income' AS category,
       CASE WHEN c.name IS NOT NULL AND s.grade <> '' THEN 'Crop Sale — ' || c.name || ' (' || s.grade || ')'
            WHEN c.name IS NOT NULL THEN 'Crop Sale — ' || c.name ELSE 'Crop Sale' END AS title,
       s.total_amount_paise AS amount_paise, s.sale_date AS date, s.notes, s.crop_id, c.name AS crop_name,
       s.grade, s.quantity, s.unit, s.unit_price_paise, s.buyer_name, NULL AS activity_type, s.created_at
     FROM crop_sales s LEFT JOIN crops c ON c.id = s.crop_id`,
    'WHERE s.farm_id = ?', 's.sale_date', 's.crop_id',
  );
  push(
    `SELECT t.id, 'INVENTORY_SELL', 'income', 'Inventory Sale — ' || i.name, t.total_amount_paise, t.transaction_date, t.notes,
       t.crop_id, c.name, NULL, t.quantity, i.unit, t.unit_price_paise, NULL, NULL, t.created_at
     FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id LEFT JOIN crops c ON c.id = t.crop_id`,
    "WHERE t.farm_id = ? AND t.type = 'sell'", 't.transaction_date', 't.crop_id',
  );
  if (!specificCrop(crop)) {
    push(
      `SELECT t.id, 'INVENTORY_BUY', 'expense', 'Inventory Purchase — ' || i.name, t.total_amount_paise, t.transaction_date, t.notes,
         t.crop_id, c.name, NULL, t.quantity, i.unit, t.unit_price_paise, NULL, t.activity_type, t.created_at
       FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id LEFT JOIN crops c ON c.id = t.crop_id`,
      "WHERE t.farm_id = ? AND t.type = 'buy'", 't.transaction_date', 't.crop_id',
    );
  } else {
    push(
      `SELECT t.id, 'MATERIAL_USE', 'expense', 'Material Usage — ' || i.name,
         CAST(ROUND(t.quantity * i.avg_unit_cost_paise) AS INTEGER), t.transaction_date, t.notes,
         t.crop_id, c.name, NULL, t.quantity, i.unit, i.avg_unit_cost_paise, NULL, t.activity_type, t.created_at
       FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id LEFT JOIN crops c ON c.id = t.crop_id`,
      "WHERE t.farm_id = ? AND t.type = 'use'", 't.transaction_date', 't.crop_id',
    );
  }
  push(
    `SELECT wa.id, 'LABOR_WORK', 'expense', 'Labor Wage — ' || w.name,
       ${DAY_WAGE_SQL}, wa.date,
       CASE
         WHEN wa.wage_type = 'PIECE_RATE' AND wa.work_quantity IS NOT NULL
           THEN wa.work_quantity || ' ' || COALESCE(wa.work_unit, 'units') || ' (piece-rate) · ' || COALESCE(wa.activity_type, 'GENERAL')
         WHEN wa.wage_type = 'PIECE_RATE'
           THEN 'Piece-rate · ' || COALESCE(wa.activity_type, 'GENERAL')
         WHEN wa.status = 'P' THEN '1.0 day · ' || COALESCE(wa.activity_type, 'GENERAL')
         ELSE '0.5 day · ' || COALESCE(wa.activity_type, 'GENERAL')
       END,
       wa.crop_id, c.name, NULL,
       CASE WHEN wa.wage_type = 'PIECE_RATE' AND wa.work_quantity IS NOT NULL THEN wa.work_quantity
            WHEN wa.status = 'P' THEN 1.0 ELSE 0.5 END,
       CASE WHEN wa.wage_type = 'PIECE_RATE' AND wa.work_quantity IS NOT NULL THEN COALESCE(wa.work_unit, 'units')
            ELSE 'days' END,
       CASE WHEN wa.wage_type = 'PIECE_RATE' AND wa.unit_rate_paise IS NOT NULL THEN wa.unit_rate_paise
            ELSE ${EFFECTIVE_RATE_SQL} END,
       NULL, wa.activity_type, wa.created_at
     FROM worker_attendance wa
     JOIN workers w ON w.id = wa.worker_id
     LEFT JOIN crops c ON c.id = wa.crop_id`,
    "WHERE wa.farm_id = ? AND wa.status IN ('P','H')", 'wa.date', 'wa.crop_id',
  );

  const cols = 'id, kind, category, title, amount_paise, date, notes, crop_id, crop_name, grade, quantity, unit, unit_price_paise, buyer_name, activity_type, created_at';
  return {
    sql: `SELECT ${cols} FROM (${parts.map((p) => `SELECT * FROM (${p})`).join(' UNION ALL ')})`,
    params,
  };
}

export const financeRepo = (db: Db) => ({
  async summary(farmId: string, range: DateRange = {}, crop?: CropFilter): Promise<FinanceSummary> {
    const { sql, params } = unionSql(farmId, range, crop);
    const rows = await db.all<{ category: string; kind: TxKind; total: number }>(
      `SELECT category, kind, SUM(amount_paise) AS total FROM (${sql}) GROUP BY category, kind`, params,
    );
    let inc = 0, exp = 0, labor = 0, mat = 0;
    for (const r of rows) {
      if (r.category === 'income') inc += r.total;
      else {
        exp += r.total;
        if (r.kind === 'LABOR_WORK') labor += r.total;
        else mat += r.total;
      }
    }
    return {
      totalIncome: toRupees(inc),
      totalExpense: toRupees(exp),
      laborExpense: toRupees(labor),
      materialExpense: toRupees(mat),
      netProfit: toRupees(inc - exp),
    };
  },

  async transactions(
    farmId: string, range: DateRange = {}, crop?: CropFilter, page: { limit?: number; offset?: number } = {},
  ): Promise<FinanceTx[]> {
    const { sql, params } = unionSql(farmId, range, crop);
    const limit = Math.max(1, Math.min(page.limit ?? 200, 1000));
    const offset = Math.max(0, page.offset ?? 0);
    const rows = await db.all<any>(
      `${sql} ORDER BY date DESC, created_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, offset],
    );
    return rows.map((r) => ({
      id: r.id, kind: r.kind, category: r.category, title: r.title, amount: toRupees(r.amount_paise), date: r.date,
      notes: r.notes, cropId: r.crop_id, cropName: r.crop_name, grade: r.grade, quantity: r.quantity, unit: r.unit,
      unitPrice: r.unit_price_paise == null ? null : toRupees(r.unit_price_paise), buyerName: r.buyer_name,
      activityType: r.activity_type,
    }));
  },

  /** Per-crop P&L: revenue from crop sales, material cost from inventory usage, labor cost from attendance wage history. */
  async cropSummary(farmId: string, range: DateRange = {}): Promise<CropPnL[]> {
    const dateSql = (col: string, p: SqlParam[]) => {
      let s = '';
      if (range.from) { s += ` AND ${col} >= ?`; p.push(range.from); }
      if (range.to) { s += ` AND ${col} <= ?`; p.push(range.to); }
      return s;
    };
    const crops = await db.all<any>('SELECT id, name, variety, is_archived FROM crops WHERE farm_id = ? ORDER BY name COLLATE NOCASE', [farmId]);
    const sp: SqlParam[] = [farmId];
    const sales = await db.all<any>(
      `SELECT crop_id, grade, unit, SUM(quantity) AS qty, SUM(total_amount_paise) AS rev, COUNT(*) AS n
         FROM crop_sales WHERE farm_id = ?${dateSql('sale_date', sp)} GROUP BY crop_id, grade, unit`, sp,
    );
    const up: SqlParam[] = [farmId];
    const uses = await db.all<any>(
      `SELECT t.crop_id, SUM(t.quantity * i.avg_unit_cost_paise) AS cost
         FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id
        WHERE t.farm_id = ? AND t.type = 'use' AND t.crop_id IS NOT NULL${dateSql('t.transaction_date', up)} GROUP BY t.crop_id`, up,
    );
    const lp: SqlParam[] = [farmId];
    const labor = await db.all<any>(
      `SELECT wa.crop_id, SUM(${DAY_WAGE_SQL}) AS cost
         FROM worker_attendance wa
         JOIN workers w ON w.id = wa.worker_id
        WHERE wa.farm_id = ? AND wa.status IN ('P','H') AND wa.crop_id IS NOT NULL${dateSql('wa.date', lp)}
        GROUP BY wa.crop_id`, lp,
    );
    return crops
      .map((c): CropPnL => {
        const cs = sales.filter((s) => s.crop_id === c.id);
        const rev = cs.reduce((a, s) => a + s.rev, 0);
        const matCost = Math.round(uses.find((u) => u.crop_id === c.id)?.cost ?? 0);
        const labCost = Math.round(labor.find((l) => l.crop_id === c.id)?.cost ?? 0);
        const totExp = matCost + labCost;
        return {
          cropId: c.id, cropName: c.name, variety: c.variety, isArchived: !!c.is_archived,
          revenue: toRupees(rev), materialCost: toRupees(matCost), laborCost: toRupees(labCost),
          totalExpense: toRupees(totExp), netProfit: toRupees(rev - totExp),
          marginPct: rev > 0 ? Math.round(((rev - totExp) / rev) * 1000) / 10 : null,
          saleCount: cs.reduce((a, s) => a + s.n, 0),
          grades: cs.map((s) => ({ grade: s.grade, quantity: s.qty, unit: s.unit, revenue: toRupees(s.rev) })),
        };
      })
      .filter((c) => c.revenue > 0 || c.totalExpense > 0);
  },
});
