import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Card, Chips, Empty, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FirstTimeGuideCard, TourTarget } from '@/components/PageGuide';
import { NeedFarm } from '@/lib/ui-helpers';
import { ItemForm } from '@/components/ItemForm';
import { inr, qty } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function InventoryTab() {
  const { repos, activeFarm } = useApp();
  const farmId = activeFarm?.id;
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<string>('ALL');
  const [adding, setAdding] = useState(false);
  const { data, reload } = useLoad(async () => {
    if (!farmId) return null;
    const [items, categories] = await Promise.all([repos.inventory.items(farmId), repos.inventory.categories(farmId)]);
    return { items, categories };
  }, [repos, farmId]);

  const items = useMemo(() => (data?.items ?? []).filter((i) =>
    (cat === 'ALL' || i.categoryId === cat) && i.name.toLowerCase().includes(search.trim().toLowerCase())), [data, cat, search]);

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;
  const total = (data?.items ?? []).reduce((a, i) => a + i.stockValue, 0);
  const usedCats = (data?.categories ?? []).filter((c) => (data?.items ?? []).some((i) => i.categoryId === c.id));

  return (
    <Screen>
      <FirstTimeGuideCard page="inventory" />
      <TourTarget id="inv-stats">
        <Row style={{ gap: 8, marginBottom: 12 }}>
          <Stat label="Items" value={String(data?.items.length ?? 0)} />
          <Stat label="Out of stock" value={String((data?.items ?? []).filter((i) => i.currentQuantity === 0).length)} color={colors.warn} />
          <Stat label="Stock value" value={inr(total)} />
        </Row>
      </TourTarget>
      <TourTarget id="inv-search">
        <Field label="Search" value={search} onChangeText={setSearch} placeholder="Search items" />
        <Chips value={cat} onChange={setCat} options={[{ value: 'ALL', label: 'All' }, ...usedCats.map((c) => ({ value: c.id, label: c.name }))]} />
      </TourTarget>
      <H right={<TourTarget id="inv-add-btn"><Button small title="+ Add item" onPress={() => setAdding(true)} /></TourTarget>}>Items</H>

      {items.length === 0 ? (
        <Card><Empty title="No items" hint="Add seeds, fertiliser, tools… then record purchases and usage." /></Card>
      ) : items.map((i, idx) => {
        const card = (
          <Card key={i.id} onPress={() => router.push({ pathname: '/inventory/[id]', params: { id: i.id } })}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{i.name}</Text>
                <Muted>{i.categoryName}{i.avgUnitCost ? ` · avg ${inr(i.avgUnitCost)}/${i.unit}` : ''}</Muted>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, color: i.currentQuantity === 0 ? colors.warn : colors.text }}>{qty(i.currentQuantity)} {i.unit}</Text>
                {i.currentQuantity === 0 ? <Badge text="Out of stock" tone="warn" /> : <Muted>{inr(i.stockValue)}</Muted>}
              </View>
            </Row>
          </Card>
        );
        return idx === 0 ? <TourTarget key={i.id} id="inv-first-card">{card}</TourTarget> : card;
      })}

      <Sheet visible={adding} title="Add inventory item" onClose={() => setAdding(false)}>
        {data ? <ItemForm categories={data.categories} submitLabel="Save item" onAddCategory={async (n) => { const c = await repos.inventory.createCategory(activeFarm.id, n); await reload(); return c.id; }}
          onSubmit={async (v) => { await repos.inventory.createItem(activeFarm.id, v); setAdding(false); await reload(); }} /> : null}
      </Sheet>
    </Screen>
  );
}
