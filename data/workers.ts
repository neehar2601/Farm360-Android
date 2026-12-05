import type { Db, SqlParam } from './db';
import { ACTIVITIES, type Activity } from './inventory';
import { AppError, newId, nowIso, requireDate, requirePositive, requireText, toPaise, toRupees, todayStr } from './util';

export type AttendanceStatus = 'P' | 'H' | 'A';
export type WageType = 'DAILY' | 'PIECE_RATE';
export type WorkerTxType = 'ADVANCE' | 'LOAN_SETTLEMENT' | 'SALARY_ACCRUAL' | 'PAYOUT' | 'BONUS' | 'ADJUSTMENT';
export type PaymentMode = 'CASH' | 'UPI' | 'BANK' | 'OTHER';

const normActivity = (a?: string | null): Activity => {
  const u = a?.trim().toUpperCase();
  return u && (ACTIVITIES as readonly string[]).includes(u) ? (u as Activity) : 'GENERAL';
};

/** SQLite correlated expression: effective daily wage (paise) for attendance row `wa` joined with `workers w`. */
export const EFFECTIVE_RATE_SQL = `COALESCE(
  (SELECT h.per_day_salary_paise
     FROM worker_wage_history h
    WHERE h.worker_id = wa.worker_id AND h.farm_id = wa.farm_id
      AND h.effective_from <= wa.date
    ORDER BY h.effective_from DESC
    LIMIT 1),
  w.per_day_salary_paise,
  0
)`;

/** SQLite expression: implied wage (paise) for attendance row `wa` joined with `workers w`. */
export const DAY_WAGE_SQL = `CASE
  WHEN wa.status = 'A' THEN 0
  WHEN wa.wage_type = 'PIECE_RATE' AND wa.custom_wage_paise IS NOT NULL THEN wa.custom_wage_paise
  WHEN wa.status = 'P' THEN ${EFFECTIVE_RATE_SQL}
  WHEN wa.status = 'H' THEN CAST(ROUND(${EFFECTIVE_RATE_SQL} / 2.0) AS INTEGER)
  ELSE 0
END`;

export interface Worker {
  id: string; farmId: string; workerCode: string | null; name: string; role: string | null;
  contact: string | null; skills: string | null; location: string | null;
  perDaySalary: number; loanBalance: number; depositBalance: number;
  settledThrough: string | null; isActive: boolean; inactiveSince: string | null; inactiveNotes: string | null;
  createdAt: string;
}

export interface WorkerOverview extends Worker {
  todayStatus: AttendanceStatus | null;
  todayActivityType: Activity;
  todayCropId: string | null;
  todayWageType: WageType;
  todayWorkQuantity: number | null;
  todayWorkUnit: string | null;
  todayUnitRate: number | null;
  todayCustomWage: number | null;
  totalDaysWorked: number;
  totalGrossEarned: number;
  unsettledGross: number;
  totalBonus: number;
  bonusSinceSettlement: number;
  carryIn: number;
  totalPaidSettled: number;
  unpaidCarryforwardSalary: number;
  lastPayoutDate: string | null;
  sinceLastPayoutDays: number;
}

export interface WorkerInput {
  name: string; role?: string | null; contact?: string | null; perDaySalary: number;
  skills?: string | null; location?: string | null; effectiveFrom?: string | null;
}

export interface WageHistoryRow { id: string; perDaySalary: number; effectiveFrom: string; createdAt: string }

export interface AttendanceRow {
  id: string; workerId: string; workerName: string; farmId: string; cropId: string | null;
  date: string; status: AttendanceStatus; activityType: Activity;
  wageType: WageType; workQuantity: number | null; workUnit: string | null;
  unitRate: number | null; customWage: number | null;
}

export interface WorkerTx {
  id: string; workerId: string; workerName: string; workerRole: string | null; farmId: string;
  type: WorkerTxType; amount: number; grossSalary: number; loanDeducted: number; carryForwardOut: number;
  workedDays: number; fromDate: string | null; toDate: string | null;
  paymentDate: string; paymentMode: string; notes: string | null; createdAt: string;
}

export interface PayoutResult {
  id: string; periodGross: number; periodBonus: number; carryIn: number;
  totalOwed: number; advanceDeducted: number; netPayable: number;
  cashPaid: number; carryForwardOut: number; settledThrough: string; workedDays: number;
}

export interface PayrollSummaryRow {
  workerId: string; name: string; role: string | null; perDaySalary: number;
  loanBalance: number; depositBalance: number; pDays: number; hDays: number; aDays: number;
  workedDays: number; grossSalary: number; paidInPeriod: number; loanDeductedInPeriod: number;
}

export interface ActivityBreakdownRow {
  activityType: string; fullDays: number; halfDays: number; workedDays: number; totalLaborCost: number;
  cropBreakdown: { cropId: string | null; cropName: string; fullDays: number; halfDays: number; workedDays: number; laborCost: number }[];
}

