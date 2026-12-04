import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Chips, Empty, H, Muted, Row, Screen, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { NeedFarm } from '@/lib/ui-helpers';
import { RANGE_LABELS, fmtDate, inr, qty, rangeFor, type RangeKey } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function FinanceTab() {
  const { repos, activeFarm } = useApp();
  const farmId = activeFarm?.id;
  const [range, setRange] = useState<RangeKey>('fy');
  const [crop, setCrop] = useState<string>('ALL');
  const [view, setView] = useState<'tx' | 'pnl'>('tx');

  const { data } = useLoad(async () => {
    if (!farmId) return null;
    const r = rangeFor(range);
    const [crops, summary, txs, pnl] = await Promise.all([
      repos.crops.list(farmId, false), repos.finance.summary(farmId, r, crop),
      repos.finance.transactions(farmId, r, crop, { limit: 300 }), repos.finance.cropSummary(farmId, r),
    ]);
    return { crops, summary, txs, pnl };
  }, [repos, farmId, range, crop]);

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;
  const s = data?.summary;
  const specific = crop !== 'ALL' && crop !== 'UNTAGGED';

  return (
    <Screen>
      <Chips<RangeKey> options={(Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => ({ value: k, label: RANGE_LABELS[k] }))} value={range} onChange={setRange} />
      <Chips value={crop} onChange={setCrop} options={[{ value: 'ALL', label: 'All crops' }, { value: 'UNTAGGED', label: 'Untagged' }, ...(data?.crops ?? []).map((c) => ({ value: c.id, label: c.name }))]} />

      <Row style={{ gap: 8, marginBottom: 12 }}>
        <Stat label="Income" value={inr(s?.totalIncome)} color={colors.income} />
        <Stat label="Expense" value={inr(s?.totalExpense)} color={colors.expense} />
        <Stat label="Net" value={inr(s?.netProfit)} color={(s?.netProfit ?? 0) >= 0 ? colors.income : colors.expense} />
      </Row>
      {specific ? <Muted style={{ marginBottom: 8 }}>For a single crop, expense = inventory used on that crop (at average cost).</Muted> : null}

      <Chips<'tx' | 'pnl'> value={view} onChange={setView} options={[{ value: 'tx', label: 'Transactions' }, { value: 'pnl', label: 'Crop profit & loss' }]} />

      {view === 'tx' ? (
        !data || data.txs.length === 0 ? <Card><Empty title="No transactions" hint="Sell a crop or buy inventory to see entries here." /></Card> : (
          <Card>
            {data.txs.map((t, i) => (
              <Row key={`${t.kind}-${t.id}`} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={2}>{t.title}</Text>
                  <Muted>
                    {fmtDate(t.date)}{t.quantity != null ? ` · ${qty(t.quantity)} ${t.unit ?? ''}` : ''}{t.buyerName ? ` · ${t.buyerName}` : ''}
                  </Muted>
                  {t.cropName && t.kind !== 'CROP_SALE' ? <Badge text={t.cropName} tone="muted" /> : null}
                </View>
                <Text style={{ fontWeight: '800', color: t.category === 'income' ? colors.income : colors.expense }}>
                  {t.category === 'income' ? '+' : '−'}{inr(t.amount)}
                </Text>
              </Row>
            ))}
          </Card>
        )
      ) : (
        <>
          <H>Per-crop result</H>
          {!data || data.pnl.length === 0 ? <Card><Empty title="No crop revenue or usage in this period" /></Card> : data.pnl.map((c) => (
            <Card key={c.cropId} onPress={() => router.push({ pathname: '/crop/[id]', params: { id: c.cropId } })}>
              <Row>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{c.cropName}{c.variety ? ` · ${c.variety}` : ''}</Text>
                <Text style={{ fontWeight: '800', color: c.netProfit >= 0 ? colors.income : colors.expense }}>{inr(c.netProfit)}</Text>
              </Row>
              <Row style={{ marginTop: 6 }}><Muted>Revenue</Muted><Text style={{ color: colors.income }}>{inr(c.revenue)}</Text></Row>
              <Row><Muted>Material used</Muted><Text style={{ color: colors.expense }}>{inr(c.materialCost)}</Text></Row>
              {c.marginPct != null ? <Row><Muted>Margin</Muted><Text>{c.marginPct}%</Text></Row> : null}
              {c.grades.map((g) => <Muted key={g.grade}>{g.grade}: {qty(g.quantity)} {g.unit} → {inr(g.revenue)}</Muted>)}
            </Card>
          ))}
          <Muted>Worker wages and service-provider bills are future scope and are not included.</Muted>
        </>
      )}
    </Screen>
  );
}
