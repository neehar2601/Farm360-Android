import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Chips, Empty, H, Muted, Row, Screen, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FirstTimeGuideCard, TourTarget } from '@/components/PageGuide';
import { NeedFarm } from '@/lib/ui-helpers';
import { RANGE_LABELS, fmtDate, inr, qty, rangeFor, type RangeKey } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function FinanceTab() {
  const { repos, activeFarm } = useApp();
  const farmId = activeFarm?.id;
  const [range, setRange] = useState<RangeKey>('fy');
  const [crop, setCrop] = useState<string>('ALL');
  const [view, setView] = useState<'tx' | 'pnl' | 'activities'>('tx');

  const { data } = useLoad(async () => {
    if (!farmId) return null;
    const r = rangeFor(range);
    const [crops, summary, txs, pnl, activities] = await Promise.all([
      repos.crops.list(farmId, false),
      repos.finance.summary(farmId, r, crop),
      repos.finance.transactions(farmId, r, crop, { limit: 300 }),
      repos.finance.cropSummary(farmId, r),
      repos.workers.activityBreakdown(farmId, { from: r.from, to: r.to, cropId: crop }),
    ]);
    return { crops, summary, txs, pnl, activities };
  }, [repos, farmId, range, crop]);

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;
  const s = data?.summary;
  const specific = crop !== 'ALL' && crop !== 'UNTAGGED';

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
          <Stat label="Labor wages" value={inr(s?.laborExpense)} color={colors.expense} />
          <Stat label={specific ? 'Materials used' : 'Inventory buys'} value={inr(s?.materialExpense)} color={colors.expense} />
        </Row>
      </TourTarget>
      {specific ? <Muted style={{ marginBottom: 8 }}>For a single crop, expense = materials used (at avg cost) + worker wages tagged to that crop.</Muted> : null}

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
        !data || data.txs.length === 0 ? <Card><Empty title="No transactions" hint="Record crop sales, inventory purchases, or worker attendance to see entries here." /></Card> : (
          <Card>
            {data.txs.map((t, i) => (
              <Row key={`${t.kind}-${t.id}`} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={2}>{t.title}</Text>
                  <Muted>
                    {fmtDate(t.date)}{t.quantity != null ? ` · ${qty(t.quantity)} ${t.unit ?? ''}` : ''}{t.buyerName ? ` · ${t.buyerName}` : ''}
                  </Muted>
                  {t.notes && t.kind === 'LABOR_WORK' ? <Muted>{t.notes}</Muted> : null}
                  {t.cropName && t.kind !== 'CROP_SALE' ? <Badge text={t.cropName} tone="muted" /> : null}
                </View>
                <Text style={{ fontWeight: '800', color: t.category === 'income' ? colors.income : colors.expense }}>
                  {t.category === 'income' ? '+' : '−'}{inr(t.amount)}
                </Text>
              </Row>
            ))}
          </Card>
        )
      ) : view === 'pnl' ? (
        <>
          <H>Per-crop result</H>
          {!data || data.pnl.length === 0 ? <Card><Empty title="No crop revenue, material usage, or labor in this period" /></Card> : data.pnl.map((c) => (
            <Card key={c.cropId} onPress={() => router.push({ pathname: '/crop/[id]', params: { id: c.cropId } })}>
              <Row>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{c.cropName}{c.variety ? ` · ${c.variety}` : ''}</Text>
                <Text style={{ fontWeight: '800', color: c.netProfit >= 0 ? colors.income : colors.expense }}>{inr(c.netProfit)}</Text>
              </Row>
              <Row style={{ marginTop: 6 }}><Muted>Revenue</Muted><Text style={{ color: colors.income }}>{inr(c.revenue)}</Text></Row>
              <Row><Muted>Material used</Muted><Text style={{ color: colors.expense }}>{inr(c.materialCost)}</Text></Row>
              <Row><Muted>Labor wages</Muted><Text style={{ color: colors.expense }}>{inr(c.laborCost)}</Text></Row>
              {c.marginPct != null ? <Row><Muted>Margin</Muted><Text>{c.marginPct}%</Text></Row> : null}
              {c.grades.map((g) => <Muted key={g.grade}>{g.grade}: {qty(g.quantity)} {g.unit} → {inr(g.revenue)}</Muted>)}
            </Card>
          ))}
          <Muted>Service-provider bills are demo-only (future scope) and are not included.</Muted>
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
    </Screen>
  );
}
