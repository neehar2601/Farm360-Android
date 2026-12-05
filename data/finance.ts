import type { Db, SqlParam } from './db';
import { AppError, newId, nowIso, requireDate, requireText, toPaise, toRupees } from './util';
import { DAY_WAGE_SQL, EFFECTIVE_RATE_SQL, type PaymentMode } from './workers';

export type CropFilter = 'ALL' | 'UNTAGGED' | string;
export interface DateRange { from?: string | null; to?: string | null }
export type ExpenseSourceType = 'EQUIPMENT_RENTAL' | 'HIRED_SERVICE';

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  laborExpense: number;
  materialExpense: number;
  serviceExpense: number;
  netProfit: number;
}
export type TxKind =
  | 'CROP_SALE'
  | 'INVENTORY_SELL'
  | 'INVENTORY_BUY'
  | 'MATERIAL_USE'
  | 'LABOR_WORK'
  | 'WORKER_PAYOUT'
  | 'WORKER_ADVANCE'
  | 'WORKER_BONUS'
  | 'WORKER_LOAN_REPAY'
  | 'EQUIPMENT_RENTAL'
  | 'HIRED_SERVICE';

export interface FinanceTx {
  id: string; kind: TxKind; category: 'income' | 'expense'; title: string; amount: number; date: string;
  notes: string | null; cropId: string | null; cropName: string | null; grade: string | null;
  quantity: number | null; unit: string | null; unitPrice: number | null; buyerName: string | null; activityType: string | null;
}
export interface CropPnL {
  cropId: string; cropName: string; variety: string | null; isArchived: boolean;
  revenue: number; materialCost: number; laborCost: number; serviceCost: number; totalExpense: number;
  netProfit: number; marginPct: number | null; saleCount: number;
  grades: { grade: string; quantity: number; unit: string; revenue: number }[];
}

export interface ManualExpenseInput {
  sourceType?: ExpenseSourceType;
  serviceName: string;
  providerName?: string | null;
  amount?: number | null;
  quantity?: number | null;
  unit?: string | null;
  unitRate?: number | null;
  paymentMethod?: PaymentMode;
  paidDate: string;
  cropId?: string | null;
  activityType?: string | null;
  notes?: string | null;
}

const isFarmOverview = (c?: CropFilter) => !c || c === 'ALL';
const specificCrop = (c?: CropFilter) => !!c && c !== 'ALL' && c !== 'UNTAGGED' && c !== 'none';

/**
 * Builds a UNION ALL ledger query for a date range + crop filter:
 *
 *  - Farm Overview (`ALL`): **Cash-Flow Ledger**
 *      Income  = Crop Sales + Inventory Sales + Worker Loan Repayments
 *      Expense = Inventory Purchases + Machine Rentals / Hired Services
 *                + Worker Cash Payouts / Advances / Bonuses
 *      (Excludes daily LABOR_WORK accruals and MATERIAL_USE stock consumption so
 *       daily salary and salary settlements NEVER both appear.)
 *
 *  - Specific Crop / `UNTAGGED`: **Cost-Allocation Ledger**
 *      Income  = Crop Sales + Inventory Sales (for that crop / untagged)
 *      Expense = Material Usage (at avg cost) + Daily LABOR_WORK (wage history / piece-rate)
 *                + Crop-tagged Machine Rentals / Hired Services
 *      (Excludes farm-wide worker payouts/advances.)
 */
