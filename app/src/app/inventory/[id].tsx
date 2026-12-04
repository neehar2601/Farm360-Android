import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ACTIVITIES } from '@data';
import { Badge, Button, Card, Chips, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { ItemForm } from '@/components/ItemForm';
import { confirm, fail } from '@/lib/ui-helpers';
import { dmyToIso, fmtDate, inr, num, qty, todayDMY } from '@/lib/format';
import { colors } from '@/lib/theme';

type Mode = null | 'buy' | 'sell' | 'use' | 'edit' | 'tag';

export default function InventoryItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repos, activeFarm } = useApp();
  const [mode, setMode] = useState<Mode>(null);
  const [tagTx, setTagTx] = useState<string | null>(null);
  const { data, reload, error } = useLoad(async () => {
    const item = await repos.inventory.item(id);
    const [txs, crops, categories] = await Promise.all([
      repos.inventory.transactions(id), repos.crops.list(item.farmId, false), repos.inventory.categories(item.farmId),
    ]);
    return { item, txs, crops, categories };
  }, [repos, id]);

  if (error) return <Screen><Muted>{error}</Muted></Screen>;
  if (!data || !activeFarm) return <Screen><Muted>Loading…</Muted></Screen>;
  const { item, txs, crops, categories } = data;
  const done = async () => { setMode(null); setTagTx(null); await reload(); };
  const cropOptions = [{ value: 'NONE', label: 'No crop' }, ...crops.map((c) => ({ value: c.id, label: c.name }))];
  const actOptions = [{ value: 'NONE', label: 'None' }, ...ACTIVITIES.map((a) => ({ value: a as string, label: a.charAt(0) + a.slice(1).toLowerCase() }))];

  return (
    <Screen>
      <Stack.Screen options={{ title: item.name }} />
      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{item.name}</Text>
            <Muted>{item.categoryName}</Muted>
            {item.notes ? <Text style={{ marginTop: 6 }}>{item.notes}</Text> : null}
          </View>
          {item.currentQuantity === 0 ? <Badge text="Out of stock" tone="warn" /> : null}
        </Row>
      </Card>
      <Row style={{ gap: 8, marginBottom: 12 }}>
        <Stat label="In stock" value={`${qty(item.currentQuantity)} ${item.unit}`} />
        <Stat label="Avg cost" value={item.avgUnitCost ? `${inr(item.avgUnitCost)}/${item.unit}` : '—'} />
        <Stat label="Value" value={inr(item.stockValue)} />
      </Row>
      <Row style={{ gap: 8, marginBottom: 12 }}>
        <View style={{ flex: 1 }}><Button title="Buy" onPress={() => setMode('buy')} /></View>
        <View style={{ flex: 1 }}><Button title="Use" variant="outline" disabled={item.currentQuantity === 0} onPress={() => setMode('use')} /></View>
        <View style={{ flex: 1 }}><Button title="Sell" variant="outline" disabled={item.currentQuantity === 0} onPress={() => setMode('sell')} /></View>
      </Row>

      <H>History</H>
      <Card>
        {txs.length === 0 ? <Muted>No transactions yet.</Muted> : txs.map((t) => (
          <Row key={t.id} style={{ paddingVertical: 7 }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {t.type === 'buy' ? 'Bought' : t.type === 'sell' ? 'Sold' : 'Used'} {qty(t.quantity)} {t.unit}
              </Text>
              <Muted>
                {fmtDate(t.date)}{t.activityType ? ` · ${t.activityType.toLowerCase()}` : ''}{t.cropName ? ` · ${t.cropName}` : ''}
              </Muted>
              {t.type === 'use' ? (
                <Pressable onPress={() => { setTagTx(t.id); setMode('tag'); }}><Text style={{ color: colors.primary, fontSize: 12 }}>{t.cropId ? 'Change crop / activity' : 'Tag to crop'}</Text></Pressable>
              ) : null}
            </View>
            {t.type === 'use' ? <Muted>no cost</Muted> : (
              <Text style={{ fontWeight: '700', color: t.type === 'sell' ? colors.income : colors.expense }}>
                {t.type === 'sell' ? '+' : '−'}{inr(t.totalAmount)}
              </Text>
            )}
          </Row>
        ))}
      </Card>

      <View style={{ gap: 8, marginTop: 8 }}>
        <Button title="Edit item" variant="outline" onPress={() => setMode('edit')} />
        <Button title="Delete item" variant="danger" onPress={() => confirm('Delete item?', 'Only items without transactions can be deleted.', 'Delete', async () => { try { await repos.inventory.deleteItem(item.id); router.back(); } catch (e) { fail(e, 'Cannot delete'); } }, true)} />
      </View>

      <Sheet visible={mode === 'buy'} title={`Buy ${item.name}`} onClose={() => setMode(null)}>
        <TxForm kind="buy" unit={item.unit} cropOptions={cropOptions} actOptions={actOptions}
          onSubmit={async (v) => { await repos.inventory.buy(item.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'sell'} title={`Sell ${item.name}`} onClose={() => setMode(null)}>
        <TxForm kind="sell" unit={item.unit} max={item.currentQuantity} cropOptions={cropOptions} actOptions={actOptions}
          onSubmit={async (v) => { await repos.inventory.sell(item.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'use'} title={`Use ${item.name}`} onClose={() => setMode(null)}>
        <TxForm kind="use" unit={item.unit} max={item.currentQuantity} cropOptions={cropOptions} actOptions={actOptions}
          onSubmit={async (v) => { await repos.inventory.use(item.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'tag'} title="Tag usage" onClose={() => { setMode(null); setTagTx(null); }}>
        <TagForm cropOptions={cropOptions} actOptions={actOptions} onSubmit={async (cropId, act) => { if (tagTx) await repos.inventory.tag(tagTx, { cropId, activityType: act }); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'edit'} title="Edit item" onClose={() => setMode(null)}>
        <ItemForm categories={categories} initial={item} submitLabel="Save changes"
          onAddCategory={async (n) => { const c = await repos.inventory.createCategory(item.farmId, n); await reload(); return c.id; }}
          onSubmit={async (v) => { await repos.inventory.updateItem(item.id, v); await done(); }} />
      </Sheet>
    </Screen>
  );
}

type Opt = { value: string; label: string }[];

function TxForm({ kind, unit, max, cropOptions, actOptions, onSubmit }: {
  kind: 'buy' | 'sell' | 'use'; unit: string; max?: number; cropOptions: Opt; actOptions: Opt;
  onSubmit: (v: { quantity: number; unitPrice: number; date: string; notes: string; cropId: string | null; activityType: string | null }) => Promise<void>;
}) {
  const [q, setQ] = useState(''); const [price, setPrice] = useState(''); const [date, setDate] = useState(todayDMY());
  const [notes, setNotes] = useState(''); const [crop, setCrop] = useState('NONE'); const [act, setAct] = useState('NONE');
  const [busy, setBusy] = useState(false);
  const total = num(q) * num(price);
  return (
    <>
      <Field label={`Quantity (${unit}) *${max !== undefined ? ` — max ${qty(max)}` : ''}`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
      {kind !== 'use' ? <Field label={`Price per ${unit} (₹) *`} value={price} onChangeText={setPrice} keyboardType="decimal-pad" /> : null}
      {kind !== 'use' && Number.isFinite(total) && total > 0 ? (
        <Text style={{ marginBottom: 12, fontWeight: '700', color: kind === 'sell' ? colors.income : colors.expense }}>Total: {inr(total)}</Text>
      ) : null}
      <Field label="Date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      {kind !== 'sell' ? <Chips label="Crop (optional)" value={crop} onChange={setCrop} options={cropOptions} /> : null}
      {kind !== 'sell' ? <Chips label="Activity (optional)" value={act} onChange={setAct} options={actOptions} /> : null}
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title={kind === 'buy' ? 'Record purchase' : kind === 'sell' ? 'Record sale' : 'Record usage'} loading={busy}
        onPress={async () => {
          setBusy(true);
          try { await onSubmit({ quantity: num(q), unitPrice: kind === 'use' ? 0 : num(price), date: dmyToIso(date, 'Date'), notes, cropId: crop === 'NONE' ? null : crop, activityType: act === 'NONE' ? null : act }); }
          catch (e) { fail(e); } finally { setBusy(false); }
        }} />
    </>
  );
}

function TagForm({ cropOptions, actOptions, onSubmit }: { cropOptions: Opt; actOptions: Opt; onSubmit: (cropId: string | null, act: string | null) => Promise<void> }) {
  const [crop, setCrop] = useState('NONE'); const [act, setAct] = useState('NONE');
  return (
    <>
      <Chips label="Crop" value={crop} onChange={setCrop} options={cropOptions} />
      <Chips label="Activity" value={act} onChange={setAct} options={actOptions} />
      <Button title="Save tag" onPress={async () => { try { await onSubmit(crop === 'NONE' ? null : crop, act === 'NONE' ? null : act); } catch (e) { fail(e); } }} />
    </>
  );
}
