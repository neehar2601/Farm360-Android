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
  assert.deepEqual(d.stock, [{ grade: 'Unsegregated', unit: 'kg', quantity: 40 }, { grade: 'A', unit: 'kg', quantity: 35 }]);
  assert.equal(d.totalRevenue, 10012.5);
  await rejects(r.crops.deleteHarvest(d.harvests[0].id, crop.id), 'IN_USE');
});

test('crop processing: cross-unit dehusking, coffee drying mixed-batch segregation & bucket-locked sales', async () => {
  const { r, farm } = await setup();
  // 1. Coconut cross-unit dehusking (pieces -> kg)
  const coco = await r.crops.create(farm.id, { name: 'Coconut', harvestUnit: 'pieces', plantingDate: '2026-01-01' });
  await r.crops.addHarvest(coco.id, { quantity: 1000, unit: 'pieces', harvestDate: D });
  await r.crops.segregate(coco.id, {
    sourceGrade: 'Unsegregated', sourceUnit: 'pieces', date: D, notes: 'Dehusked 600 coconuts',
    batches: [{ targetGrade: 'Dehusked', quantity: 600, outputQuantity: 250, outputUnit: 'kg' }],
  });
  await rejects(r.crops.segregate(coco.id, {
    sourceGrade: 'Unsegregated', sourceUnit: 'pieces', date: D,
    batches: [{ targetGrade: 'Dehusked', quantity: 500, outputQuantity: 200, outputUnit: 'kg' }],
  }), 'INSUFFICIENT_STOCK');

  let cd = await r.crops.detail(coco.id);
  assert.deepEqual(cd.stock, [
    { grade: 'Unsegregated', unit: 'pieces', quantity: 400 },
    { grade: 'Dehusked', unit: 'kg', quantity: 250 },
  ]);

  // Bucket-locked sales: Dehusked in kg works, Dehusked in pieces fails
  await r.crops.sell(coco.id, { grade: 'Dehusked', unit: 'kg', quantity: 150, unitPrice: 45, saleDate: D, buyerName: 'Buyer A' });
  await rejects(r.crops.sell(coco.id, { grade: 'Dehusked', unit: 'pieces', quantity: 10, unitPrice: 20, saleDate: D }), 'INSUFFICIENT_STOCK');
  await r.crops.sell(coco.id, { grade: 'Unsegregated', unit: 'pieces', quantity: 200, unitPrice: 20, saleDate: D, buyerName: 'Buyer B' });

  cd = await r.crops.detail(coco.id);
  assert.deepEqual(cd.stock, [
    { grade: 'Unsegregated', unit: 'pieces', quantity: 200 },
    { grade: 'Dehusked', unit: 'kg', quantity: 100 },
  ]);
  assert.equal(cd.totalRevenue, 10750);
  assert.equal(cd.segregations[0].outputQuantity, 250);
  assert.equal(cd.segregations[0].outputUnit, 'kg');
  assert.equal(cd.segregations[0].notes, 'Dehusked 600 coconuts');

  // 2. Coffee drying & mixed-batch single segregation (same-unit shrinkage + regular sort)
  const coffee = await r.crops.create(farm.id, { name: 'Coffee', harvestUnit: 'kg', plantingDate: '2026-01-01' });
  await r.crops.addHarvest(coffee.id, { quantity: 500, harvestDate: D });
  await r.crops.segregate(coffee.id, {
    sourceGrade: 'Unsegregated', sourceUnit: 'kg', date: D, notes: 'Sun-dried parchment + B-grade cherries',
    batches: [
      { targetGrade: 'Dried Parchment', quantity: 400, outputQuantity: 120, outputUnit: 'kg' },
      { targetGrade: 'B-Grade', quantity: 100 },
    ],
  });
  const cof = await r.crops.detail(coffee.id);
  assert.deepEqual(cof.stock, [
    { grade: 'B-Grade', unit: 'kg', quantity: 100 },
    { grade: 'Dried Parchment', unit: 'kg', quantity: 120 },
  ]);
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
  assert.deepEqual(all, { totalIncome: 2800, totalExpense: 1000, laborExpense: 0, materialExpense: 1000, serviceExpense: 0, netProfit: 1800 });

  const cropView = await r.finance.summary(farm.id, {}, crop.id);
  assert.deepEqual(cropView, { totalIncome: 2500, totalExpense: 400, laborExpense: 0, materialExpense: 400, serviceExpense: 0, netProfit: 2100 });

  const outRange = await r.finance.summary(farm.id, { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(outRange.netProfit, 0);

  const txs = await r.finance.transactions(farm.id);
  assert.equal(txs.length, 3);
  // UNTAGGED is cost-allocation mode: inventory sell (crop_id NULL) only (buy is excluded in non-ALL, use was tagged to crop)
  assert.equal((await r.finance.transactions(farm.id, {}, 'UNTAGGED')).length, 1);

  const pnl = await r.finance.cropSummary(farm.id);
  assert.equal(pnl.length, 1);
  assert.deepEqual([pnl[0].revenue, pnl[0].materialCost, pnl[0].laborCost, pnl[0].netProfit, pnl[0].marginPct], [2500, 400, 0, 2100, 84]);
});

test('workers: effective-dated wage history, attendance lock, settle-and-lock payout, carry-forward & finance integration', async () => {
  const { r, farm } = await setup();
  const crop = await r.crops.create(farm.id, { name: 'Coffee', plantingDate: '2026-01-01' });
  const w = await r.workers.create(farm.id, { name: 'Ramesh', role: 'Plucker', contact: '9876543210', perDaySalary: 500 });

  // Duplicate active phone on same farm is rejected
  await rejects(r.workers.create(farm.id, { name: 'Other', contact: '9876543210', perDaySalary: 400 }), 'WORKER_DUPLICATE_ON_FARM');

  // Mark attendance at initial ₹500 rate
  await r.workers.markAttendance(farm.id, { workerId: w.id, date: '2026-11-01', status: 'P', activityType: 'PLUCKING', cropId: crop.id }); // 500
  await r.workers.markAttendance(farm.id, { workerId: w.id, date: '2026-11-02', status: 'H', activityType: 'PLUCKING', cropId: crop.id }); // 250

  // Raise wage to ₹600 effective 2026-11-05 (must NOT re-price Nov 1-2!)
  await r.workers.update(w.id, { name: 'Ramesh', role: 'Plucker', contact: '9876543210', perDaySalary: 600, effectiveFrom: '2026-11-05' });
  await r.workers.markAttendance(farm.id, { workerId: w.id, date: '2026-11-05', status: 'P', activityType: 'SPRAY', cropId: crop.id }); // 600

  // Advance ₹400, Bonus ₹150
  await r.workers.recordAdvance(farm.id, { workerId: w.id, amount: 400, paymentDate: '2026-11-03' });
  await r.workers.recordBonus(farm.id, { workerId: w.id, amount: 150, paymentDate: '2026-11-04' });

  // Overview before settlement: gross = 500 + 250 + 600 = 1350, bonus = 150, unpaid = 1500, loan = 400
  let ov = (await r.workers.overview(farm.id))[0];
  assert.equal(ov.unsettledGross, 1350);
  assert.equal(ov.bonusSinceSettlement, 150);
  assert.equal(ov.unpaidCarryforwardSalary, 1500);
  assert.equal(ov.loanBalance, 400);

  // Settle-and-lock payout on 2026-11-05: deduct ₹300 loan, pay ₹1000 cash -> ₹200 carry-forward
  const payout = await r.workers.processPayout(farm.id, {
    workerId: w.id, amount: 1000, loanDeducted: 300, paymentDate: '2026-11-05', paymentMode: 'CASH',
  });
  assert.equal(payout.periodGross, 1350);
  assert.equal(payout.periodBonus, 150);
  assert.equal(payout.totalOwed, 1500);
  assert.equal(payout.advanceDeducted, 300);
  assert.equal(payout.netPayable, 1200);
  assert.equal(payout.cashPaid, 1000);
  assert.equal(payout.carryForwardOut, 200);
  assert.equal(payout.settledThrough, '2026-11-05');

  // Attendance & wage change on or before 2026-11-05 are now locked!
  await rejects(r.workers.markAttendance(farm.id, { workerId: w.id, date: '2026-11-05', status: 'A' }), 'PERIOD_SETTLED');
  await rejects(r.workers.update(w.id, { name: 'Ramesh', perDaySalary: 700, effectiveFrom: '2026-11-05' }), 'RATE_DATE_SETTLED');
  await rejects(r.workers.processPayout(farm.id, { workerId: w.id, amount: 100, paymentDate: '2026-11-05' }), 'PERIOD_SETTLED');

  // Next cycle: mark 2026-11-06 P (₹600) + adjustment (-₹50) -> carryIn 200 + 600 - 50 = 750 owed
  await r.workers.markAttendance(farm.id, { workerId: w.id, date: '2026-11-06', status: 'P', activityType: 'GENERAL' });
  await r.workers.recordAdjustment(farm.id, { workerId: w.id, amount: -50, paymentDate: '2026-11-06', notes: 'Correction' });
  ov = (await r.workers.overview(farm.id))[0];
  assert.equal(ov.carryIn, 200);
  assert.equal(ov.unsettledGross, 600);
  assert.equal(ov.bonusSinceSettlement, -50);
  assert.equal(ov.unpaidCarryforwardSalary, 750);
  assert.equal(ov.loanBalance, 100);

  // Farm Overview ('ALL') is cash-flow ONLY: advance (400) + bonus (150) + payout cash (1000) = 1550; NO daily LABOR_WORK rows!
  const finAll = await r.finance.summary(farm.id);
  assert.equal(finAll.laborExpense, 1550);
  assert.equal(finAll.totalExpense, 1550);
  const allTxs = await r.finance.transactions(farm.id);
  assert.equal(allTxs.some((t) => t.kind === 'LABOR_WORK'), false);
  assert.equal(allTxs.some((t) => t.kind === 'WORKER_PAYOUT'), true);

  // Crop-level view shows daily LABOR_WORK tagged to that crop (500 + 250 + 600 = 1350) and NO farm-wide payouts
  const finCrop = await r.finance.summary(farm.id, {}, crop.id);
  assert.equal(finCrop.laborExpense, 1350);
  const cropTxs = await r.finance.transactions(farm.id, {}, crop.id);
  assert.equal(cropTxs.some((t) => t.kind === 'LABOR_WORK'), true);
  assert.equal(cropTxs.some((t) => t.kind === 'WORKER_PAYOUT'), false);

  const pnl = await r.finance.cropSummary(farm.id);
  assert.equal(pnl[0].laborCost, 1350);

  const acts = await r.workers.activityBreakdown(farm.id);
  assert.equal(acts.find((a) => a.activityType === 'PLUCKING')?.totalLaborCost, 750);
  assert.equal(acts.find((a) => a.activityType === 'SPRAY')?.totalLaborCost, 600);
});

test('workers: per-day piece-rate wages (qty * rate & custom_wage) flow into overview, payouts & finance', async () => {
  const { r, farm } = await setup();
  const crop = await r.crops.create(farm.id, { name: 'Arecanut', plantingDate: '2026-01-01' });
  const w = await r.workers.create(farm.id, { name: 'Suresh', role: 'Dehusker', perDaySalary: 500 });

  // Day 1: Daily rate (₹500)
  await r.workers.markAttendance(farm.id, { workerId: w.id, date: '2026-11-01', status: 'P', activityType: 'GENERAL' });
  // Day 2: Piece-rate 50 kg @ ₹12/kg = ₹600 on DEHUSKING
  await r.workers.markAttendance(farm.id, {
    workerId: w.id, date: '2026-11-02', status: 'P', activityType: 'DEHUSKING', cropId: crop.id,
    wageType: 'PIECE_RATE', workQuantity: 50, workUnit: 'kg', unitRate: 12,
  });
  // Day 3: Piece-rate direct custom wage ₹850
  await r.workers.markAttendance(farm.id, {
    workerId: w.id, date: '2026-11-03', status: 'H', activityType: 'PLUCKING', cropId: crop.id,
    wageType: 'PIECE_RATE', customWage: 850,
  });
  // Missing qty/rate & customWage must fail
  await rejects(r.workers.markAttendance(farm.id, {
    workerId: w.id, date: '2026-11-04', status: 'P', wageType: 'PIECE_RATE',
  }), 'BAD_REQUEST');

  // Overview gross = 500 + 600 + 850 = 1950
  const ov = (await r.workers.overview(farm.id))[0];
  assert.equal(ov.unsettledGross, 1950);
  assert.equal(ov.unpaidCarryforwardSalary, 1950);

  // Crop P&L & Activity breakdown reflect piece-rate (600 + 850 = 1450)
  const pnl = await r.finance.cropSummary(farm.id);
  assert.equal(pnl[0].laborCost, 1450); // 600 + 850
  const acts = await r.workers.activityBreakdown(farm.id);
  assert.equal(acts.find((a) => a.activityType === 'DEHUSKING')?.totalLaborCost, 600);
  assert.equal(acts.find((a) => a.activityType === 'PLUCKING')?.totalLaborCost, 850);

  // Before payout, Farm Overview cash-flow laborExpense is 0 (no cash paid yet)
  assert.equal((await r.finance.summary(farm.id)).laborExpense, 0);

  // Settle payout honours piece-rate gross (1950) and records ₹1500 cash payout in Farm Overview
  const pay = await r.workers.processPayout(farm.id, { workerId: w.id, amount: 1500, paymentDate: '2026-11-03' });
  assert.equal(pay.periodGross, 1950);
  assert.equal(pay.cashPaid, 1500);
  assert.equal(pay.carryForwardOut, 450);
  assert.equal((await r.finance.summary(farm.id)).laborExpense, 1500);
});

test('finance: manual machine rentals & hired services flow into summary, ledger, crop P&L & delete cleanly', async () => {
  const { r, farm } = await setup();
  const crop = await r.crops.create(farm.id, { name: 'Paddy', plantingDate: '2026-01-01' });

  // Machine rental by qty * rate (4 hours @ ₹900/hr = ₹3600) tagged to Paddy
  const rental = await r.finance.createExpense(farm.id, {
    sourceType: 'EQUIPMENT_RENTAL', serviceName: 'Harvester', providerName: 'Raju Tractors',
    quantity: 4, unit: 'hours', unitRate: 900, paymentMethod: 'UPI', paidDate: D,
    cropId: crop.id, activityType: 'PLUCKING', notes: 'Paddy harvesting',
  });
  assert.equal(rental.amount, 3600);

  // Flat hired service (₹1200) untagged
  const svc = await r.finance.createExpense(farm.id, {
    sourceType: 'HIRED_SERVICE', serviceName: 'Fencing repair', amount: 1200, paidDate: D,
  });
  assert.equal(svc.amount, 1200);

  // Summary & Crop P&L
  const sAll = await r.finance.summary(farm.id);
  assert.equal(sAll.serviceExpense, 4800);
  assert.equal(sAll.totalExpense, 4800);

  const sCrop = await r.finance.summary(farm.id, {}, crop.id);
  assert.equal(sCrop.serviceExpense, 3600);

  const pnl = await r.finance.cropSummary(farm.id);
  assert.equal(pnl[0].serviceCost, 3600);
  assert.equal(pnl[0].totalExpense, 3600);

  const txs = await r.finance.transactions(farm.id);
  assert.equal(txs.length, 2);
  assert.equal(txs.some((t) => t.kind === 'EQUIPMENT_RENTAL' && t.title.includes('Harvester')), true);

  // Delete manual expense
  await r.finance.deleteExpense(farm.id, rental.id);
  assert.equal((await r.finance.summary(farm.id)).serviceExpense, 1200);
  await rejects(r.finance.deleteExpense(farm.id, rental.id), 'NOT_FOUND');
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
