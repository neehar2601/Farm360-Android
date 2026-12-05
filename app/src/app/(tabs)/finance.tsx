import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ACTIVITIES, type ExpenseSourceType, type PaymentMode } from '@data';
import { Badge, Button, Card, Chips, Empty, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FirstTimeGuideCard, TourTarget } from '@/components/PageGuide';
import { NeedFarm, confirm, fail } from '@/lib/ui-helpers';
import { RANGE_LABELS, dmyToIso, fmtDate, inr, num, qty, rangeFor, todayDMY, type RangeKey } from '@/lib/format';
import { colors } from '@/lib/theme';

const PAY_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'BANK', label: 'Bank' }, { value: 'OTHER', label: 'Other' },
];

export default function FinanceTab() {
  const { repos, activeFarm } = useApp();
  const farmId = activeFarm?.id;
  const [range, setRange] = useState<RangeKey>('fy');
  const [crop, setCrop] = useState<string>('ALL');
  const [view, setView] = useState<'tx' | 'pnl' | 'activities'>('tx');
  const [logging, setLogging] = useState(false);

  const { data, reload } = useLoad(async () => {
    if (!farmId) return null;
    const r = rangeFor(range);
    const [crops, summary, txs, workerTxs, pnl, activities] = await Promise.all([
      repos.crops.list(farmId, false),
      repos.finance.summary(farmId, r, crop),
      repos.finance.transactions(farmId, r, crop, { limit: 300 }),
      repos.workers.transactions(farmId, { from: r.from ?? undefined, to: r.to ?? undefined, limit: 200 }),
      repos.finance.cropSummary(farmId, r),
      repos.workers.activityBreakdown(farmId, { from: r.from, to: r.to, cropId: crop }),
    ]);
    return { crops, summary, txs, workerTxs, pnl, activities };
  }, [repos, farmId, range, crop]);

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;
  const s = data?.summary;
  const specific = crop !== 'ALL' && crop !== 'UNTAGGED';
  const cropOptions = [{ value: 'NONE', label: 'No crop' }, ...(data?.crops ?? []).map((c) => ({ value: c.id, label: c.name }))];
  const actOptions = [{ value: 'NONE', label: 'None' }, ...ACTIVITIES.map((a) => ({ value: a as string, label: a.charAt(0) + a.slice(1).toLowerCase() }))];

  // Mirror FinancePage.jsx (ef3ce6c):
  // - Farm Overview ('ALL'): actual cash-flow ledger (excludes daily LABOR_WORK & MATERIAL_USE,
  //   includes worker salary payouts, advances, bonuses & loan repayments).
  // - Specific Crop / Untagged: cost-allocation ledger (includes daily LABOR_WORK & MATERIAL_USE).
  const ledgerRows = (() => {
    const base = data?.txs ?? [];
    if (crop !== 'ALL') return base;
    const cashWorkerRows = (data?.workerTxs ?? [])
      .filter((w) => ['PAYOUT', 'ADVANCE', 'BONUS', 'LOAN_SETTLEMENT'].includes(w.type) && w.amount > 0)
      .map((w) => ({
        id: `wtx-${w.id}`,
        kind: 'WORKER_CASH' as const,
        category: (w.type === 'LOAN_SETTLEMENT' ? 'income' : 'expense') as 'income' | 'expense',
        title: `${w.type === 'PAYOUT' ? 'Salary Payout' : w.type === 'ADVANCE' ? 'Worker Advance' : w.type === 'BONUS' ? 'Worker Bonus' : 'Loan Repayment'} — ${w.workerName}`,
        amount: w.amount,
        date: w.paymentDate,
        notes: `${w.paymentMode}${w.loanDeducted > 0 ? ` · loan deducted ${inr(w.loanDeducted)}` : ''}${w.notes ? ` · ${w.notes}` : ''}`,
        cropId: null,
        cropName: null,
        grade: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        buyerName: null,
        activityType: null,
      }));
    return [
      ...base.filter((t) => t.kind !== 'LABOR_WORK' && t.kind !== 'MATERIAL_USE'),
      ...cashWorkerRows,
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  })();

  return (
    <Screen>
      <FirstTimeGuideCard page="finance" />
      <TourTarget id="fin-filters">
        <Chips<RangeKey> options={(Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => ({ value: k, label: RANGE_LABELS[k] }))} value={range} onChange={setRange} />
        <Chips value={crop} onChange={setCrop} options={[{ value: 'ALL', label: 'All crops' }, { value: 'UNTAGGED', label: 'Untagged' }, ...(data?.crops ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
      </TourTarget>

      <TourTarget id="fin-kpis">
        <Row style={{ gap: 8, marginBottom: 8 }}>
          <Stat label="Income" value={inr(s?.totalIncome)} color={colors.income} />
          <Stat label="Expense" value={inr(s?.totalExpense)} color={colors.expense} />
          <Stat label="Net" value={inr(s?.netProfit)} color={(s?.netProfit ?? 0) >= 0 ? colors.income : colors.expense} />
        </Row>
        <Row style={{ gap: 8, marginBottom: 12 }}>
          <Stat label="Labor" value={inr(s?.laborExpense)} color={colors.expense} />
          <Stat label={specific ? 'Materials' : 'Stock buys'} value={inr(s?.materialExpense)} color={colors.expense} />
          <Stat label="Rentals / Svc" value={inr(s?.serviceExpense)} color={colors.expense} />
        </Row>
      </TourTarget>

      <View style={{ marginBottom: 12 }}>
        <Button small title="+ Log Machine Rental / Expense" onPress={() => setLogging(true)} />
      </View>

      {specific ? <Muted style={{ marginBottom: 8 }}>For a single crop, expense = materials used (at avg cost) + tagged labor wages + tagged machine rentals/services.</Muted> : null}

      <TourTarget id="fin-views">
        <Chips<'tx' | 'pnl' | 'activities'>
          value={view}
          onChange={setView}
          options={[
            { value: 'tx', label: 'Transactions' },
            { value: 'pnl', label: 'Crop P&L' },
            { value: 'activities', label: 'Labor Activities' },
          ]}
        />
      </TourTarget>

      {view === 'tx' ? (
        <>
          <Muted style={{ marginBottom: 8 }}>
            {crop === 'ALL'
              ? 'Cash-flow ledger (sales, stock buys, machine rentals & worker payouts). Pick a crop above for daily labor & material usage.'
              : 'Crop-level ledger (sales, daily labor, material usages & crop-tagged rentals).'}
          </Muted>
          {ledgerRows.length === 0 ? <Card><Empty title="No transactions" hint="Record crop sales, stock purchases, worker payouts, or machine rentals to see entries here." /></Card> : (
          <Card>
            {ledgerRows.map((t, i) => {
              const isManual = t.kind === 'EQUIPMENT_RENTAL' || t.kind === 'HIRED_SERVICE';
              return (
                <Row key={`${t.kind}-${t.id}`} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={2}>{t.title}</Text>
                    <Muted>
                      {fmtDate(t.date)}{t.quantity != null ? ` · ${qty(t.quantity)} ${t.unit ?? ''}` : ''}{t.buyerName && t.kind === 'CROP_SALE' ? ` · ${t.buyerName}` : ''}
                    </Muted>
                    {t.notes && (t.kind === 'LABOR_WORK' || isManual || t.kind === 'WORKER_CASH') ? <Muted>{t.notes}</Muted> : null}
                    {t.cropName && t.kind !== 'CROP_SALE' ? <Badge text={t.cropName} tone="muted" /> : null}
                  </View>
                  <Row style={{ gap: 8 }}>
                    <Text style={{ fontWeight: '800', color: t.category === 'income' ? colors.income : colors.expense }}>
                      {t.category === 'income' ? '+' : '−'}{inr(t.amount)}
                    </Text>
                    {isManual ? (
                      <Pressable
                        hitSlop={10}
                        onPress={() => confirm('Delete expense?', `Remove "${t.title}" (${inr(t.amount)})?`, 'Delete', async () => {
                          try { await repos.finance.deleteExpense(activeFarm.id, t.id); await reload(); }
                          catch (e) { fail(e, 'Cannot delete'); }
                        }, true)}
                      >
                        <Text style={{ color: colors.danger }}>🗑</Text>
                      </Pressable>
                    ) : null}
                  </Row>
                </Row>
              );
            })}
          </Card>
          )}
        </>
      ) : view === 'pnl' ? (
        <>
          <H>Per-crop result</H>
          {!data || data.pnl.length === 0 ? <Card><Empty title="No crop revenue, material usage, labor, or rentals in this period" /></Card> : data.pnl.map((c) => (
            <Card key={c.cropId} onPress={() => router.push({ pathname: '/crop/[id]', params: { id: c.cropId } })}>
              <Row>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{c.cropName}{c.variety ? ` · ${c.variety}` : ''}</Text>
                <Text style={{ fontWeight: '800', color: c.netProfit >= 0 ? colors.income : colors.expense }}>{inr(c.netProfit)}</Text>
              </Row>
              <Row style={{ marginTop: 6 }}><Muted>Revenue</Muted><Text style={{ color: colors.income }}>{inr(c.revenue)}</Text></Row>
              <Row><Muted>Material used</Muted><Text style={{ color: colors.expense }}>{inr(c.materialCost)}</Text></Row>
              <Row><Muted>Labor wages</Muted><Text style={{ color: colors.expense }}>{inr(c.laborCost)}</Text></Row>
              {c.serviceCost > 0 ? <Row><Muted>Machine rentals / services</Muted><Text style={{ color: colors.expense }}>{inr(c.serviceCost)}</Text></Row> : null}
              {c.marginPct != null ? <Row><Muted>Margin</Muted><Text>{c.marginPct}%</Text></Row> : null}
              {c.grades.map((g) => <Muted key={g.grade}>{g.grade}: {qty(g.quantity)} {g.unit} → {inr(g.revenue)}</Muted>)}
            </Card>
          ))}
        </>
      ) : (
        <>
          <H>Labor cost by activity</H>
          {!data || data.activities.length === 0 ? <Card><Empty title="No attendance recorded in this period" /></Card> : data.activities.map((a) => (
            <Card key={a.activityType}>
              <Row>
                <View>
                  <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{a.activityType}</Text>
                  <Muted>{a.workedDays} worker-days ({a.fullDays} full, {a.halfDays} half)</Muted>
                </View>
                <Text style={{ fontWeight: '800', color: colors.expense }}>{inr(a.totalLaborCost)}</Text>
              </Row>
              {a.cropBreakdown.map((cb) => (
                <Row key={`${a.activityType}-${cb.cropId ?? 'untagged'}`} style={{ marginTop: 4 }}>
                  <Muted>  · {cb.cropName} ({cb.workedDays}d)</Muted>
                  <Muted>{inr(cb.laborCost)}</Muted>
                </Row>
              ))}
            </Card>
          ))}
        </>
      )}

      <Sheet visible={logging} title="Log Machine Rental / Expense" onClose={() => setLogging(false)}>
        <ExpenseForm
          cropOptions={cropOptions}
          actOptions={actOptions}
          onSubmit={async (v) => {
            await repos.finance.createExpense(activeFarm.id, v);
            setLogging(false);
            await reload();
          }}
        />
      </Sheet>
    </Screen>
  );
}

type Opt = { value: string; label: string }[];

function ExpenseForm({ cropOptions, actOptions, onSubmit }: {
  cropOptions: Opt;
  actOptions: Opt;
  onSubmit: (v: {
    sourceType: ExpenseSourceType; serviceName: string; providerName: string;
    quantity: number | null; unit: string | null; unitRate: number | null; amount: number | null;
    paymentMethod: PaymentMode; paidDate: string; cropId: string | null; activityType: string | null; notes: string;
  }) => Promise<void>;
}) {
  const [srcType, setSrcType] = useState<ExpenseSourceType>('EQUIPMENT_RENTAL');
  const [svc, setSvc] = useState('');
  const [provider, setProvider] = useState('');
  const [q, setQ] = useState('');
  const [unit, setUnit] = useState('hours');
  const [rate, setRate] = useState('');
  const [amt, setAmt] = useState('');
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const [date, setDate] = useState(todayDMY());
  const [crop, setCrop] = useState('NONE');
  const [act, setAct] = useState('NONE');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const calc = q.trim() && rate.trim() ? num(q) * num(rate) : NaN;

  return (
    <>
      <Chips<ExpenseSourceType>
        label="Expense type"
        value={srcType}
        onChange={setSrcType}
        options={[
          { value: 'EQUIPMENT_RENTAL', label: 'Machine Rental' },
          { value: 'HIRED_SERVICE', label: 'Hired Service' },
        ]}
      />
      <Field label="Machine / service name *" value={svc} onChangeText={setSvc} placeholder="e.g. Harvester, Tractor ploughing, Sprayer" />
      <Field label="Owner / provider name" value={provider} onChangeText={setProvider} placeholder="Optional (defaults to Direct Hire)" />

      <Muted style={{ marginBottom: 6 }}>Enter Quantity × Rate (auto-calculates total) OR a flat Total Amount below:</Muted>
      <Row style={{ gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="Quantity" value={q} onChangeText={setQ} keyboardType="decimal-pad" placeholder="e.g. 4" /></View>
        <View style={{ flex: 1 }}><Field label="Unit" value={unit} onChangeText={setUnit} placeholder="hours, acres, days" /></View>
      </Row>
      <Field label="Rate per unit (₹)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder="e.g. 900" />
      {Number.isFinite(calc) && calc > 0 ? (
        <Text style={{ fontWeight: '800', color: colors.expense, marginBottom: 10 }}>Calculated total: {inr(calc)}</Text>
      ) : null}
      <Field label="Total amount (₹)" value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder={Number.isFinite(calc) && calc > 0 ? `Auto (${calc})` : 'e.g. 3600'} />

      <Chips<PaymentMode> label="Payment mode" value={mode} onChange={setMode} options={PAY_MODES} />
      <Field label="Paid date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Chips label="Crop (optional)" value={crop} onChange={setCrop} options={cropOptions} />
      <Chips label="Activity (optional)" value={act} onChange={setAct} options={actOptions} />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button
        title="Save expense"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            const hasQR = q.trim() !== '' && rate.trim() !== '';
            await onSubmit({
              sourceType: srcType,
              serviceName: svc,
              providerName: provider,
              quantity: hasQR ? num(q) : null,
              unit: hasQR ? (unit.trim() || 'hours') : null,
              unitRate: hasQR ? num(rate) : null,
              amount: amt.trim() !== '' ? num(amt) : null,
              paymentMethod: mode,
              paidDate: dmyToIso(date, 'Paid date'),
              cropId: crop === 'NONE' ? null : crop,
              activityType: act === 'NONE' ? null : act,
              notes,
            });
          } catch (e) { fail(e); } finally { setBusy(false); }
        }}
      />
    </>
  );
}
