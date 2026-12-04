import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb } from './nodeDb';
import { createRepos, AppError, lastMonths } from '../index';

const D = '2026-11-10';

async function setup() {
  const db = await freshDb();
  const r = createRepos(db);
  const farm = await r.farms.create({ name: 'Home Farm', location: 'Coorg', totalArea: 5 });
  return { db, r, farm };
}
const rejects = (p: Promise<unknown>, code: string) =>
  assert.rejects(p, (e: any) => e instanceof AppError && e.code === code);

test('migration seeds profile + default categories and sets first farm active', async () => {
  const { r, farm } = await setup();
  assert.equal((await r.profile.get()).activeFarmId, farm.id);
  assert.equal((await r.inventory.categories(farm.id)).length, 13);
});

test('farm validation, archive and edit lock', async () => {
  const { r, farm } = await setup();
  await rejects(r.farms.create({ name: '', location: 'x' }), 'BAD_REQUEST');
  const second = await r.farms.create({ name: 'Second', location: 'Hassan' });
  await r.farms.archive(farm.id);
  assert.equal((await r.profile.get()).activeFarmId, second.id);
  await rejects(r.farms.update(farm.id, { name: 'n', location: 'l' }), 'FARM_DELETED');
  await rejects(r.crops.create(farm.id, { name: 'Tea', plantingDate: D }), 'FARM_DELETED');
  await r.farms.restore(farm.id);
  assert.equal((await r.farms.list()).length, 2);
});

test('crop harvest -> segregation -> sale keeps per-grade stock consistent', async () => {
  const { r, farm } = await setup();
  const crop = await r.crops.create(farm.id, { name: 'Pepper', harvestUnit: 'kg', plantingDate: '2026-01-01' });
  await r.crops.addHarvest(crop.id, { quantity: 100, harvestDate: D });
  await r.crops.segregate(crop.id, { targetGrade: 'A', quantity: 60, date: D });
  await rejects(r.crops.segregate(crop.id, { targetGrade: 'B', quantity: 50, date: D }), 'INSUFFICIENT_STOCK');
  await r.crops.sell(crop.id, { grade: 'A', quantity: 25, unitPrice: 400.5, saleDate: D, buyerName: 'Mandi' });
  await rejects(r.crops.sell(crop.id, { grade: 'A', quantity: 40, unitPrice: 400, saleDate: D }), 'INSUFFICIENT_STOCK');
  const d = await r.crops.detail(crop.id);
  assert.deepEqual(d.stock, [{ grade: 'Unsegregated', quantity: 40 }, { grade: 'A', quantity: 35 }]);
  assert.equal(d.totalRevenue, 10012.5);
  await rejects(r.crops.deleteHarvest(d.harvests[0].id, crop.id), 'IN_USE');
});

test('inventory buy/sell/use maintains stock and weighted average cost', async () => {
  const { r, farm } = await setup();
  const cat = (await r.inventory.categories(farm.id)).find((c) => c.name === 'Fertiliser')!;
  const item = await r.inventory.createItem(farm.id, { name: 'Urea', categoryId: cat.id, unit: 'kg' });
  await r.inventory.buy(item.id, { quantity: 100, unitPrice: 10, date: D });
  await r.inventory.buy(item.id, { quantity: 100, unitPrice: 20, date: D });
  let it = await r.inventory.item(item.id);
  assert.equal(it.currentQuantity, 200);
  assert.equal(it.avgUnitCost, 15);
  await r.inventory.use(item.id, { quantity: 50, date: D, activityType: 'fertilisation' });
  await r.inventory.sell(item.id, { quantity: 30, unitPrice: 18, date: D });
  await rejects(r.inventory.use(item.id, { quantity: 500, date: D }), 'INSUFFICIENT_STOCK');
  it = await r.inventory.item(item.id);
  assert.equal(it.currentQuantity, 120);
  await rejects(r.inventory.deleteItem(item.id), 'IN_USE');
});

test('finance: farm-wide vs crop-tagged views', async () => {
  const { r, farm } = await setup();
  const crop = await r.crops.create(farm.id, { name: 'Coffee', plantingDate: '2026-01-01' });
  const cat = (await r.inventory.categories(farm.id))[0];
  const item = await r.inventory.createItem(farm.id, { name: 'Seed', categoryId: cat.id, unit: 'kg' });
  await r.inventory.buy(item.id, { quantity: 10, unitPrice: 100, date: D });            // expense 1000
  await r.inventory.use(item.id, { quantity: 4, date: D, cropId: crop.id });            // 4 * 100 = 400 attributed
  await r.inventory.sell(item.id, { quantity: 2, unitPrice: 150, date: D });            // income 300
  await r.crops.addHarvest(crop.id, { quantity: 10, harvestDate: D });
  await r.crops.sell(crop.id, { quantity: 10, unitPrice: 250, saleDate: D });           // income 2500

  const all = await r.finance.summary(farm.id);
  assert.deepEqual(all, { totalIncome: 2800, totalExpense: 1000, netProfit: 1800 });

  const cropView = await r.finance.summary(farm.id, {}, crop.id);
  assert.deepEqual(cropView, { totalIncome: 2500, totalExpense: 400, netProfit: 2100 });

  const outRange = await r.finance.summary(farm.id, { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(outRange.netProfit, 0);

  const txs = await r.finance.transactions(farm.id);
  assert.equal(txs.length, 3);
  assert.equal((await r.finance.transactions(farm.id, {}, 'UNTAGGED')).length, 2);

  const pnl = await r.finance.cropSummary(farm.id);
  assert.equal(pnl.length, 1);
  assert.deepEqual([pnl[0].revenue, pnl[0].materialCost, pnl[0].netProfit, pnl[0].marginPct], [2500, 400, 2100, 84]);
});

test('dashboard aggregates KPIs, trend and low stock', async () => {
  const { r, farm } = await setup();
  const crop = await r.crops.create(farm.id, { name: 'Tea', plantingDate: '2026-01-01', expectedHarvestDate: '2026-12-30' });
  const cat = (await r.inventory.categories(farm.id))[0];
  const empty = await r.inventory.createItem(farm.id, { name: 'Empty item', categoryId: cat.id, unit: 'l' });
  const full = await r.inventory.createItem(farm.id, { name: 'Full item', categoryId: cat.id, unit: 'l' });
  const today = new Date().toISOString().slice(0, 10);
  await r.inventory.buy(full.id, { quantity: 10, unitPrice: 50, date: today });
  await r.crops.addHarvest(crop.id, { quantity: 20, harvestDate: today });
  await r.crops.sell(crop.id, { quantity: 5, unitPrice: 100, saleDate: today });
  const d = await r.dashboard.load(farm.id);
  assert.equal(d.kpi.totalIncome, 500);
  assert.equal(d.kpi.totalExpense, 500);
  assert.equal(d.monthlyTrend.length, 6);
  assert.equal(d.monthlyTrend[5].income, 500);
  assert.equal(d.harvestTrend[5].quantity, 20);
  assert.deepEqual(d.outOfStock.map((x) => x.id), [empty.id]);
  assert.equal(d.inventoryValue, 500);
  assert.equal(d.activeCrops[0].totalHarvested, 20);
  assert.equal(lastMonths(3, new Date(2026, 0, 15)).map((m) => m.key).join(), '2025-11,2025-12,2026-01');
});
