import type { Repos } from './index';
import { todayStr } from './util';

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Creates a realistic "Demo Plantation (Sample)" farm with crops, harvests,
 * segregations, sales, workers, attendance, payroll, and inventory so a new
 * user can immediately explore every dashboard chart, P&L, and workflow.
 */
export async function seedDemoFarm(repos: Repos) {
  const existing = (await repos.farms.list(true)).find((f) => f.name === 'Demo Plantation (Sample)' && f.isActive);
  if (existing) {
    await repos.profile.setActiveFarm(existing.id);
    return existing;
  }

  const farm = await repos.farms.create({
    name: 'Demo Plantation (Sample)',
    location: 'Madikeri, Kodagu',
    totalArea: 12.5,
    areaUnit: 'acres',
  });
  await repos.profile.setActiveFarm(farm.id);

  // 1. Crops, harvests, segregations & sales
  const coffee = await repos.crops.create(farm.id, {
    name: 'Arabica Coffee',
    variety: 'S795',
    cropType: 'perennial',
    harvestUnit: 'kg',
    areaPlanted: 8,
    areaUnit: 'acres',
    plantingDate: daysAgo(180),
    expectedHarvestDate: daysAgo(-30),
    notes: 'Main shade-grown coffee block',
  });
  await repos.crops.addHarvest(coffee.id, { quantity: 420, harvestDate: daysAgo(25), notes: 'First picking' });
  await repos.crops.addHarvest(coffee.id, { quantity: 310, harvestDate: daysAgo(10), notes: 'Second picking' });
  await repos.crops.segregate(coffee.id, { targetGrade: 'Grade A', quantity: 500, date: daysAgo(9) });
  await repos.crops.segregate(coffee.id, { targetGrade: 'Grade B', quantity: 150, date: daysAgo(9) });
  await repos.crops.sell(coffee.id, { grade: 'Grade A', quantity: 350, unitPrice: 280, buyerName: 'Kodagu Coffee Traders', saleDate: daysAgo(7) });
  await repos.crops.sell(coffee.id, { grade: 'Grade B', quantity: 100, unitPrice: 210, buyerName: 'Local Mandi', saleDate: daysAgo(4) });

  const pepper = await repos.crops.create(farm.id, {
    name: 'Black Pepper',
    variety: 'Panniyur-1',
    cropType: 'perennial',
    harvestUnit: 'kg',
    areaPlanted: 4.5,
    areaUnit: 'acres',
    plantingDate: daysAgo(150),
    expectedHarvestDate: daysAgo(-15),
    notes: 'Intercropped on silver oak standards',
  });
  await repos.crops.addHarvest(pepper.id, { quantity: 120, harvestDate: daysAgo(18), notes: 'Sun-dried batch' });
  await repos.crops.segregate(pepper.id, { targetGrade: 'Bold', quantity: 90, date: daysAgo(16) });
  await repos.crops.sell(pepper.id, { grade: 'Bold', quantity: 60, unitPrice: 620, buyerName: 'Malnad Spice Co.', saleDate: daysAgo(12) });

  // 2. Inventory items, purchases & crop-tagged usage
  const cats = await repos.inventory.categories(farm.id);
  const catId = (name: string) => cats.find((c) => c.name === name)?.id ?? cats[0].id;

  const npk = await repos.inventory.createItem(farm.id, { name: 'NPK 19-19-19', categoryId: catId('Fertiliser'), unit: 'kg', notes: 'Water-soluble fertiliser' });
  await repos.inventory.buy(npk.id, { quantity: 200, unitPrice: 75, date: daysAgo(40), activityType: 'FERTILISATION' });
  await repos.inventory.use(npk.id, { quantity: 80, date: daysAgo(20), activityType: 'FERTILISATION', cropId: coffee.id, notes: 'Coffee block fertigation' });
  await repos.inventory.use(npk.id, { quantity: 30, date: daysAgo(14), activityType: 'FERTILISATION', cropId: pepper.id });

  const neem = await repos.inventory.createItem(farm.id, { name: 'Neem Oil Spray', categoryId: catId('Pesticides'), unit: 'litre' });
  await repos.inventory.buy(neem.id, { quantity: 20, unitPrice: 450, date: daysAgo(30), activityType: 'SPRAY' });
  await repos.inventory.use(neem.id, { quantity: 8, date: daysAgo(15), activityType: 'SPRAY', cropId: coffee.id });

  const bags = await repos.inventory.createItem(farm.id, { name: 'Gunny Bags (50kg)', categoryId: catId('Packaging'), unit: 'piece' });
  await repos.inventory.buy(bags.id, { quantity: 50, unitPrice: 42, date: daysAgo(28) });
  await repos.inventory.use(bags.id, { quantity: 18, date: daysAgo(10), activityType: 'SORTING', cropId: coffee.id });

  // Out-of-stock item so the Dashboard low-stock alert is demonstrated
  await repos.inventory.createItem(farm.id, { name: 'Diesel Fuel', categoryId: catId('Fuel'), unit: 'litre', notes: 'For irrigation pump' });

  // 3. Workers, attendance, wage history, advance, bonus & settle-and-lock payout
  const ramesh = await repos.workers.create(farm.id, { name: 'Ramesh K.', role: 'Lead Plucker', contact: '9845011223', perDaySalary: 550, skills: 'Plucking, Pruning', location: 'Madikeri' });
  const lakshmi = await repos.workers.create(farm.id, { name: 'Lakshmi B.', role: 'Harvester', contact: '9845044556', perDaySalary: 500, skills: 'Sorting, Plucking', location: 'Suntikoppa' });
  const suresh = await repos.workers.create(farm.id, { name: 'Suresh M.', role: 'Sprayer & Irrigation', contact: '9845077889', perDaySalary: 600, skills: 'Spraying, Irrigation', location: 'Kushalnagar' });

  // Past cycle attendance (days 12..8 ago)
  for (const d of [12, 11, 10, 9, 8]) {
    await repos.workers.markAttendance(farm.id, { workerId: ramesh.id, date: daysAgo(d), status: 'P', activityType: 'PLUCKING', cropId: coffee.id });
    await repos.workers.markAttendance(farm.id, { workerId: lakshmi.id, date: daysAgo(d), status: d === 10 ? 'H' : 'P', activityType: 'SORTING', cropId: coffee.id });
    await repos.workers.markAttendance(farm.id, { workerId: suresh.id, date: daysAgo(d), status: d === 9 ? 'A' : 'P', activityType: 'SPRAY', cropId: pepper.id });
  }
  await repos.workers.recordAdvance(farm.id, { workerId: ramesh.id, amount: 1000, paymentDate: daysAgo(11), paymentMode: 'CASH', notes: 'Festival advance' });
  await repos.workers.recordBonus(farm.id, { workerId: lakshmi.id, amount: 250, paymentDate: daysAgo(9), paymentMode: 'CASH', notes: 'Best sorting quality' });

  // Settle Ramesh through 8 days ago (locks <= 8 days ago, deducts ₹500 advance, carries forward ₹250)
  await repos.workers.processPayout(farm.id, {
    workerId: ramesh.id, amount: 2000, loanDeducted: 500, paymentDate: daysAgo(8), paymentMode: 'CASH', notes: 'Weekly settlement',
  });

  // Current cycle attendance (days 3..0 ago)
  for (const d of [3, 2, 1]) {
    await repos.workers.markAttendance(farm.id, { workerId: ramesh.id, date: daysAgo(d), status: 'P', activityType: 'PLUCKING', cropId: coffee.id });
    await repos.workers.markAttendance(farm.id, { workerId: lakshmi.id, date: daysAgo(d), status: 'P', activityType: 'PLUCKING', cropId: pepper.id });
    await repos.workers.markAttendance(farm.id, { workerId: suresh.id, date: daysAgo(d), status: d === 2 ? 'H' : 'P', activityType: 'IRRIGATION', cropId: coffee.id });
  }
  await repos.workers.markAttendance(farm.id, { workerId: ramesh.id, date: todayStr(), status: 'P', activityType: 'PLUCKING', cropId: coffee.id });
  await repos.workers.markAttendance(farm.id, { workerId: lakshmi.id, date: todayStr(), status: 'P', activityType: 'SORTING', cropId: coffee.id });

  return farm;
}
