import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ACTIVITIES, type AttendanceStatus, type WageType, type WorkerOverview } from '@data';
import { Badge, Button, Card, Chips, Empty, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FirstTimeGuideCard, TourTarget } from '@/components/PageGuide';
import { WorkerForm } from '@/components/WorkerForm';
import { NeedFarm, fail } from '@/lib/ui-helpers';
import { fmtDate, inr, num, qty, today } from '@/lib/format';
import { colors } from '@/lib/theme';

type TabView = 'overview' | 'calendar' | 'ledger' | 'archived';

interface AttModalState {
  worker: WorkerOverview;
  date: string;
  status: AttendanceStatus;
  activity: string;
  cropId: string;
  wageType: WageType;
  workQuantity: string;
  workUnit: string;
  unitRate: string;
  customWage: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function daysInMonth(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  const p = (n: number) => String(n).padStart(2, '0');
  return Array.from({ length: count }, (_, i) => `${y}-${p(m)}-${p(i + 1)}`);
}

export default function WorkersTab() {
  const { repos, activeFarm } = useApp();
  const farmId = activeFarm?.id;
  const todayIso = today();
  const [view, setView] = useState<TabView>('overview');
  const [month, setMonth] = useState(todayIso.slice(0, 7));
  const [adding, setAdding] = useState(false);
  const [attModal, setAttModal] = useState<AttModalState | null>(null);

  const { data, reload } = useLoad(async () => {
    if (!farmId) return null;
    const [overview, archived, crops, monthAtt, txs] = await Promise.all([
      repos.workers.overview(farmId),
      repos.workers.list(farmId, true),
      repos.crops.list(farmId, false),
      repos.workers.attendanceForMonth(farmId, month),
      repos.workers.transactions(farmId, { limit: 100 }),
    ]);
    return { overview, archived, crops, monthAtt, txs };
  }, [repos, farmId, month]);

  const attMap = useMemo(() => {
    const m = new Map<string, (NonNullable<typeof data>['monthAtt'])[number]>();
    for (const a of data?.monthAtt ?? []) m.set(`${a.workerId}|${a.date}`, a);
    return m;
  }, [data]);

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;

  const workers = data?.overview ?? [];
  const workingToday = workers.filter((w) => w.todayStatus === 'P' || w.todayStatus === 'H').length;
  const totalUnpaid = workers.reduce((s, w) => s + w.unpaidCarryforwardSalary, 0);
  const totalLoan = workers.reduce((s, w) => s + w.loanBalance, 0);
  const cropOptions = [{ value: 'NONE', label: 'No crop' }, ...(data?.crops ?? []).map((c) => ({ value: c.id, label: c.name }))];
  const actOptions = ACTIVITIES.map((a) => ({ value: a as string, label: a.charAt(0) + a.slice(1).toLowerCase() }));

  const quickMarkToday = async (w: WorkerOverview, status: AttendanceStatus) => {
    try {
      await repos.workers.markAttendance(activeFarm.id, {
        workerId: w.id, date: todayIso, status, activityType: w.todayActivityType, cropId: w.todayCropId,
      });
      await reload();
    } catch (e) { fail(e, 'Cannot update attendance'); }
  };

  const monthDays = daysInMonth(month);
  const [my, mm] = month.split('-').map(Number);

  return (
    <Screen>
      <FirstTimeGuideCard page="workers" />
      <TourTarget id="workers-stats">
        <Row style={{ gap: 8, marginBottom: 10 }}>
          <Stat label="Active" value={String(workers.length)} />
          <Stat label="Working today" value={String(workingToday)} color={colors.primary} />
        </Row>
        <Row style={{ gap: 8, marginBottom: 12 }}>
          <Stat label="Unpaid wages" value={inr(totalUnpaid)} color={totalUnpaid > 0 ? colors.expense : colors.text} />
          <Stat label="Advances owed" value={inr(totalLoan)} color={totalLoan > 0 ? colors.warn : colors.text} />
        </Row>
      </TourTarget>

      <TourTarget id="workers-tabs">
        <Chips<TabView>
          value={view}
          onChange={setView}
          options={[
            { value: 'overview', label: 'Today & Overview' },
            { value: 'calendar', label: 'Monthly Grid' },
            { value: 'ledger', label: 'Payroll Ledger' },
            { value: 'archived', label: `Archived (${data?.archived.length ?? 0})` },
          ]}
        />
      </TourTarget>

      {view === 'overview' ? (
        <>
          <H right={<TourTarget id="workers-add-btn"><Button small title="+ Add worker" onPress={() => setAdding(true)} /></TourTarget>}>Active workers</H>
          {workers.length === 0 ? (
            <Card><Empty title="No workers yet" hint="Add workers to mark daily attendance, track wage history, and settle payouts." /></Card>
          ) : workers.map((w, idx) => {
            const lockDate = w.settledThrough || w.lastPayoutDate;
            const todayLocked = Boolean(lockDate && todayIso <= lockDate);
            const card = (
              <Card key={w.id} onPress={() => router.push({ pathname: '/worker/[id]', params: { id: w.id } })}>
                <Row>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{w.name}</Text>
                    <Muted>{w.role || 'Worker'} · {inr(w.perDaySalary)}/day{w.contact ? ` · ${w.contact}` : ''}</Muted>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontWeight: '800', color: w.unpaidCarryforwardSalary > 0 ? colors.expense : colors.income }}>
                      {inr(w.unpaidCarryforwardSalary)}
                    </Text>
                    <Muted>{w.sinceLastPayoutDays}d due</Muted>
                  </View>
                </Row>

                <Row style={{ marginTop: 8, gap: 6, flexWrap: 'wrap' }}>
                  {w.todayWageType === 'PIECE_RATE' && w.todayCustomWage != null && w.todayStatus !== 'A' ? (
                    <Badge
                      text={
                        w.todayWorkQuantity != null && w.todayUnitRate != null
                          ? `Piece-rate: ${qty(w.todayWorkQuantity)} ${w.todayWorkUnit ?? 'units'} × ${inr(w.todayUnitRate)} = ${inr(w.todayCustomWage)}`
                          : `Piece-rate: ${inr(w.todayCustomWage)}`
                      }
                      tone="primary"
                    />
                  ) : null}
                  {w.loanBalance > 0 ? <Badge text={`Advance: ${inr(w.loanBalance)}`} tone="warn" /> : null}
                  {w.carryIn > 0 ? <Badge text={`Carry-in: ${inr(w.carryIn)}`} tone="muted" /> : null}
                  {lockDate ? <Badge text={`🔒 Settled ${fmtDate(lockDate)}`} tone="primary" /> : null}
                </Row>

                <Row style={{ marginTop: 10, gap: 6 }}>
                  <Row style={{ gap: 6 }}>
                    {(['P', 'H', 'A'] as AttendanceStatus[]).map((st) => {
                      const on = w.todayStatus === st;
                      const bg = on ? (st === 'P' ? colors.primary : st === 'H' ? colors.warn : colors.danger) : '#f0f3f0';
                      return (
                        <Pressable
                          key={st}
                          disabled={todayLocked}
                          onPress={() => quickMarkToday(w, st)}
                          style={{
                            paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8,
                            backgroundColor: bg, opacity: todayLocked ? 0.45 : 1,
                          }}
                        >
                          <Text style={{ fontWeight: '800', color: on ? '#fff' : colors.text }}>{st}</Text>
                        </Pressable>
                      );
                    })}
                  </Row>
                  <Button
                    small
                    variant="outline"
                    title={todayLocked ? '🔒 Locked' : 'Wage / Tag'}
                    onPress={() => {
                      if (todayLocked) router.push({ pathname: '/worker/[id]', params: { id: w.id } });
                      else setAttModal({
                        worker: w, date: todayIso, status: w.todayStatus ?? 'P',
                        activity: w.todayActivityType, cropId: w.todayCropId ?? 'NONE',
                        wageType: w.todayWageType,
                        workQuantity: w.todayWorkQuantity != null ? String(w.todayWorkQuantity) : '',
                        workUnit: w.todayWorkUnit ?? 'kg',
                        unitRate: w.todayUnitRate != null ? String(w.todayUnitRate) : '',
                        customWage: w.todayCustomWage != null && w.todayWorkQuantity == null ? String(w.todayCustomWage) : '',
                      });
                    }}
                  />
                </Row>
              </Card>
            );
            return idx === 0 ? <TourTarget key={w.id} id="workers-first-card">{card}</TourTarget> : card;
          })}
        </>
      ) : null}