const mapWorker = (r: any): Worker => ({
  id: r.id, farmId: r.farm_id, workerCode: r.worker_code ?? null, name: r.name, role: r.role ?? null,
  contact: r.contact ?? null, skills: r.skills ?? null, location: r.location ?? null,
  perDaySalary: toRupees(r.per_day_salary_paise), loanBalance: toRupees(r.loan_balance_paise),
  depositBalance: toRupees(r.deposit_balance_paise), settledThrough: r.settled_through ?? null,
  isActive: !!r.is_active, inactiveSince: r.inactive_since ?? null, inactiveNotes: r.inactive_notes ?? null,
  createdAt: r.created_at,
});

const mapTx = (r: any): WorkerTx => ({
  id: r.id, workerId: r.worker_id, workerName: r.worker_name ?? '', workerRole: r.worker_role ?? null, farmId: r.farm_id,
  type: r.type, amount: toRupees(r.amount_paise), grossSalary: toRupees(r.gross_salary_paise),
  loanDeducted: toRupees(r.loan_deducted_paise), carryForwardOut: toRupees(r.carry_forward_out_paise),
  workedDays: r.worked_days ?? 0, fromDate: r.from_date ?? null, toDate: r.to_date ?? null,
  paymentDate: r.payment_date, paymentMode: r.payment_mode ?? 'CASH', notes: r.notes ?? null, createdAt: r.created_at,
});

const r1 = (n: number) => Math.round(n * 10) / 10;

async function effectiveSettledThrough(db: Db, workerId: string, farmId: string): Promise<string | null> {
  const row = await db.get<{ s: string | null }>(
    `SELECT COALESCE(
       w.settled_through,
       (SELECT MAX(payment_date) FROM worker_transactions wt WHERE wt.worker_id = w.id AND wt.farm_id = w.farm_id AND wt.type = 'PAYOUT')
     ) AS s
     FROM workers w WHERE w.id = ? AND w.farm_id = ?`,
    [workerId, farmId],
  );
  return row?.s ?? null;
}

