import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { PaymentMode, WorkerOverview } from '@data';
import { Badge, Button, Card, Chips, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { WorkerForm } from '@/components/WorkerForm';
import { confirm, fail, notify } from '@/lib/ui-helpers';
import { dmyToIso, fmtDate, inr, num, todayDMY } from '@/lib/format';
import { colors } from '@/lib/theme';

type SheetMode = null | 'payout' | 'advance' | 'bonus' | 'adjustment' | 'loan_repay' | 'accrue' | 'edit';
const MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'BANK', label: 'Bank' }, { value: 'OTHER', label: 'Other' },
];

export default function WorkerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repos, activeFarm } = useApp();
  const [mode, setMode] = useState<SheetMode>(null);

  const { data, reload, error } = useLoad(async () => {
    const w = await repos.workers.get(id);
    const [ovList, wageHistory, txs] = await Promise.all([
      repos.workers.overview(w.farmId),
      repos.workers.wageHistory(id),
      repos.workers.transactions(w.farmId, { workerId: id, limit: 100 }),
    ]);
    const ov = ovList.find((x) => x.id === id) ?? null;
    return { w, ov, wageHistory, txs };
  }, [repos, id]);

  if (error) return <Screen><Muted>{error}</Muted></Screen>;
  if (!data || !activeFarm) return <Screen><Muted>Loading…</Muted></Screen>;

  const { w, ov, wageHistory, txs } = data;
  const done = async () => { setMode(null); await reload(); };
  const lockDate = ov?.settledThrough || w.settledThrough;

  return (
    <Screen>
      <Stack.Screen options={{ title: w.name }} />
      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{w.name}</Text>
            <Muted>{w.role || 'Worker'} · {inr(w.perDaySalary)}/day{w.contact ? ` · ${w.contact}` : ''}</Muted>
            {w.location ? <Muted>{w.location}</Muted> : null}
            {w.skills ? <Muted>Skills: {w.skills}</Muted> : null}
          </View>
          {!w.isActive ? <Badge text="Archived" tone="muted" /> : null}
        </Row>
        {lockDate ? <View style={{ marginTop: 8 }}><Badge text={`🔒 Settled through ${fmtDate(lockDate)}`} tone="primary" /></View> : null}
      </Card>

      {ov ? (
        <>
          <Row style={{ gap: 8, marginBottom: 8 }}>
            <Stat label="Unpaid balance" value={inr(ov.unpaidCarryforwardSalary)} color={ov.unpaidCarryforwardSalary > 0 ? colors.expense : colors.income} />
            <Stat label="Advance / loan" value={inr(ov.loanBalance)} color={ov.loanBalance > 0 ? colors.warn : colors.text} />
          </Row>
          <Row style={{ gap: 8, marginBottom: 12 }}>
            <Stat label="Unsettled gross" value={`${inr(ov.unsettledGross)} (${ov.sinceLastPayoutDays}d)`} />
            <Stat label="Carry-in" value={inr(ov.carryIn)} />
          </Row>
        </>
      ) : null}

      {w.isActive && ov ? (
        <>
          <View style={{ marginBottom: 8 }}>
            <Button title="Pay & Settle Salary" onPress={() => setMode('payout')} />
          </View>
          <Row style={{ gap: 8, marginBottom: 8 }}>
            <View style={{ flex: 1 }}><Button small variant="outline" title="+ Advance" onPress={() => setMode('advance')} /></View>
            <View style={{ flex: 1 }}><Button small variant="outline" title="+ Bonus" onPress={() => setMode('bonus')} /></View>
            <View style={{ flex: 1 }}><Button small variant="outline" title="Adjustment" onPress={() => setMode('adjustment')} /></View>
          </Row>
          <Row style={{ gap: 8, marginBottom: 12 }}>
            <View style={{ flex: 1 }}><Button small variant="outline" title="Repay Loan" disabled={ov.loanBalance <= 0} onPress={() => setMode('loan_repay')} /></View>
            <View style={{ flex: 1 }}><Button small variant="outline" title="Accrue Salary" onPress={() => setMode('accrue')} /></View>
          </Row>
        </>
      ) : null}

      <H>Wage history</H>
      <Card>
        {wageHistory.map((h, i) => (
          <Row key={h.id} style={{ paddingVertical: 5, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <Text style={{ color: colors.text }}>{h.effectiveFrom === '1970-01-01' ? 'Initial rate' : `From ${fmtDate(h.effectiveFrom)}`}</Text>
            <Text style={{ fontWeight: '700', color: colors.text }}>{inr(h.perDaySalary)}/day</Text>
          </Row>
        ))}
      </Card>

      <H>Transactions</H>
      <Card>
        {txs.length === 0 ? <Muted>No transactions yet.</Muted> : txs.map((t, i) => (
          <Row key={t.id} style={{ paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>{t.type.replace('_', ' ')}</Text>
              <Muted>
                {fmtDate(t.paymentDate)} · {t.paymentMode}
                {t.type === 'PAYOUT' ? ` · gross ${inr(t.grossSalary)} · loan −${inr(t.loanDeducted)} · carry ${inr(t.carryForwardOut)}` : ''}
              </Muted>
              {t.notes ? <Muted>{t.notes}</Muted> : null}
            </View>
            <Text style={{ fontWeight: '800', color: colors.text }}>{inr(t.amount)}</Text>
          </Row>
        ))}
      </Card>

      <View style={{ gap: 8, marginTop: 8 }}>
        {w.isActive ? <Button title="Edit worker / change wage" variant="outline" onPress={() => setMode('edit')} /> : null}
        {w.isActive ? (
          <Button
            title="Archive worker"
            variant="danger"
            onPress={() => confirm('Archive worker?', 'Attendance, wage history, and payroll records are preserved. You can re-activate anytime.', 'Archive', async () => {
              await repos.workers.setActive(w.id, false, 'Archived by farmer');
              router.back();
            }, true)}
          />
        ) : (
          <Button title="Re-activate worker" onPress={async () => { await repos.workers.setActive(w.id, true); await reload(); }} />
        )}
      </View>

      <Sheet visible={mode === 'payout'} title="Settle & Pay Salary" onClose={() => setMode(null)}>
        {ov ? (
          <PayoutForm
            ov={ov}
            onSubmit={async (v) => {
              const res = await repos.workers.processPayout(w.farmId, { workerId: w.id, ...v });
              await done();
              notify(
                'Salary settled',
                `Paid ${inr(res.cashPaid)} · Loan deducted ${inr(res.advanceDeducted)} · Carry-forward ${inr(res.carryForwardOut)} · Locked through ${fmtDate(res.settledThrough)}`,
              );
            }}
          />
        ) : null}
      </Sheet>

      <Sheet visible={mode === 'advance'} title="Record Cash Advance" onClose={() => setMode(null)}>
        <SimpleMoneyForm
          submitLabel="Record advance"
          hint="Increases the worker's advance / loan balance."
          onSubmit={async (v) => { await repos.workers.recordAdvance(w.farmId, { workerId: w.id, ...v }); await done(); }}
        />
      </Sheet>

      <Sheet visible={mode === 'bonus'} title="Record Bonus" onClose={() => setMode(null)}>
        <SimpleMoneyForm
          submitLabel="Record bonus"
          hint="Added to the worker's unsettled cycle earnings."
          onSubmit={async (v) => { await repos.workers.recordBonus(w.farmId, { workerId: w.id, ...v }); await done(); }}
        />
      </Sheet>

      <Sheet visible={mode === 'adjustment'} title="Record Next-Cycle Adjustment" onClose={() => setMode(null)}>
        <AdjustmentForm
          onSubmit={async (v) => { await repos.workers.recordAdjustment(w.farmId, { workerId: w.id, ...v }); await done(); }}
        />
      </Sheet>

      <Sheet visible={mode === 'loan_repay'} title="Record Loan Repayment" onClose={() => setMode(null)}>
        <SimpleMoneyForm
          submitLabel="Record repayment"
          hint={`Current advance balance: ${inr(w.loanBalance)}.`}
          onSubmit={async (v) => { await repos.workers.recordLoanSettlement(w.farmId, { workerId: w.id, ...v }); await done(); }}
        />
      </Sheet>

      <Sheet visible={mode === 'accrue'} title="Accrue Deferred Salary" onClose={() => setMode(null)}>
        <AccrueForm
          onSubmit={async (v) => { await repos.workers.accrueSalary(w.farmId, { workerId: w.id, ...v }); await done(); }}
        />
      </Sheet>

      <Sheet visible={mode === 'edit'} title="Edit worker" onClose={() => setMode(null)}>
        <WorkerForm
          initial={w}
          submitLabel="Save changes"
          onSubmit={async (v) => { await repos.workers.update(w.id, v); await done(); }}
        />
      </Sheet>
    </Screen>
  );
}

function PayoutForm({ ov, onSubmit }: {
  ov: WorkerOverview;
  onSubmit: (v: { amount: number; loanDeducted: number; extraAdvance: number; paymentDate: string; paymentMode: PaymentMode; notes: string }) => Promise<void>;
}) {
  const defaultDeduct = Math.min(ov.loanBalance, ov.unpaidCarryforwardSalary);
  const defaultCash = Math.max(0, Math.round((ov.unpaidCarryforwardSalary - defaultDeduct) * 100) / 100);
  const [date, setDate] = useState(todayDMY());
  const [loanDeduct, setLoanDeduct] = useState(defaultDeduct > 0 ? String(defaultDeduct) : '0');
  const [cash, setCash] = useState(String(defaultCash));
  const [extraAdv, setExtraAdv] = useState('0');
  const [payMode, setPayMode] = useState<PaymentMode>('CASH');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const ld = Math.min(Math.max(0, num(loanDeduct) || 0), ov.loanBalance, ov.unpaidCarryforwardSalary);
  const netPayable = Math.max(0, Math.round((ov.unpaidCarryforwardSalary - ld) * 100) / 100);
  const cPaid = Math.min(Math.max(0, num(cash) || 0), netPayable);
  const carryOut = Math.max(0, Math.round((netPayable - cPaid) * 100) / 100);

  return (
    <>
      <Card style={{ backgroundColor: colors.bg }}>
        <Row><Muted>Unsettled gross ({ov.sinceLastPayoutDays}d)</Muted><Text style={{ fontWeight: '700' }}>{inr(ov.unsettledGross)}</Text></Row>
        <Row><Muted>Bonus / adjustments</Muted><Text style={{ fontWeight: '700' }}>{inr(ov.bonusSinceSettlement)}</Text></Row>
        <Row><Muted>Carry-in from last cycle</Muted><Text style={{ fontWeight: '700' }}>{inr(ov.carryIn)}</Text></Row>
        <Row style={{ marginTop: 4 }}><Text style={{ fontWeight: '700' }}>Total owed</Text><Text style={{ fontWeight: '800' }}>{inr(ov.unpaidCarryforwardSalary)}</Text></Row>
        <Row><Muted>Net payable after loan deduct</Muted><Text style={{ fontWeight: '700', color: colors.income }}>{inr(netPayable)}</Text></Row>
        <Row><Muted>Carry-forward to next cycle</Muted><Text style={{ fontWeight: '700', color: colors.warn }}>{inr(carryOut)}</Text></Row>
      </Card>
      <Muted style={{ marginBottom: 10 }}>
        Settling locks all attendance on or before the payment date{ov.settledThrough ? ` (must be after ${fmtDate(ov.settledThrough)})` : ''}.
      </Muted>
      <Field label="Payment / settle date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label={`Deduct from advance (max ${inr(ov.loanBalance)})`} value={loanDeduct} onChangeText={setLoanDeduct} keyboardType="decimal-pad" />
      <Field label="Cash paid now (₹)" value={cash} onChangeText={setCash} keyboardType="decimal-pad" />
      <Field label="Extra advance given now (₹, optional)" value={extraAdv} onChangeText={setExtraAdv} keyboardType="decimal-pad" />
      <Chips<PaymentMode> label="Payment mode" value={payMode} onChange={setPayMode} options={MODES} />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button
        title="Confirm Settle & Pay"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            await onSubmit({
              amount: num(cash) || 0,
              loanDeducted: num(loanDeduct) || 0,
              extraAdvance: num(extraAdv) || 0,
              paymentDate: dmyToIso(date, 'Payment date'),
              paymentMode: payMode,
              notes,
            });
          } catch (e) { fail(e); } finally { setBusy(false); }
        }}
      />
    </>
  );
}

