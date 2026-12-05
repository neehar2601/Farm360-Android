import type { Db } from './db';
import { financeRepo, type DateRange, type FinanceSummary, type FinanceTx } from './finance';
import { toRupees, todayStr } from './util';

export interface TrendPoint { monthKey: string; label: string; income: number; expense: number }
export interface HarvestPoint { monthKey: string; label: string; quantity: number }
export interface ActiveCropRow {
  id: string; name: string; variety: string | null; plantingDate: string; expectedHarvestDate: string | null;
  areaPlanted: number | null; areaUnit: string; totalHarvested: number; totalSold: number; unit: string;
}
export interface DashboardData {
  kpi: FinanceSummary;
  workers: { totalActive: number; workingToday: number };
  monthlyTrend: TrendPoint[];
  harvestTrend: HarvestPoint[];
  activeCrops: ActiveCropRow[];
  outOfStock: { id: string; name: string; unit: string; category: string; lastPurchased: string | null }[];
  inventoryValue: number;
  counts: { activeCrops: number; inventoryItems: number; outOfStock: number };
  recent: FinanceTx[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Last `n` calendar months ending at `today`, oldest first. */
export function lastMonths(n: number, today = new Date()) {
  const out: { key: string; label: string }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    out.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
    });
  }
  return out;
}

export const dashboardRepo = (db: Db) => ({
  async load(farmId: string, range: DateRange = {}, months = 6): Promise<DashboardData> {
    const fin = financeRepo(db);
    const today = todayStr();
    const [kpi, recent, workerCount, workingToday] = await Promise.all([
      fin.summary(farmId, range),
      fin.transactions(farmId, range, 'ALL', { limit: 8 }),
      db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workers WHERE farm_id = ? AND is_active = 1', [farmId]),
      db.get<{ n: number }>(
        `SELECT COUNT(DISTINCT worker_id) AS n FROM worker_attendance WHERE farm_id = ? AND date = ? AND status IN ('P','H')`,
        [farmId, today],
      ),
    ]);

    const buckets = lastMonths(months);
    const firstDay = `${buckets[0].key}-01`;
    const trendRows = await db.all<{ m: string; category: string; amt: number }>(
      `SELECT substr(date,1,7) AS m, category, SUM(amount_paise) AS amt FROM (
         SELECT sale_date AS date, 'income' AS category, total_amount_paise AS amount_paise FROM crop_sales WHERE farm_id = ?1
         UNION ALL SELECT transaction_date, 'income', total_amount_paise FROM inventory_transactions WHERE farm_id = ?1 AND type='sell'
         UNION ALL SELECT transaction_date, 'expense', total_amount_paise FROM inventory_transactions WHERE farm_id = ?1 AND type='buy'
         UNION ALL SELECT payment_date, CASE WHEN type='LOAN_SETTLEMENT' THEN 'income' ELSE 'expense' END, amount_paise
           FROM worker_transactions
          WHERE farm_id = ?1 AND type IN ('PAYOUT','ADVANCE','BONUS','LOAN_SETTLEMENT') AND amount_paise > 0
         UNION ALL SELECT paid_date, 'expense', amount_paise
           FROM service_payments WHERE farm_id = ?1
       ) WHERE date >= ?2 GROUP BY m, category`,
      [farmId, firstDay],
    );
    const monthlyTrend: TrendPoint[] = buckets.map((b) => ({
      monthKey: b.key, label: b.label,
      income: toRupees(trendRows.find((r) => r.m === b.key && r.category === 'income')?.amt),
      expense: toRupees(trendRows.find((r) => r.m === b.key && r.category === 'expense')?.amt),
    }));

    const harvestRows = await db.all<{ m: string; q: number }>(
      `SELECT substr(harvest_date,1,7) AS m, SUM(quantity) AS q FROM crop_harvests WHERE farm_id = ? AND harvest_date >= ? GROUP BY m`,
      [farmId, firstDay],
    );
    const harvestTrend: HarvestPoint[] = buckets.map((b) => ({
      monthKey: b.key, label: b.label, quantity: harvestRows.find((r) => r.m === b.key)?.q ?? 0,
    }));

    const crops = await db.all<any>(
      `SELECT c.*,
         COALESCE((SELECT SUM(quantity) FROM crop_harvests h WHERE h.crop_id = c.id), 0) AS harvested,
         COALESCE((SELECT SUM(quantity) FROM crop_sales s WHERE s.crop_id = c.id), 0) AS sold
       FROM crops c WHERE c.farm_id = ? AND c.is_archived = 0
       ORDER BY c.expected_harvest_date IS NULL, c.expected_harvest_date ASC LIMIT 12`,
      [farmId],
    );
    const activeCrops: ActiveCropRow[] = crops.map((c) => ({
      id: c.id, name: c.name, variety: c.variety, plantingDate: c.planting_date, expectedHarvestDate: c.expected_harvest_date,
      areaPlanted: c.area_planted, areaUnit: c.area_unit, totalHarvested: c.harvested, totalSold: c.sold, unit: c.harvest_unit,
    }));

    const stock = await db.all<any>(
      `SELECT i.id, i.name, i.unit, c.name AS category, i.current_quantity AS qty, i.avg_unit_cost_paise AS avg,
         (SELECT MAX(transaction_date) FROM inventory_transactions t WHERE t.item_id = i.id AND t.type='buy') AS last_purchased
       FROM inventory_items i LEFT JOIN inventory_categories c ON c.id = i.category_id WHERE i.farm_id = ? ORDER BY i.name COLLATE NOCASE`,
      [farmId],
    );
    const out = stock.filter((s) => s.qty === 0);
    const inventoryValue = toRupees(Math.round(stock.reduce((a, s) => a + s.qty * s.avg, 0)));

    return {
      kpi,
      workers: { totalActive: workerCount?.n ?? 0, workingToday: workingToday?.n ?? 0 },
      monthlyTrend, harvestTrend, activeCrops,
      outOfStock: out.slice(0, 6).map((s) => ({ id: s.id, name: s.name, unit: s.unit, category: s.category ?? '', lastPurchased: s.last_purchased })),
      inventoryValue,
      counts: { activeCrops: activeCrops.length, inventoryItems: stock.length, outOfStock: out.length },
      recent,
    };
  },
});