function unionSql(farmId: string, range: DateRange, crop?: CropFilter) {
  const params: SqlParam[] = [];
  const addDate = (dateCol: string) => {
    let sql = '';
    if (range.from) { sql += ` AND ${dateCol} >= ?`; params.push(range.from); }
    if (range.to) { sql += ` AND ${dateCol} <= ?`; params.push(range.to); }
    return sql;
  };
  const add = (dateCol: string, cropCol: string) => {
    let sql = addDate(dateCol);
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

  if (isFarmOverview(crop)) {
    // Cash-flow mode: inventory purchases + actual worker cash payouts/advances/bonuses/loan repayments
    push(
      `SELECT t.id, 'INVENTORY_BUY', 'expense', 'Inventory Purchase — ' || i.name, t.total_amount_paise, t.transaction_date, t.notes,
         t.crop_id, c.name, NULL, t.quantity, i.unit, t.unit_price_paise, NULL, t.activity_type, t.created_at
       FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id LEFT JOIN crops c ON c.id = t.crop_id`,
      "WHERE t.farm_id = ? AND t.type = 'buy'", 't.transaction_date', 't.crop_id',
    );
    params.push(farmId);
    const wtDate = addDate('wt.payment_date');
    parts.push(
      `SELECT wt.id,
         CASE wt.type
           WHEN 'PAYOUT' THEN 'WORKER_PAYOUT'
           WHEN 'ADVANCE' THEN 'WORKER_ADVANCE'
           WHEN 'BONUS' THEN 'WORKER_BONUS'
           ELSE 'WORKER_LOAN_REPAY'
         END,
         CASE WHEN wt.type = 'LOAN_SETTLEMENT' THEN 'income' ELSE 'expense' END,
         CASE wt.type
           WHEN 'PAYOUT' THEN 'Salary Payout — ' || w.name
           WHEN 'ADVANCE' THEN 'Worker Advance — ' || w.name
           WHEN 'BONUS' THEN 'Worker Bonus — ' || w.name
           ELSE 'Loan Repayment — ' || w.name
         END,
         wt.amount_paise, wt.payment_date,
         'Paid via ' || COALESCE(wt.payment_mode, 'CASH')
           || CASE WHEN wt.loan_deducted_paise > 0 THEN ' · loan deducted ₹' || (wt.loan_deducted_paise / 100.0) ELSE '' END
           || CASE WHEN wt.notes IS NOT NULL AND wt.notes <> '' THEN ' · ' || wt.notes ELSE '' END,
         NULL, NULL, NULL, NULL, NULL, NULL, w.name, NULL, wt.created_at
       FROM worker_transactions wt
       JOIN workers w ON w.id = wt.worker_id
       WHERE wt.farm_id = ? AND wt.type IN ('PAYOUT','ADVANCE','BONUS','LOAN_SETTLEMENT') AND wt.amount_paise > 0${wtDate}`,
    );
  } else {
    // Crop / Untagged cost-allocation mode: material usage + daily labor wages
    push(
      `SELECT t.id, 'MATERIAL_USE', 'expense', 'Material Usage — ' || i.name,
         CAST(ROUND(t.quantity * i.avg_unit_cost_paise) AS INTEGER), t.transaction_date, t.notes,
         t.crop_id, c.name, NULL, t.quantity, i.unit, i.avg_unit_cost_paise, NULL, t.activity_type, t.created_at
       FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id LEFT JOIN crops c ON c.id = t.crop_id`,
      "WHERE t.farm_id = ? AND t.type = 'use'", 't.transaction_date', 't.crop_id',
    );
    push(
      `SELECT wa.id, 'LABOR_WORK', 'expense', 'Labor Wage — ' || w.name,
         ${DAY_WAGE_SQL}, wa.date,
         CASE
           WHEN wa.wage_type = 'PIECE_RATE' AND wa.work_quantity IS NOT NULL AND wa.unit_rate_paise IS NOT NULL
             THEN wa.work_quantity || ' ' || COALESCE(wa.work_unit, 'units') || ' × ₹' || (wa.unit_rate_paise / 100.0) || '/' || COALESCE(wa.work_unit, 'unit') || ' on ' || COALESCE(wa.activity_type, 'GENERAL')
           WHEN wa.wage_type = 'PIECE_RATE'
             THEN 'Piece-rate on ' || COALESCE(wa.activity_type, 'GENERAL')
           WHEN wa.status = 'P' THEN '1.0 worker-day on ' || COALESCE(wa.activity_type, 'GENERAL')
           ELSE '0.5 worker-day on ' || COALESCE(wa.activity_type, 'GENERAL')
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
  }

  push(
    `SELECT sp.id,
       CASE WHEN sp.source_type = 'HIRED_SERVICE' THEN 'HIRED_SERVICE' ELSE 'EQUIPMENT_RENTAL' END,
       'expense',
       CASE WHEN sp.source_type = 'HIRED_SERVICE' THEN 'Hired Service — ' || sp.service_name || ' (' || sp.sp_name || ')'
            ELSE 'Machine Rental — ' || sp.service_name || ' (' || sp.sp_name || ')' END,
       sp.amount_paise, sp.paid_date,
       'Paid via ' || sp.payment_method || CASE WHEN sp.notes IS NOT NULL AND sp.notes <> '' THEN ' · ' || sp.notes ELSE '' END,
       sp.crop_id, c.name, NULL, sp.quantity, sp.unit, sp.unit_rate_paise, sp.sp_name, sp.activity_type, sp.created_at
     FROM service_payments sp
     LEFT JOIN crops c ON c.id = sp.crop_id`,
    'WHERE sp.farm_id = ?', 'sp.paid_date', 'sp.crop_id',
  );

  const cols = 'id, kind, category, title, amount_paise, date, notes, crop_id, crop_name, grade, quantity, unit, unit_price_paise, buyer_name, activity_type, created_at';
  return {
    sql: `SELECT ${cols} FROM (${parts.map((p) => `SELECT * FROM (${p})`).join(' UNION ALL ')})`,
    params,
  };
}

export const financeRepo = (db: Db) => ({
  async createExpense(farmId: string, input: ManualExpenseInput): Promise<{ id: string; amount: number }> {
    const farm = await db.get<any>('SELECT is_active FROM farms WHERE id = ?', [farmId]);
    if (!farm) throw new AppError('Farm not found', 'NOT_FOUND');
    if (!farm.is_active) throw new AppError('Cannot log expenses on an archived farm', 'FARM_DELETED');

    const serviceName = requireText(input.serviceName, 'Machine / service name').slice(0, 255);
    const sourceType: ExpenseSourceType = input.sourceType === 'HIRED_SERVICE' ? 'HIRED_SERVICE' : 'EQUIPMENT_RENTAL';
    const providerName = input.providerName?.trim().slice(0, 255) || 'Direct Hire';
    const paidDate = requireDate(input.paidDate, 'Paid date');
    const paymentMethod = (input.paymentMethod || 'CASH').toUpperCase().slice(0, 30);
    const activityType = input.activityType?.trim().toUpperCase().slice(0, 50) || null;
    const notes = input.notes?.trim() || null;

    const hasQty = input.quantity !== undefined && input.quantity !== null;
    const hasRate = input.unitRate !== undefined && input.unitRate !== null;
    const hasAmt = input.amount !== undefined && input.amount !== null;

    let normQty: number | null = null;
    let normUnit: string | null = null;
    let normRatePaise: number | null = null;
    let amountPaise = 0;

    if (hasQty && hasRate) {
      const q = Number(input.quantity);
      const r = Number(input.unitRate);
      if (!Number.isFinite(q) || q <= 0) throw new AppError('Quantity must be greater than 0');
      if (!Number.isFinite(r) || r < 0) throw new AppError('Unit rate must be 0 or more');
      normQty = q;
      normUnit = input.unit?.trim().slice(0, 30) || 'hours';
      normRatePaise = toPaise(r);
      amountPaise = hasAmt && Number(input.amount) > 0 ? toPaise(Number(input.amount)) : Math.round(q * normRatePaise);
    } else if (hasAmt) {
      const a = Number(input.amount);
      if (!Number.isFinite(a) || a <= 0) throw new AppError('Amount must be greater than 0');
      amountPaise = toPaise(a);
    } else {
      throw new AppError('Provide amount, or quantity and unit rate');
    }
    if (amountPaise <= 0) throw new AppError('Total amount must be greater than 0');

    const id = newId();
    await db.run(
      `INSERT INTO service_payments
         (id,farm_id,source_type,sp_name,service_name,amount_paise,payment_method,paid_date,crop_id,activity_type,quantity,unit,unit_rate_paise,notes,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id, farmId, sourceType, providerName, serviceName, amountPaise, paymentMethod, paidDate,
        input.cropId || null, activityType, normQty, normUnit, normRatePaise, notes, nowIso(),
      ],
    );
    return { id, amount: toRupees(amountPaise) };
  },

  async deleteExpense(farmId: string, expenseId: string): Promise<void> {
    const row = await db.get<any>(
      `SELECT id FROM service_payments WHERE id = ? AND farm_id = ? AND source_type <> 'MARKETPLACE'`,
      [expenseId, farmId],
    );
    if (!row) throw new AppError('Manual expense not found', 'NOT_FOUND');
    await db.run('DELETE FROM service_payments WHERE id = ? AND farm_id = ?', [expenseId, farmId]);
  },

  async summary(farmId: string, range: DateRange = {}, crop?: CropFilter): Promise<FinanceSummary> {
    const { sql, params } = unionSql(farmId, range, crop);
    const rows = await db.all<{ category: string; kind: TxKind; total: number }>(
      `SELECT category, kind, SUM(amount_paise) AS total FROM (${sql}) GROUP BY category, kind`, params,
    );
    let inc = 0, exp = 0, labor = 0, mat = 0, svc = 0;
    for (const r of rows) {
      if (r.category === 'income') inc += r.total;
      else {
        exp += r.total;
        if (r.kind === 'LABOR_WORK' || r.kind === 'WORKER_PAYOUT' || r.kind === 'WORKER_ADVANCE' || r.kind === 'WORKER_BONUS') labor += r.total;
        else if (r.kind === 'EQUIPMENT_RENTAL' || r.kind === 'HIRED_SERVICE') svc += r.total;
        else mat += r.total;
      }
    }
    return {
      totalIncome: toRupees(inc),
      totalExpense: toRupees(exp),
      laborExpense: toRupees(labor),
      materialExpense: toRupees(mat),
      serviceExpense: toRupees(svc),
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

  /** Per-crop P&L: revenue from crop sales, material cost, labor wages, and tagged machine rentals/hired services. */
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
    const svcp: SqlParam[] = [farmId];
    const services = await db.all<any>(
      `SELECT crop_id, SUM(amount_paise) AS cost
         FROM service_payments
        WHERE farm_id = ? AND crop_id IS NOT NULL${dateSql('paid_date', svcp)}
        GROUP BY crop_id`, svcp,
    );
    return crops
      .map((c): CropPnL => {
        const cs = sales.filter((s) => s.crop_id === c.id);
        const rev = cs.reduce((a, s) => a + s.rev, 0);
        const matCost = Math.round(uses.find((u) => u.crop_id === c.id)?.cost ?? 0);
        const labCost = Math.round(labor.find((l) => l.crop_id === c.id)?.cost ?? 0);
        const svcCost = Math.round(services.find((x) => x.crop_id === c.id)?.cost ?? 0);
        const totExp = matCost + labCost + svcCost;
        return {
          cropId: c.id, cropName: c.name, variety: c.variety, isArchived: !!c.is_archived,
          revenue: toRupees(rev), materialCost: toRupees(matCost), laborCost: toRupees(labCost),
          serviceCost: toRupees(svcCost), totalExpense: toRupees(totExp), netProfit: toRupees(rev - totExp),
          marginPct: rev > 0 ? Math.round(((rev - totExp) / rev) * 1000) / 10 : null,
          saleCount: cs.reduce((a, s) => a + s.n, 0),
          grades: cs.map((s) => ({ grade: s.grade, quantity: s.qty, unit: s.unit, revenue: toRupees(s.rev) })),
        };
      })
      .filter((c) => c.revenue > 0 || c.totalExpense > 0);
  },
});