function SimpleMoneyForm({ submitLabel, hint, onSubmit }: {
  submitLabel: string; hint: string;
  onSubmit: (v: { amount: number; paymentDate: string; paymentMode: PaymentMode; notes: string }) => Promise<void>;
}) {
  const [amt, setAmt] = useState(''); const [date, setDate] = useState(todayDMY());
  const [payMode, setPayMode] = useState<PaymentMode>('CASH'); const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Muted style={{ marginBottom: 10 }}>{hint}</Muted>
      <Field label="Amount (₹) *" value={amt} onChangeText={setAmt} keyboardType="decimal-pad" />
      <Field label="Date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Chips<PaymentMode> label="Mode" value={payMode} onChange={setPayMode} options={MODES} />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title={submitLabel} loading={busy} onPress={async () => {
        setBusy(true);
        try { await onSubmit({ amount: num(amt), paymentDate: dmyToIso(date, 'Date'), paymentMode: payMode, notes }); }
        catch (e) { fail(e); } finally { setBusy(false); }
      }} />
    </>
  );
}

function AdjustmentForm({ onSubmit }: { onSubmit: (v: { amount: number; paymentDate: string; notes: string }) => Promise<void> }) {
  const [amt, setAmt] = useState(''); const [date, setDate] = useState(todayDMY()); const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Muted style={{ marginBottom: 10 }}>Use a positive or negative amount (e.g. +250 or -150) to correct a settled period in the next cycle.</Muted>
      <Field label="Adjustment amount (₹, +/-) *" value={amt} onChangeText={setAmt} keyboardType="numbers-and-punctuation" />
      <Field label="Date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label="Reason / notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Save adjustment" loading={busy} onPress={async () => {
        setBusy(true);
        try { await onSubmit({ amount: num(amt), paymentDate: dmyToIso(date, 'Date'), notes }); }
        catch (e) { fail(e); } finally { setBusy(false); }
      }} />
    </>
  );
}

function AccrueForm({ onSubmit }: { onSubmit: (v: { grossSalary: number; workedDays: number; notes: string }) => Promise<void> }) {
  const [amt, setAmt] = useState(''); const [days, setDays] = useState(''); const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Muted style={{ marginBottom: 10 }}>Credits earned salary to the worker's deferred deposit / carry-in balance.</Muted>
      <Field label="Gross salary to accrue (₹) *" value={amt} onChangeText={setAmt} keyboardType="decimal-pad" />
      <Field label="Worked days (optional)" value={days} onChangeText={setDays} keyboardType="decimal-pad" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Accrue salary" loading={busy} onPress={async () => {
        setBusy(true);
        try { await onSubmit({ grossSalary: num(amt), workedDays: num(days) || 0, notes }); }
        catch (e) { fail(e); } finally { setBusy(false); }
      }} />
    </>
  );
}
