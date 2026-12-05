import type { Db } from './db';
import {
  AppError, newId, nowIso, requireDate, requirePositive, requireText, round4, toPaise, toRupees,
} from './util';

export const ACTIVITIES = [
  'PLANTING', 'FERTILISATION', 'SPRAY', 'IRRIGATION', 'MULCHING', 'PRUNING', 'PLUCKING', 'DEHUSKING', 'SORTING', 'GENERAL',
] as const;
export type Activity = (typeof ACTIVITIES)[number];
const normActivity = (a?: string | null): Activity | null => {
  const u = a?.trim().toUpperCase();
  return u && (ACTIVITIES as readonly string[]).includes(u) ? (u as Activity) : null;
};

export interface InvCategory { id: string; name: string; isDefault: boolean }
export interface InvItem {
  id: string; farmId: string; categoryId: string; categoryName: string; name: string; unit: string;
  currentQuantity: number; avgUnitCost: number; stockValue: number; notes: string | null; lastPurchased: string | null;
}
export interface InvTx {
  id: string; itemId: string; itemName: string; unit: string; type: 'buy' | 'sell' | 'use';
  activityType: Activity | null; cropId: string | null; cropName: string | null;
  quantity: number; unitPrice: number; totalAmount: number; date: string; notes: string | null;
}

const mapItem = (r: any): InvItem => {
  const avg = toRupees(r.avg_unit_cost_paise);
  return {
    id: r.id, farmId: r.farm_id, categoryId: r.category_id, categoryName: r.category_name ?? '', name: r.name,
    unit: r.unit, currentQuantity: r.current_quantity, avgUnitCost: avg,
    stockValue: Math.round(r.current_quantity * avg * 100) / 100, notes: r.notes, lastPurchased: r.last_purchased ?? null,
  };
};
const mapTx = (r: any): InvTx => ({
  id: r.id, itemId: r.item_id, itemName: r.item_name ?? '', unit: r.unit ?? '', type: r.type,
  activityType: r.activity_type, cropId: r.crop_id, cropName: r.crop_name ?? null, quantity: r.quantity,
  unitPrice: toRupees(r.unit_price_paise), totalAmount: toRupees(r.total_amount_paise),
  date: r.transaction_date, notes: r.notes,
});

const ITEM_SELECT = `
  SELECT i.*, c.name AS category_name,
    (SELECT MAX(t.transaction_date) FROM inventory_transactions t WHERE t.item_id = i.id AND t.type = 'buy') AS last_purchased
  FROM inventory_items i LEFT JOIN inventory_categories c ON c.id = i.category_id`;

const TX_SELECT = `
  SELECT t.*, i.name AS item_name, i.unit AS unit, cr.name AS crop_name
  FROM inventory_transactions t
  JOIN inventory_items i ON i.id = t.item_id
  LEFT JOIN crops cr ON cr.id = t.crop_id`;