export const workersRepo = (db: Db) => ({
  async list(farmId: string, inactive = false): Promise<Worker[]> {
    const rows = await db.all<any>(
      `SELECT * FROM workers WHERE farm_id = ? AND is_active = ? ORDER BY ${inactive ? 'inactive_since DESC, ' : ''}name COLLATE NOCASE`,
      [farmId, inactive ? 0 : 1],
    );
    return rows.map(mapWorker);
  },

  async get(id: string): Promise<Worker> {
    const r = await db.get<any>('SELECT * FROM workers WHERE id = ?', [id]);
    if (!r) throw new AppError('Worker not found', 'NOT_FOUND');
    return mapWorker(r);
  },

  async create(farmId: string, input: WorkerInput): Promise<Worker> {
    const farm = await db.get<any>('SELECT is_active FROM farms WHERE id = ?', [farmId]);
    if (!farm) throw new AppError('Farm not found', 'NOT_FOUND');
    if (!farm.is_active) throw new AppError('Cannot add workers to an archived farm', 'FARM_DELETED');

    const name = requireText(input.name, 'Worker name');
    const salary = Number(input.perDaySalary);
    if (!Number.isFinite(salary) || salary < 0) throw new AppError('Daily wage must be 0 or more', 'INVALID_RATE');
    const salaryPaise = toPaise(salary);
    const phone = input.contact?.trim() || null;

    const id = newId();
    const ts = nowIso();
    await db.tx(async () => {
      if (phone) {
        const dup = await db.get<any>(
          `SELECT name FROM workers WHERE farm_id = ? AND contact = ? AND is_active = 1 LIMIT 1`,
          [farmId, phone],
        );
        if (dup) {
          throw new AppError(`An active worker (${dup.name}) with this phone number already exists on this farm.`, 'WORKER_DUPLICATE_ON_FARM');
        }
      }
      await db.run(
        `INSERT INTO workers (id,farm_id,name,role,contact,skills,location,per_day_salary_paise,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [id, farmId, name, input.role?.trim() || null, phone, input.skills?.trim() || null, input.location?.trim() || null, salaryPaise, ts, ts],
      );
      await db.run(
        `INSERT INTO worker_wage_history (id,worker_id,farm_id,per_day_salary_paise,effective_from,created_at)
         VALUES (?,?,?,?,'1970-01-01',?)`,
        [newId(), id, farmId, salaryPaise, ts],
      );
    });
    return this.get(id);
  },

  async update(workerId: string, input: WorkerInput): Promise<Worker> {
    const cur = await this.get(workerId);
    if (!cur.isActive) throw new AppError('Cannot edit an archived worker. Re-activate first.', 'FORBIDDEN');
    const name = requireText(input.name, 'Worker name');
    const salary = Number(input.perDaySalary);
    if (!Number.isFinite(salary) || salary < 0) throw new AppError('Daily wage must be 0 or more', 'INVALID_RATE');
    const newSalaryPaise = toPaise(salary);
    const curSalaryPaise = toPaise(cur.perDaySalary);
    const phone = input.contact?.trim() || null;

    await db.tx(async () => {
      if (phone) {
        const dup = await db.get<any>(
          `SELECT name FROM workers WHERE farm_id = ? AND contact = ? AND id <> ? AND is_active = 1 LIMIT 1`,
          [cur.farmId, phone, workerId],
        );
        if (dup) {
          throw new AppError(`Another active worker (${dup.name}) on this farm already uses this phone number.`, 'WORKER_DUPLICATE_ON_FARM');
        }
      }
      await db.run(
        `UPDATE workers SET name=?, role=?, contact=?, skills=?, location=?, updated_at=? WHERE id=?`,
        [name, input.role?.trim() || null, phone, input.skills?.trim() || null, input.location?.trim() || null, nowIso(), workerId],
      );

      if (newSalaryPaise !== curSalaryPaise) {
        const today = todayStr();
        const effective = input.effectiveFrom ? requireDate(input.effectiveFrom, 'Effective from date') : today;
        if (effective > today) throw new AppError('Effective date cannot be in the future', 'INVALID_EFFECTIVE_DATE');
        const settled = await effectiveSettledThrough(db, workerId, cur.farmId);
        if (settled && effective <= settled) {
          throw new AppError(
            `Days up to ${settled} are already settled and cannot be re-priced. Choose a rate start date after ${settled}.`,
            'RATE_DATE_SETTLED',
          );
        }
        await db.run(
          `INSERT INTO worker_wage_history (id,worker_id,farm_id,per_day_salary_paise,effective_from,created_at)
           VALUES (?,?,?,?,?,?)
           ON CONFLICT (worker_id, farm_id, effective_from)
           DO UPDATE SET per_day_salary_paise = excluded.per_day_salary_paise`,
          [newId(), workerId, cur.farmId, newSalaryPaise, effective, nowIso()],
        );
        // Refresh cached per_day_salary_paise from the rate in effect today.
        const todayRate = await db.get<{ r: number }>(
          `SELECT per_day_salary_paise AS r FROM worker_wage_history
            WHERE worker_id = ? AND farm_id = ? AND effective_from <= ?
            ORDER BY effective_from DESC LIMIT 1`,
          [workerId, cur.farmId, today],
        );
        if (todayRate) {
          await db.run('UPDATE workers SET per_day_salary_paise=?, updated_at=? WHERE id=?', [todayRate.r, nowIso(), workerId]);
        }
      }
    });
    return this.get(workerId);
  },

  async wageHistory(workerId: string): Promise<WageHistoryRow[]> {
    const rows = await db.all<any>(
      `SELECT id, per_day_salary_paise, effective_from, created_at
         FROM worker_wage_history WHERE worker_id = ? ORDER BY effective_from DESC`,
      [workerId],
    );
    return rows.map((r) => ({ id: r.id, perDaySalary: toRupees(r.per_day_salary_paise), effectiveFrom: r.effective_from, createdAt: r.created_at }));
  },

  async setActive(workerId: string, isActive: boolean, inactiveNotes?: string | null): Promise<Worker> {
    await this.get(workerId);
    await db.run(
      `UPDATE workers SET is_active=?, inactive_since=?, inactive_notes=?, updated_at=? WHERE id=?`,
      [isActive ? 1 : 0, isActive ? null : todayStr(), isActive ? null : (inactiveNotes?.trim() || null), nowIso(), workerId],
    );
    return this.get(workerId);
  },

  async overview(farmId: string): Promise<WorkerOverview[]> {
    const workers = await this.list(farmId, false);
    if (!workers.length) return [];
    const today = todayStr();

    const [todayAtt, attRows, txRows] = await Promise.all([
      db.all<any>(
        `SELECT worker_id, status, activity_type, crop_id, wage_type, work_quantity, work_unit, unit_rate_paise, custom_wage_paise
           FROM worker_attendance WHERE farm_id = ? AND date = ?`,
        [farmId, today],
      ),
      db.all<any>(
        `SELECT wa.worker_id, wa.date, wa.status, ${DAY_WAGE_SQL} AS wage_paise
           FROM worker_attendance wa
           JOIN workers w ON w.id = wa.worker_id
          WHERE wa.farm_id = ?`,
        [farmId],
      ),
      db.all<any>(
        `SELECT worker_id, type, amount_paise, loan_deducted_paise, payment_date
           FROM worker_transactions WHERE farm_id = ?`,
        [farmId],
      ),
    ]);

    const todayMap = new Map(todayAtt.map((a) => [a.worker_id, a]));

    return workers.map((w) => {
      const wTxs = txRows.filter((t) => t.worker_id === w.id);
      const lastPayoutDate = wTxs
        .filter((t) => t.type === 'PAYOUT')
        .reduce<string | null>((max, t) => (!max || t.payment_date > max ? t.payment_date : max), null);
      const settled = w.settledThrough ?? lastPayoutDate;

      const wAtt = attRows.filter((a) => a.worker_id === w.id);
      let totalDays = 0, totalGrossPaise = 0, unsettledDays = 0, unsettledGrossPaise = 0;
      for (const a of wAtt) {
        const d = a.status === 'P' ? 1 : a.status === 'H' ? 0.5 : 0;
        totalDays += d;
        totalGrossPaise += a.wage_paise;
        if (!settled || a.date > settled) {
          unsettledDays += d;
          unsettledGrossPaise += a.wage_paise;
        }
      }

      let totalBonusPaise = 0, bonusSincePaise = 0, totalPaidPaise = 0;
      for (const t of wTxs) {
        if (t.type === 'BONUS' || t.type === 'ADJUSTMENT') {
          totalBonusPaise += t.amount_paise;
          if (!settled || t.payment_date > settled) bonusSincePaise += t.amount_paise;
        } else if (t.type === 'PAYOUT') {
          totalPaidPaise += t.amount_paise + (t.loan_deducted_paise || 0);
        }
      }

      const carryInPaise = toPaise(w.depositBalance);
      const unpaidPaise = Math.max(0, unsettledGrossPaise + bonusSincePaise + carryInPaise);
      const ta = todayMap.get(w.id);

      return {
        ...w,
        settledThrough: settled,
        lastPayoutDate,
        todayStatus: (ta?.status as AttendanceStatus) ?? null,
        todayActivityType: normActivity(ta?.activity_type),
        todayCropId: ta?.crop_id ?? null,
        todayWageType: (ta?.wage_type === 'PIECE_RATE' ? 'PIECE_RATE' : 'DAILY') as WageType,
        todayWorkQuantity: ta?.work_quantity ?? null,
        todayWorkUnit: ta?.work_unit ?? null,
        todayUnitRate: ta?.unit_rate_paise != null ? toRupees(ta.unit_rate_paise) : null,
        todayCustomWage: ta?.custom_wage_paise != null ? toRupees(ta.custom_wage_paise) : null,
        totalDaysWorked: r1(totalDays),
        totalGrossEarned: toRupees(totalGrossPaise),
        unsettledGross: toRupees(unsettledGrossPaise),
        totalBonus: toRupees(totalBonusPaise),
        bonusSinceSettlement: toRupees(bonusSincePaise),
        carryIn: w.depositBalance,
        totalPaidSettled: toRupees(totalPaidPaise),
        unpaidCarryforwardSalary: toRupees(unpaidPaise),
        sinceLastPayoutDays: r1(unsettledDays),
      };
    });
  },

  async attendanceForMonth(farmId: string, monthYYYYMM: string): Promise<AttendanceRow[]> {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthYYYYMM)) throw new AppError('month must be YYYY-MM');
    const rows = await db.all<any>(
      `SELECT wa.*, w.name AS worker_name
         FROM worker_attendance wa
         JOIN workers w ON w.id = wa.worker_id
        WHERE wa.farm_id = ? AND substr(wa.date, 1, 7) = ?
        ORDER BY wa.date ASC, w.name COLLATE NOCASE`,
      [farmId, monthYYYYMM],
    );
    return rows.map((r) => ({
      id: r.id, workerId: r.worker_id, workerName: r.worker_name, farmId: r.farm_id,
      cropId: r.crop_id ?? null, date: r.date, status: r.status, activityType: normActivity(r.activity_type),
      wageType: (r.wage_type === 'PIECE_RATE' ? 'PIECE_RATE' : 'DAILY') as WageType,
      workQuantity: r.work_quantity ?? null,
      workUnit: r.work_unit ?? null,
      unitRate: r.unit_rate_paise != null ? toRupees(r.unit_rate_paise) : null,
      customWage: r.custom_wage_paise != null ? toRupees(r.custom_wage_paise) : null,
    }));
  },

  async markAttendance(
    farmId: string,
    input: {
      workerId: string; date: string; status: AttendanceStatus; activityType?: string | null; cropId?: string | null;
      wageType?: WageType; workQuantity?: number | null; workUnit?: string | null;
      unitRate?: number | null; customWage?: number | null;
    },
  ): Promise<void> {
    if (!['P', 'H', 'A'].includes(input.status)) throw new AppError('Status must be P, H, or A');
    const date = requireDate(input.date, 'Attendance date');
    const settled = await effectiveSettledThrough(db, input.workerId, farmId);
    if (settled && date <= settled) {
      throw new AppError(`Attendance is locked for dates on or before the last salary settlement (${settled})`, 'PERIOD_SETTLED');
    }
    const act = normActivity(input.activityType);

    let wageType: WageType = 'DAILY';
    let workQty: number | null = null;
    let workUnit: string | null = null;
    let unitRatePaise: number | null = null;
    let customWagePaise: number | null = null;

    if (input.status !== 'A' && input.wageType === 'PIECE_RATE') {
      wageType = 'PIECE_RATE';
      const hasQty = input.workQuantity !== undefined && input.workQuantity !== null;
      const hasRate = input.unitRate !== undefined && input.unitRate !== null;
      const hasCustom = input.customWage !== undefined && input.customWage !== null;

      if (hasQty && hasRate) {
        const q = Number(input.workQuantity);
        const r = Number(input.unitRate);
        if (!Number.isFinite(q) || q <= 0) throw new AppError('Work quantity must be greater than 0');
        if (!Number.isFinite(r) || r < 0) throw new AppError('Unit rate must be 0 or more');
        workQty = q;
        workUnit = input.workUnit?.trim().slice(0, 30) || 'units';
        unitRatePaise = toPaise(r);
        customWagePaise = Math.round(q * unitRatePaise);
      } else if (hasCustom) {
        const cw = Number(input.customWage);
        if (!Number.isFinite(cw) || cw < 0) throw new AppError('Custom wage must be 0 or more');
        customWagePaise = toPaise(cw);
        workUnit = input.workUnit?.trim().slice(0, 30) || null;
      } else {
        throw new AppError('For piece-rate wage, provide work quantity & unit rate (or a custom wage)');
      }
    }

    await db.run(
      `INSERT INTO worker_attendance
         (id,worker_id,farm_id,crop_id,date,status,activity_type,wage_type,work_quantity,work_unit,unit_rate_paise,custom_wage_paise,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT (worker_id, farm_id, date)
       DO UPDATE SET
         status = excluded.status,
         activity_type = excluded.activity_type,
         crop_id = excluded.crop_id,
         wage_type = excluded.wage_type,
         work_quantity = excluded.work_quantity,
         work_unit = excluded.work_unit,
         unit_rate_paise = excluded.unit_rate_paise,
         custom_wage_paise = excluded.custom_wage_paise`,
      [newId(), input.workerId, farmId, input.cropId || null, date, input.status, act, wageType, workQty, workUnit, unitRatePaise, customWagePaise, nowIso()],
    );
  },

  async recordAdvance(
    farmId: string,
    input: { workerId: string; amount: number; paymentDate: string; paymentMode?: PaymentMode; notes?: string | null },
  ): Promise<void> {
    const amtPaise = toPaise(requirePositive(input.amount, 'Amount'));
    const pDate = requireDate(input.paymentDate, 'Date');
    await db.tx(async () => {
      await db.run(
        `INSERT INTO worker_transactions (id,worker_id,farm_id,type,amount_paise,payment_date,payment_mode,notes,created_at)
         VALUES (?,?,?,'ADVANCE',?,?,?,?,?)`,
        [newId(), input.workerId, farmId, amtPaise, pDate, input.paymentMode ?? 'CASH', input.notes?.trim() || null, nowIso()],
      );
      await db.run(
        `UPDATE workers SET loan_balance_paise = loan_balance_paise + ?, updated_at = ? WHERE id = ? AND farm_id = ?`,
        [amtPaise, nowIso(), input.workerId, farmId],
      );
    });
  },

  async recordBonus(
    farmId: string,
    input: { workerId: string; amount: number; paymentDate: string; paymentMode?: PaymentMode; notes?: string | null },
  ): Promise<void> {
    const amtPaise = toPaise(requirePositive(input.amount, 'Amount'));
    const pDate = requireDate(input.paymentDate, 'Date');
    await db.run(
      `INSERT INTO worker_transactions (id,worker_id,farm_id,type,amount_paise,payment_date,payment_mode,notes,created_at)
       VALUES (?,?,?,'BONUS',?,?,?,?,?)`,
      [newId(), input.workerId, farmId, amtPaise, pDate, input.paymentMode ?? 'CASH', input.notes?.trim() || null, nowIso()],
    );
  },

  async recordAdjustment(
    farmId: string,
    input: { workerId: string; amount: number; paymentDate: string; notes?: string | null },
  ): Promise<void> {
    const n = Number(input.amount);
    if (!Number.isFinite(n) || n === 0) throw new AppError('Adjustment amount must be non-zero');
    const amtPaise = toPaise(n);
    const pDate = requireDate(input.paymentDate, 'Date');
    await db.run(
      `INSERT INTO worker_transactions (id,worker_id,farm_id,type,amount_paise,payment_date,payment_mode,notes,created_at)
       VALUES (?,?,?,'ADJUSTMENT',?,?,'CASH',?,?)`,
      [newId(), input.workerId, farmId, amtPaise, pDate, input.notes?.trim() || null, nowIso()],
    );
  },

  async recordLoanSettlement(
    farmId: string,
    input: { workerId: string; amount: number; paymentDate: string; paymentMode?: PaymentMode; notes?: string | null },
  ): Promise<void> {
    const amtPaise = toPaise(requirePositive(input.amount, 'Amount'));
    const pDate = requireDate(input.paymentDate, 'Date');
    await db.tx(async () => {
      await db.run(
        `INSERT INTO worker_transactions (id,worker_id,farm_id,type,amount_paise,payment_date,payment_mode,notes,created_at)
         VALUES (?,?,?,'LOAN_SETTLEMENT',?,?,?,?,?)`,
        [newId(), input.workerId, farmId, amtPaise, pDate, input.paymentMode ?? 'CASH', input.notes?.trim() || null, nowIso()],
      );
      await db.run(
        `UPDATE workers SET loan_balance_paise = MAX(0, loan_balance_paise - ?), updated_at = ? WHERE id = ? AND farm_id = ?`,
        [amtPaise, nowIso(), input.workerId, farmId],
      );
    });
  },

  async accrueSalary(
    farmId: string,
    input: { workerId: string; grossSalary: number; workedDays?: number; fromDate?: string | null; toDate?: string | null; notes?: string | null },
  ): Promise<void> {
    const amtPaise = toPaise(requirePositive(input.grossSalary, 'Gross salary'));
    await db.tx(async () => {
      await db.run(
        `INSERT INTO worker_transactions (id,worker_id,farm_id,type,amount_paise,gross_salary_paise,worked_days,from_date,to_date,payment_date,payment_mode,notes,created_at)
         VALUES (?,?,?,'SALARY_ACCRUAL',?,?,?,?,?,?,?,'CASH',?,?)`,
        [
          newId(), input.workerId, farmId, amtPaise, amtPaise, input.workedDays ?? 0,
          input.fromDate || null, input.toDate || null, todayStr(), input.notes?.trim() || null, nowIso(),
        ],
      );
      await db.run(
        `UPDATE workers SET deposit_balance_paise = deposit_balance_paise + ?, updated_at = ? WHERE id = ? AND farm_id = ?`,
        [amtPaise, nowIso(), input.workerId, farmId],
      );
    });
  },

  /**
   * Settle-and-Lock + Carryforward Payout (exact replica of worker-service processPayout).
   */
  async processPayout(
    farmId: string,
    input: {
      workerId: string; amount?: number; loanDeducted?: number; extraAdvance?: number;
      paymentDate: string; paymentMode?: PaymentMode; notes?: string | null;
    },
  ): Promise<PayoutResult> {
    const cashPaise = Math.max(0, toPaise(Number(input.amount || 0)));
    const loanDeductPaise = Math.max(0, toPaise(Number(input.loanDeducted || 0)));
    const extraAdvPaise = Math.max(0, toPaise(Number(input.extraAdvance || 0)));
    if (cashPaise <= 0 && loanDeductPaise <= 0 && extraAdvPaise <= 0) {
      throw new AppError('Cash paid, loan deduction, or extra advance must be greater than zero');
    }
    const pDate = requireDate(input.paymentDate, 'Payment date');
    if (pDate > todayStr()) throw new AppError('Payment date cannot be in the future');

    return db.tx(async () => {
      const w = await db.get<any>('SELECT * FROM workers WHERE id = ? AND farm_id = ?', [input.workerId, farmId]);
      if (!w) throw new AppError('Worker not found on this farm', 'NOT_FOUND');

      const prevSettled: string | null = w.settled_through ?? null;
      if (prevSettled && pDate <= prevSettled) {
        throw new AppError(`Period through ${prevSettled} is already settled. Choose a payment date after ${prevSettled}.`, 'PERIOD_SETTLED');
      }

      const attParams: SqlParam[] = [input.workerId, farmId, pDate];
      const attAfter = prevSettled ? ' AND wa.date > ?' : '';
      if (prevSettled) attParams.push(prevSettled);
      const attRow = await db.get<{ days: number; gross: number }>(
        `SELECT COALESCE(SUM(CASE wa.status WHEN 'P' THEN 1.0 WHEN 'H' THEN 0.5 ELSE 0 END), 0) AS days,
                COALESCE(SUM(${DAY_WAGE_SQL}), 0) AS gross
           FROM worker_attendance wa
           JOIN workers w ON w.id = wa.worker_id
          WHERE wa.worker_id = ? AND wa.farm_id = ? AND wa.date <= ?${attAfter}`,
        attParams,
      );
      const workedDays = r1(attRow?.days ?? 0);
      const periodGrossPaise = Math.round(attRow?.gross ?? 0);

      const bParams: SqlParam[] = [input.workerId, farmId, pDate];
      const bAfter = prevSettled ? ' AND payment_date > ?' : '';
      if (prevSettled) bParams.push(prevSettled);
      const bonusRow = await db.get<{ b: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS b
           FROM worker_transactions
          WHERE worker_id = ? AND farm_id = ? AND type IN ('BONUS','ADJUSTMENT') AND payment_date <= ?${bAfter}`,
        bParams,
      );
      const periodBonusPaise = Math.round(bonusRow?.b ?? 0);
      const carryInPaise = w.deposit_balance_paise ?? 0;
      const loanBalPaise = w.loan_balance_paise ?? 0;

      const totalOwedPaise = Math.max(0, periodGrossPaise + periodBonusPaise + carryInPaise);
      const advanceDeductedPaise = Math.min(loanDeductPaise, loanBalPaise, totalOwedPaise);
      const netPayablePaise = Math.max(0, totalOwedPaise - advanceDeductedPaise);
      const cashPaidPaise = Math.min(cashPaise, netPayablePaise);
      const carryOutPaise = Math.max(0, netPayablePaise - cashPaidPaise);

      const txId = newId();
      const ts = nowIso();
      await db.run(
        `INSERT INTO worker_transactions
           (id,worker_id,farm_id,type,amount_paise,loan_deducted_paise,gross_salary_paise,worked_days,
            carry_forward_out_paise,from_date,to_date,payment_date,payment_mode,notes,created_at)
         VALUES (?,?,?,'PAYOUT',?,?,?,?,?,?,?,?,?,?,?)`,
        [
          txId, input.workerId, farmId, cashPaidPaise, advanceDeductedPaise, periodGrossPaise, workedDays,
          carryOutPaise, prevSettled, pDate, pDate, input.paymentMode ?? 'CASH', input.notes?.trim() || null, ts,
        ],
      );

      await db.run(
        `UPDATE workers
            SET loan_balance_paise = MAX(0, loan_balance_paise - ?),
                deposit_balance_paise = ?,
                settled_through = ?,
                updated_at = ?
          WHERE id = ? AND farm_id = ?`,
        [advanceDeductedPaise, carryOutPaise, pDate, ts, input.workerId, farmId],
      );

      if (extraAdvPaise > 0) {
        const extraNotes = `Extra advance issued during salary payout${input.notes?.trim() ? ': ' + input.notes.trim() : ''}`;
        await db.run(
          `INSERT INTO worker_transactions (id,worker_id,farm_id,type,amount_paise,payment_date,payment_mode,notes,created_at)
           VALUES (?,?,?,'ADVANCE',?,?,?,?,?)`,
          [newId(), input.workerId, farmId, extraAdvPaise, pDate, input.paymentMode ?? 'CASH', extraNotes, ts],
        );
        await db.run(
          `UPDATE workers SET loan_balance_paise = loan_balance_paise + ?, updated_at = ? WHERE id = ? AND farm_id = ?`,
          [extraAdvPaise, ts, input.workerId, farmId],
        );
      }

      return {
        id: txId,
        periodGross: toRupees(periodGrossPaise),
        periodBonus: toRupees(periodBonusPaise),
        carryIn: toRupees(carryInPaise),
        totalOwed: toRupees(totalOwedPaise),
        advanceDeducted: toRupees(advanceDeductedPaise),
        netPayable: toRupees(netPayablePaise),
        cashPaid: toRupees(cashPaidPaise),
        carryForwardOut: toRupees(carryOutPaise),
        settledThrough: pDate,
        workedDays,
      };
    });
  },

  async payrollSummary(farmId: string, range: { from?: string; to?: string } = {}): Promise<PayrollSummaryRow[]> {
    const workers = await this.list(farmId, false);
    if (!workers.length) return [];
    const params: SqlParam[] = [farmId];
    let df = '';
    if (range.from) { df += ' AND wa.date >= ?'; params.push(range.from); }
    if (range.to) { df += ' AND wa.date <= ?'; params.push(range.to); }
    const attRows = await db.all<any>(
      `SELECT wa.worker_id,
              SUM(CASE WHEN wa.status='P' THEN 1 ELSE 0 END) AS p_cnt,
              SUM(CASE WHEN wa.status='H' THEN 1 ELSE 0 END) AS h_cnt,
              SUM(CASE WHEN wa.status='A' THEN 1 ELSE 0 END) AS a_cnt,
              COALESCE(SUM(${DAY_WAGE_SQL}), 0) AS gross
         FROM worker_attendance wa
         JOIN workers w ON w.id = wa.worker_id
        WHERE wa.farm_id = ?${df}
        GROUP BY wa.worker_id`,
      params,
    );
    const pParams: SqlParam[] = [farmId];
    let pf = '';
    if (range.from) { pf += ' AND payment_date >= ?'; pParams.push(range.from); }
    if (range.to) { pf += ' AND payment_date <= ?'; pParams.push(range.to); }
    const payRows = await db.all<any>(
      `SELECT worker_id, SUM(amount_paise) AS paid, SUM(loan_deducted_paise) AS ld
         FROM worker_transactions
        WHERE farm_id = ? AND type = 'PAYOUT'${pf}
        GROUP BY worker_id`,
      pParams,
    );
    const aMap = new Map(attRows.map((r) => [r.worker_id, r]));
    const pMap = new Map(payRows.map((r) => [r.worker_id, r]));
    return workers.map((w) => {
      const a = aMap.get(w.id);
      const p = pMap.get(w.id);
      const pDays = a?.p_cnt ?? 0, hDays = a?.h_cnt ?? 0, aDays = a?.a_cnt ?? 0;
      return {
        workerId: w.id, name: w.name, role: w.role, perDaySalary: w.perDaySalary,
        loanBalance: w.loanBalance, depositBalance: w.depositBalance,
        pDays, hDays, aDays, workedDays: r1(pDays + hDays * 0.5),
        grossSalary: toRupees(a?.gross ?? 0),
        paidInPeriod: toRupees(p?.paid ?? 0),
        loanDeductedInPeriod: toRupees(p?.ld ?? 0),
      };
    });
  },

  async activityBreakdown(farmId: string, opts: { from?: string | null; to?: string | null; cropId?: string | null } = {}): Promise<ActivityBreakdownRow[]> {
    const params: SqlParam[] = [farmId];
    let where = "wa.farm_id = ? AND wa.status IN ('P','H')";
    if (opts.from) { where += ' AND wa.date >= ?'; params.push(opts.from); }
    if (opts.to) { where += ' AND wa.date <= ?'; params.push(opts.to); }
    if (opts.cropId && opts.cropId !== 'ALL') {
      if (opts.cropId === 'UNTAGGED' || opts.cropId === 'none') where += ' AND wa.crop_id IS NULL';
      else { where += ' AND wa.crop_id = ?'; params.push(opts.cropId); }
    }
    const rows = await db.all<any>(
      `SELECT wa.activity_type, wa.crop_id, c.name AS crop_name,
              SUM(CASE WHEN wa.status='P' THEN 1 ELSE 0 END) AS full_days,
              SUM(CASE WHEN wa.status='H' THEN 1 ELSE 0 END) AS half_days,
              COALESCE(SUM(${DAY_WAGE_SQL}), 0) AS cost_paise
         FROM worker_attendance wa
         JOIN workers w ON w.id = wa.worker_id
         LEFT JOIN crops c ON c.id = wa.crop_id
        WHERE ${where}
        GROUP BY wa.activity_type, wa.crop_id`,
      params,
    );
    const map = new Map<string, ActivityBreakdownRow>();
    for (const r of rows) {
      const act = r.activity_type || 'GENERAL';
      const entry: ActivityBreakdownRow = map.get(act) ?? { activityType: act, fullDays: 0, halfDays: 0, workedDays: 0, totalLaborCost: 0, cropBreakdown: [] };
      const wd = r1(r.full_days + r.half_days * 0.5);
      const cost = toRupees(r.cost_paise);
      entry.fullDays += r.full_days;
      entry.halfDays += r.half_days;
      entry.workedDays = r1(entry.workedDays + wd);
      entry.totalLaborCost = Math.round((entry.totalLaborCost + cost) * 100) / 100;
      entry.cropBreakdown.push({
        cropId: r.crop_id ?? null, cropName: r.crop_name ?? 'Untagged',
        fullDays: r.full_days, halfDays: r.half_days, workedDays: wd, laborCost: cost,
      });
      map.set(act, entry);
    }
    return [...map.values()].sort((a, b) => b.totalLaborCost - a.totalLaborCost);
  },

  async transactions(
    farmId: string,
    opts: { workerId?: string; type?: WorkerTxType; from?: string; to?: string; limit?: number } = {},
  ): Promise<WorkerTx[]> {
    const params: SqlParam[] = [farmId];
    let where = 'wt.farm_id = ?';
    if (opts.workerId) { where += ' AND wt.worker_id = ?'; params.push(opts.workerId); }
    if (opts.type) { where += ' AND wt.type = ?'; params.push(opts.type); }
    if (opts.from) { where += ' AND wt.payment_date >= ?'; params.push(opts.from); }
    if (opts.to) { where += ' AND wt.payment_date <= ?'; params.push(opts.to); }
    const lim = Math.max(1, Math.min(opts.limit ?? 150, 1000));
    params.push(lim);
    const rows = await db.all<any>(
      `SELECT wt.*, w.name AS worker_name, w.role AS worker_role
         FROM worker_transactions wt
         JOIN workers w ON w.id = wt.worker_id
        WHERE ${where}
        ORDER BY wt.payment_date DESC, wt.created_at DESC
        LIMIT ?`,
      params,
    );
    return rows.map(mapTx);
  },
});
