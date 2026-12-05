import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BarChart, Card, Chips, Empty, H, Muted, Row, Screen, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FirstTimeGuideCard, TourTarget } from '@/components/PageGuide';
import { NeedFarm } from '@/lib/ui-helpers';
import { RANGE_LABELS, fmtDate, inr, qty, rangeFor, type RangeKey } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function Dashboard() {
  const { repos, activeFarm } = useApp();
  const [range, setRange] = useState<RangeKey>('fy');
  const farmId = activeFarm?.id;
  const { data, error, loading } = useLoad(
    async () => (farmId ? repos.dashboard.load(farmId, rangeFor(range)) : null),
    [repos, farmId, range],
  );

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;
  if (loading) return <Screen><Muted>Loading…</Muted></Screen>;
  if (error || !data) return <Screen><Muted>{error ?? 'No data'}</Muted></Screen>;

  const d = data;
  const net = d.kpi.netProfit;
  return (
    <Screen>
      <FirstTimeGuideCard page="dashboard" />
      <TourTarget id="dash-range">
        <Chips<RangeKey> options={(Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => ({ value: k, label: RANGE_LABELS[k] }))} value={range} onChange={setRange} />
      </TourTarget>

      <TourTarget id="dash-kpis">
        <Row style={{ gap: 8, marginBottom: 12 }}>
          <Stat label="Income" value={inr(d.kpi.totalIncome)} color={colors.income} />
          <Stat label="Expense" value={inr(d.kpi.totalExpense)} color={colors.expense} />
        </Row>
        <Row style={{ gap: 8, marginBottom: 12 }}>
          <Stat label={net >= 0 ? 'Net profit' : 'Net loss'} value={inr(net)} color={net >= 0 ? colors.income : colors.expense} />
          <Stat label="Stock value" value={inr(d.inventoryValue)} />
        </Row>
      </TourTarget>
      <TourTarget id="dash-workers">
        <Card onPress={() => router.push('/workers')}>
          <Row>
            <View>
              <Text style={{ fontWeight: '700', color: colors.text }}>Workers today</Text>
              <Muted>{d.workers.workingToday} working of {d.workers.totalActive} active · labor {inr(d.kpi.laborExpense)}</Muted>
            </View>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>Open ›</Text>
          </Row>
        </Card>
      </TourTarget>

      <TourTarget id="dash-charts">
        <Card>
          <H right={<Muted>🟩 income  🟥 expense</Muted>}>Last 6 months</H>
          <BarChart data={d.monthlyTrend.map((m) => ({ label: m.label, a: m.income, b: m.expense }))} />
        </Card>
      </TourTarget>

      <Card>
        <H>Harvest ({d.activeCrops[0]?.unit ?? 'kg'}) per month</H>
        <BarChart data={d.harvestTrend.map((m) => ({ label: m.label, a: m.quantity }))} height={80} />
      </Card>

      <H right={<Pressable onPress={() => router.push('/farm')}><Text style={{ color: colors.primary, fontWeight: '600' }}>All crops</Text></Pressable>}>Active crops</H>
      {d.activeCrops.length === 0 ? (
        <Card><Empty title="No active crops" hint="Add a crop on the Farm tab." /></Card>
      ) : d.activeCrops.slice(0, 5).map((c) => (
        <Card key={c.id} onPress={() => router.push({ pathname: '/crop/[id]', params: { id: c.id } })}>
          <Row>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>{c.name}{c.variety ? ` · ${c.variety}` : ''}</Text>
              <Muted>Planted {fmtDate(c.plantingDate)}{c.expectedHarvestDate ? ` · harvest ~${fmtDate(c.expectedHarvestDate)}` : ''}</Muted>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontWeight: '700' }}>{qty(c.totalHarvested)} {c.unit}</Text>
              <Muted>sold {qty(c.totalSold)}</Muted>
            </View>
          </Row>
        </Card>
      ))}

      {d.counts.outOfStock > 0 ? (
        <>
          <H>Out of stock ({d.counts.outOfStock})</H>
          <Card onPress={() => router.push('/inventory')}>
            {d.outOfStock.map((i) => (
              <Row key={i.id} style={{ paddingVertical: 4 }}>
                <Text style={{ color: colors.text }}>{i.name}</Text>
                <Muted>{i.category}{i.lastPurchased ? ` · last bought ${fmtDate(i.lastPurchased)}` : ''}</Muted>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <H right={<Pressable onPress={() => router.push('/finance')}><Text style={{ color: colors.primary, fontWeight: '600' }}>Finance</Text></Pressable>}>Recent activity</H>
      {d.recent.length === 0 ? <Card><Muted>No transactions yet.</Muted></Card> : (
        <Card>
          {d.recent.map((t) => (
            <Row key={`${t.kind}-${t.id}`} style={{ paddingVertical: 6 }}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ color: colors.text }} numberOfLines={1}>{t.title}</Text>
                <Muted>{fmtDate(t.date)}</Muted>
              </View>
              <Text style={{ fontWeight: '700', color: t.category === 'income' ? colors.income : colors.expense }}>
                {t.category === 'income' ? '+' : '−'}{inr(t.amount)}
              </Text>
            </Row>
          ))}
        </Card>
      )}
    </Screen>
  );
}