export const inventoryRepo = (db: Db) => ({
  async categories(farmId: string): Promise<InvCategory[]> {
    const rows = await db.all<any>(
      `SELECT * FROM inventory_categories WHERE is_default = 1 OR farm_id = ? ORDER BY is_default DESC, rowid ASC`,
      [farmId],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, isDefault: !!r.is_default }));
  },

  async createCategory(farmId: string, name: string): Promise<InvCategory> {
    const n = requireText(name, 'Category name');
    const dup = await db.get(
      `SELECT 1 FROM inventory_categories WHERE lower(name) = lower(?) AND (is_default = 1 OR farm_id = ?)`, [n, farmId],
    );
    if (dup) throw new AppError('A category with this name already exists', 'DUPLICATE');
    const id = newId();
    await db.run(
      `INSERT INTO inventory_categories (id, farm_id, name, is_default, created_at) VALUES (?,?,?,0,?)`,
      [id, farmId, n, nowIso()],
    );
    return { id, name: n, isDefault: false };
  },

  async items(farmId: string): Promise<InvItem[]> {
    const rows = await db.all<any>(`${ITEM_SELECT} WHERE i.farm_id = ? ORDER BY i.name COLLATE NOCASE`, [farmId]);
    return rows.map(mapItem);
  },

  async item(id: string): Promise<InvItem> {
    const r = await db.get<any>(`${ITEM_SELECT} WHERE i.id = ?`, [id]);
    if (!r) throw new AppError('Item not found', 'NOT_FOUND');
    return mapItem(r);
  },

  async createItem(
    farmId: string,
    input: { name: string; categoryId: string; unit: string; notes?: string | null },
  ): Promise<InvItem> {
    const farm = await db.get<any>('SELECT is_active FROM farms WHERE id = ?', [farmId]);
    if (!farm) throw new AppError('Farm not found', 'NOT_FOUND');
    if (!farm.is_active) throw new AppError('Cannot add items to an archived farm', 'FARM_DELETED');
    const cat = await db.get('SELECT 1 FROM inventory_categories WHERE id = ?', [input.categoryId]);
    if (!cat) throw new AppError('Category not found', 'NOT_FOUND');
    const id = newId(); const ts = nowIso();
    await db.run(
      `INSERT INTO inventory_items (id,farm_id,category_id,name,unit,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)`,
      [id, farmId, input.categoryId, requireText(input.name, 'Item name'), requireText(input.unit, 'Unit'), input.notes?.trim() || null, ts, ts],
    );
    return this.item(id);
  },

  async updateItem(id: string, input: { name: string; categoryId: string; unit: string; notes?: string | null }) {
    await this.item(id);
    await db.run(
      `UPDATE inventory_items SET name=?, category_id=?, unit=?, notes=?, updated_at=? WHERE id=?`,
      [requireText(input.name, 'Item name'), input.categoryId, requireText(input.unit, 'Unit'), input.notes?.trim() || null, nowIso(), id],
    );
    return this.item(id);
  },

  async deleteItem(id: string) {
    await this.item(id);
    const used = await db.get<any>('SELECT COUNT(*) AS n FROM inventory_transactions WHERE item_id = ?', [id]);
    if (used?.n > 0) throw new AppError('Item has transactions and cannot be deleted', 'IN_USE');
    await db.run('DELETE FROM inventory_items WHERE id = ?', [id]);
  },

  /** Weighted-average purchase cost across all buy transactions of the item. */
  async recomputeAvgCost(itemId: string) {
    const r = await db.get<any>(
      `SELECT SUM(quantity) AS q, SUM(total_amount_paise) AS t FROM inventory_transactions WHERE item_id = ? AND type = 'buy'`,
      [itemId],
    );
    const avg = r?.q > 0 ? Math.round(r.t / r.q) : 0;
    await db.run('UPDATE inventory_items SET avg_unit_cost_paise=?, updated_at=? WHERE id=?', [avg, nowIso(), itemId]);
  },

  async buy(itemId: string, input: {
    quantity: number; unitPrice: number; date: string; notes?: string | null; activityType?: string | null; cropId?: string | null;
  }) {
    const item = await this.item(itemId);
    const qty = requirePositive(input.quantity, 'Quantity');
    const unitPaise = toPaise(Number(input.unitPrice));
    if (!Number.isFinite(unitPaise) || unitPaise < 0) throw new AppError('Unit price must be 0 or more');
    await db.tx(async () => {
      await db.run(
        `INSERT INTO inventory_transactions (id,farm_id,item_id,crop_id,type,activity_type,quantity,unit_price_paise,total_amount_paise,transaction_date,notes,created_at)
         VALUES (?,?,?,?,'buy',?,?,?,?,?,?,?)`,
        [newId(), item.farmId, itemId, input.cropId || null, normActivity(input.activityType), qty, unitPaise,
         Math.round(qty * unitPaise), requireDate(input.date, 'Date'), input.notes?.trim() || null, nowIso()],
      );
      await db.run('UPDATE inventory_items SET current_quantity = ?, updated_at = ? WHERE id = ?',
        [round4(item.currentQuantity + qty), nowIso(), itemId]);
      await this.recomputeAvgCost(itemId);
    });
  },

  async sell(itemId: string, input: { quantity: number; unitPrice: number; date: string; notes?: string | null }) {
    const item = await this.item(itemId);
    const qty = requirePositive(input.quantity, 'Quantity');
    const unitPaise = toPaise(requirePositive(input.unitPrice, 'Price'));
    if (qty > item.currentQuantity + 0.00005) throw new AppError(`Only ${item.currentQuantity} ${item.unit} in stock`, 'INSUFFICIENT_STOCK');
    await db.tx(async () => {
      await db.run(
        `INSERT INTO inventory_transactions (id,farm_id,item_id,type,quantity,unit_price_paise,total_amount_paise,transaction_date,notes,created_at)
         VALUES (?,?,?,'sell',?,?,?,?,?,?)`,
        [newId(), item.farmId, itemId, qty, unitPaise, Math.round(qty * unitPaise), requireDate(input.date, 'Date'), input.notes?.trim() || null, nowIso()],
      );
      await db.run('UPDATE inventory_items SET current_quantity = ?, updated_at = ? WHERE id = ?',
        [Math.max(0, round4(item.currentQuantity - qty)), nowIso(), itemId]);
    });
  },

  /** On-farm consumption: reduces stock, no cash movement. */
  async use(itemId: string, input: {
    quantity: number; date: string; notes?: string | null; activityType?: string | null; cropId?: string | null;
  }) {
    const item = await this.item(itemId);
    const qty = requirePositive(input.quantity, 'Quantity');
    if (qty > item.currentQuantity + 0.00005) throw new AppError(`Only ${item.currentQuantity} ${item.unit} in stock`, 'INSUFFICIENT_STOCK');
    await db.tx(async () => {
      await db.run(
        `INSERT INTO inventory_transactions (id,farm_id,item_id,crop_id,type,activity_type,quantity,unit_price_paise,total_amount_paise,transaction_date,notes,created_at)
         VALUES (?,?,?,?,'use',?,?,0,0,?,?,?)`,
        [newId(), item.farmId, itemId, input.cropId || null, normActivity(input.activityType) ?? 'GENERAL', qty,
         requireDate(input.date, 'Date'), input.notes?.trim() || null, nowIso()],
      );
      await db.run('UPDATE inventory_items SET current_quantity = ?, updated_at = ? WHERE id = ?',
        [Math.max(0, round4(item.currentQuantity - qty)), nowIso(), itemId]);
    });
  },

  async tag(txId: string, input: { cropId?: string | null; activityType?: string | null }) {
    const tx = await db.get<any>('SELECT id FROM inventory_transactions WHERE id = ?', [txId]);
    if (!tx) throw new AppError('Transaction not found', 'NOT_FOUND');
    if (input.cropId !== undefined) await db.run('UPDATE inventory_transactions SET crop_id=? WHERE id=?', [input.cropId || null, txId]);
    if (input.activityType !== undefined) await db.run('UPDATE inventory_transactions SET activity_type=? WHERE id=?', [normActivity(input.activityType), txId]);
  },

  async transactions(itemId: string): Promise<InvTx[]> {
    const rows = await db.all<any>(`${TX_SELECT} WHERE t.item_id = ? ORDER BY t.transaction_date DESC, t.created_at DESC`, [itemId]);
    return rows.map(mapTx);
  },

  async usages(farmId: string, opts: { untaggedOnly?: boolean; from?: string; to?: string } = {}): Promise<InvTx[]> {
    const where = ['t.farm_id = ?', "t.type = 'use'"]; const p: (string | number)[] = [farmId];
    if (opts.untaggedOnly) where.push('t.crop_id IS NULL');
    if (opts.from) { where.push('t.transaction_date >= ?'); p.push(opts.from); }
    if (opts.to) { where.push('t.transaction_date <= ?'); p.push(opts.to); }
    const rows = await db.all<any>(`${TX_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.transaction_date DESC, t.created_at DESC`, p);
    return rows.map(mapTx);
  },
});