      {view === 'calendar' ? (
        <>
          <Row style={{ marginBottom: 12 }}>
            <Button small variant="outline" title="◀ Prev" onPress={() => setMonth(shiftMonth(month, -1))} />
            <Text style={{ fontWeight: '800', fontSize: 16, color: colors.text }}>{MONTHS[mm - 1]} {my}</Text>
            <Button small variant="outline" title="Next ▶" onPress={() => setMonth(shiftMonth(month, 1))} />
          </Row>
          {workers.length === 0 ? <Card><Empty title="No active workers" /></Card> : workers.map((w) => {
            const lockDate = w.settledThrough || w.lastPayoutDate;
            return (
              <Card key={w.id}>
                <Row style={{ marginBottom: 8 }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{w.name}</Text>
                  <Muted>{inr(w.perDaySalary)}/day{lockDate ? ` · 🔒 ≤ ${fmtDate(lockDate)}` : ''}</Muted>
                </Row>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {monthDays.map((iso) => {
                      const rec = attMap.get(`${w.id}|${iso}`);
                      const future = iso > todayIso;
                      const locked = !future && Boolean(lockDate && iso <= lockDate);
                      const st = rec?.status;
                      const bg = st === 'P' ? colors.primarySoft : st === 'H' ? colors.warnSoft : st === 'A' ? colors.dangerSoft : '#f4f6f4';
                      const fg = st === 'P' ? colors.primaryDark : st === 'H' ? colors.warn : st === 'A' ? colors.danger : colors.muted;
                      return (
                        <Pressable
                          key={iso}
                          disabled={future || locked}
                          onPress={() => setAttModal({
                            worker: w, date: iso, status: st ?? 'P',
                            activity: rec?.activityType ?? 'GENERAL', cropId: rec?.cropId ?? 'NONE',
                            wageType: rec?.wageType ?? 'DAILY',
                            workQuantity: rec?.workQuantity != null ? String(rec.workQuantity) : '',
                            workUnit: rec?.workUnit ?? 'kg',
                            unitRate: rec?.unitRate != null ? String(rec.unitRate) : '',
                            customWage: rec?.customWage != null && rec?.workQuantity == null ? String(rec.customWage) : '',
                          })}
                          style={{
                            width: 44, paddingVertical: 6, borderRadius: 8, alignItems: 'center',
                            backgroundColor: bg, borderWidth: 1, borderColor: locked ? colors.primary : colors.border,
                            opacity: future ? 0.35 : 1,
                          }}
                        >
                          <Text style={{ fontSize: 10, color: colors.muted }}>{iso.slice(8)}</Text>
                          <Text style={{ fontWeight: '800', color: fg, marginTop: 2 }}>
                            {st ?? '·'}{rec?.wageType === 'PIECE_RATE' ? '₹' : ''}{locked ? '🔒' : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
              </Card>
            );
          })}
        </>
      ) : null}

      {view === 'ledger' ? (
        <>
          <H>Payroll transactions</H>
          {!data || data.txs.length === 0 ? (
            <Card><Empty title="No payroll transactions yet" hint="Open a worker to record advances, bonuses, adjustments, or settle a payout." /></Card>
          ) : (
            <Card>
              {data.txs.map((t, i) => (
                <Row key={t.id} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>{t.workerName} · {t.type.replace('_', ' ')}</Text>
                    <Muted>
                      {fmtDate(t.paymentDate)} · {t.paymentMode}
                      {t.loanDeducted > 0 ? ` · loan deducted ${inr(t.loanDeducted)}` : ''}
                      {t.carryForwardOut > 0 ? ` · carry-out ${inr(t.carryForwardOut)}` : ''}
                    </Muted>
                    {t.notes ? <Muted>{t.notes}</Muted> : null}
                  </View>
                  <Text style={{ fontWeight: '800', color: colors.text }}>{inr(t.amount)}</Text>
                </Row>
              ))}
            </Card>
          )}
        </>
      ) : null}

      {view === 'archived' ? (
        <>
          <H>Archived workers</H>
          {!data || data.archived.length === 0 ? (
            <Card><Empty title="No archived workers" /></Card>
          ) : data.archived.map((w) => (
            <Card key={w.id}>
              <Row>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{w.name}</Text>
                  <Muted>{w.role || 'Worker'} · inactive since {fmtDate(w.inactiveSince)}</Muted>
                  {w.inactiveNotes ? <Muted>{w.inactiveNotes}</Muted> : null}
                </View>
                <Button small variant="outline" title="Re-activate" onPress={async () => { await repos.workers.setActive(w.id, true); await reload(); }} />
              </Row>
            </Card>
          ))}
        </>
      ) : null}

      <Sheet visible={adding} title="Add worker" onClose={() => setAdding(false)}>
        <WorkerForm
          submitLabel="Save worker"
          onSubmit={async (v) => {
            await repos.workers.create(activeFarm.id, v);
            setAdding(false);
            await reload();
          }}
        />
      </Sheet>

      <Sheet visible={attModal !== null} title={attModal ? `${attModal.worker.name} · ${fmtDate(attModal.date)}` : ''} onClose={() => setAttModal(null)}>
        {attModal ? (
          <>
            <Chips<AttendanceStatus>
              label="Attendance"
              value={attModal.status}
              onChange={(s) => setAttModal({ ...attModal, status: s })}
              options={[{ value: 'P', label: 'Present (Full)' }, { value: 'H', label: 'Half Day' }, { value: 'A', label: 'Absent' }]}
            />
            {attModal.status !== 'A' ? (
              <Chips<WageType>
                label="Wage mode"
                value={attModal.wageType}
                onChange={(wt) => setAttModal({ ...attModal, wageType: wt })}
                options={[
                  { value: 'DAILY', label: `Daily (${inr(attModal.worker.perDaySalary)}/day)` },
                  { value: 'PIECE_RATE', label: 'Piece-Rate / Custom' },
                ]}
              />
            ) : null}
            {attModal.status !== 'A' && attModal.wageType === 'PIECE_RATE' ? (
              <Card style={{ backgroundColor: colors.bg }}>
                <Muted style={{ marginBottom: 8 }}>Enter quantity × rate (e.g. 50 kg @ ₹12/kg) OR a direct custom wage below.</Muted>
                <Row style={{ gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Quantity" value={attModal.workQuantity} onChangeText={(v) => setAttModal({ ...attModal, workQuantity: v })} keyboardType="decimal-pad" placeholder="e.g. 50" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Unit" value={attModal.workUnit} onChangeText={(v) => setAttModal({ ...attModal, workUnit: v })} placeholder="kg, trees, bags" />
                  </View>
                </Row>
                <Field label="Rate per unit (₹)" value={attModal.unitRate} onChangeText={(v) => setAttModal({ ...attModal, unitRate: v })} keyboardType="decimal-pad" placeholder="e.g. 12" />
                {attModal.workQuantity.trim() && attModal.unitRate.trim() && Number.isFinite(num(attModal.workQuantity) * num(attModal.unitRate)) ? (
                  <Text style={{ fontWeight: '800', color: colors.primaryDark, marginBottom: 10 }}>
                    Calculated piece-rate wage: {inr(num(attModal.workQuantity) * num(attModal.unitRate))}
                  </Text>
                ) : (
                  <Field label="Or direct custom wage (₹)" value={attModal.customWage} onChangeText={(v) => setAttModal({ ...attModal, customWage: v })} keyboardType="decimal-pad" placeholder="e.g. 750" />
                )}
              </Card>
            ) : null}
            <Chips label="Activity" value={attModal.activity} onChange={(a) => setAttModal({ ...attModal, activity: a })} options={actOptions} />
            <Chips label="Crop (optional)" value={attModal.cropId} onChange={(c) => setAttModal({ ...attModal, cropId: c })} options={cropOptions} />
            <Button
              title="Save attendance"
              onPress={async () => {
                try {
                  const isPiece = attModal.status !== 'A' && attModal.wageType === 'PIECE_RATE';
                  const hasQtyRate = isPiece && attModal.workQuantity.trim() !== '' && attModal.unitRate.trim() !== '';
                  await repos.workers.markAttendance(activeFarm.id, {
                    workerId: attModal.worker.id,
                    date: attModal.date,
                    status: attModal.status,
                    activityType: attModal.activity,
                    cropId: attModal.cropId === 'NONE' ? null : attModal.cropId,
                    wageType: isPiece ? 'PIECE_RATE' : 'DAILY',
                    workQuantity: hasQtyRate ? num(attModal.workQuantity) : null,
                    workUnit: isPiece ? (attModal.workUnit.trim() || null) : null,
                    unitRate: hasQtyRate ? num(attModal.unitRate) : null,
                    customWage: isPiece && !hasQtyRate && attModal.customWage.trim() !== '' ? num(attModal.customWage) : null,
                  });
                  setAttModal(null);
                  await reload();
                } catch (e) { fail(e, 'Cannot save attendance'); }
              }}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
