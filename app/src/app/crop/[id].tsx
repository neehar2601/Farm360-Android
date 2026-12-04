import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { UNSEGREGATED } from '@data';
import { Badge, Button, Card, Chips, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { CropForm } from '@/components/CropForm';
import { confirm, fail } from '@/lib/ui-helpers';
import { dmyToIso, fmtDate, inr, num, qty, todayDMY } from '@/lib/format';
import { colors } from '@/lib/theme';

type Mode = null | 'harvest' | 'segregate' | 'sell' | 'edit';

export default function CropDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repos } = useApp();
  const [mode, setMode] = useState<Mode>(null);
  const { data: d, reload, error } = useLoad(() => repos.crops.detail(id), [repos, id]);

  if (error) return <Screen><Muted>{error}</Muted></Screen>;
  if (!d) return <Screen><Muted>Loading…</Muted></Screen>;
  const { crop } = d;
  const done = async () => { setMode(null); await reload(); };

  return (
    <Screen>
      <Stack.Screen options={{ title: crop.name }} />
      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{crop.name}{crop.variety ? ` · ${crop.variety}` : ''}</Text>
            <Muted>Planted {fmtDate(crop.plantingDate)}{crop.expectedHarvestDate ? ` · harvest ~${fmtDate(crop.expectedHarvestDate)}` : ''}</Muted>
            {crop.areaPlanted ? <Muted>{crop.areaPlanted} {crop.areaUnit} · {crop.cropType}</Muted> : <Muted>{crop.cropType}</Muted>}
          </View>
          {crop.isArchived ? <Badge text="Archived" tone="muted" /> : null}
        </Row>
        {crop.notes ? <Text style={{ marginTop: 8, color: colors.text }}>{crop.notes}</Text> : null}
      </Card>

      <Row style={{ gap: 8, marginBottom: 12 }}>
        <Stat label="Harvested" value={`${qty(d.totalHarvested)} ${crop.harvestUnit}`} />
        <Stat label="Sold" value={`${qty(d.totalSold)} ${crop.harvestUnit}`} />
        <Stat label="Revenue" value={inr(d.totalRevenue)} color={colors.income} />
      </Row>

      <Row style={{ gap: 8, marginBottom: 12 }}>
        <View style={{ flex: 1 }}><Button title="+ Harvest" onPress={() => setMode('harvest')} /></View>
        <View style={{ flex: 1 }}><Button title="Segregate" variant="outline" onPress={() => setMode('segregate')} disabled={d.stock.length === 0} /></View>
        <View style={{ flex: 1 }}><Button title="Sell" variant="outline" onPress={() => setMode('sell')} disabled={d.stock.length === 0} /></View>
      </Row>

      <H>Stock by grade</H>
      <Card>
        {d.stock.length === 0 ? <Muted>No stock. Record a harvest first.</Muted> : d.stock.map((s) => (
          <Row key={s.grade} style={{ paddingVertical: 5 }}>
            <Text style={{ color: colors.text }}>{s.grade}</Text>
            <Text style={{ fontWeight: '700' }}>{qty(s.quantity)} {crop.harvestUnit}</Text>
          </Row>
        ))}
      </Card>

      <H>Sales</H>
      <Card>
        {d.sales.length === 0 ? <Muted>No sales yet.</Muted> : d.sales.map((x) => (
          <Row key={x.id} style={{ paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text }}>{qty(x.quantity)} {x.unit} · {x.grade} @ {inr(x.unitPrice)}</Text>
              <Muted>{fmtDate(x.saleDate)}{x.buyerName ? ` · ${x.buyerName}` : ''}</Muted>
            </View>
            <Text style={{ fontWeight: '700', color: colors.income }}>{inr(x.totalAmount)}</Text>
            <Pressable hitSlop={10} style={{ marginLeft: 10 }} onPress={() => confirm('Delete sale?', 'The quantity returns to stock and income is removed.', 'Delete', async () => { await repos.crops.deleteSale(x.id); await reload(); }, true)}>
              <Text style={{ color: colors.danger }}>🗑</Text>
            </Pressable>
          </Row>
        ))}
      </Card>

      <H>Harvests</H>
      <Card>
        {d.harvests.length === 0 ? <Muted>No harvests yet.</Muted> : d.harvests.map((x) => (
          <Row key={x.id} style={{ paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text }}>{qty(x.quantity)} {x.unit} · {x.grade}</Text>
              <Muted>{fmtDate(x.harvestDate)}{x.notes ? ` · ${x.notes}` : ''}</Muted>
            </View>
            <Pressable hitSlop={10} onPress={() => confirm('Delete harvest?', 'This cannot be undone.', 'Delete', async () => { try { await repos.crops.deleteHarvest(x.id, crop.id); await reload(); } catch (e) { fail(e, 'Cannot delete'); } }, true)}>
              <Text style={{ color: colors.danger }}>🗑</Text>
            </Pressable>
          </Row>
        ))}
      </Card>

      {d.segregations.length > 0 ? (
        <>
          <H>Segregations</H>
          <Card>
            {d.segregations.map((x) => (
              <Row key={x.id} style={{ paddingVertical: 5 }}>
                <Text style={{ color: colors.text }}>{qty(x.quantity)} {x.unit}: {x.sourceGrade} → {x.targetGrade}</Text>
                <Muted>{fmtDate(x.date)}</Muted>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <View style={{ gap: 8, marginTop: 8 }}>
        <Button title="Edit crop" variant="outline" onPress={() => setMode('edit')} />
        <Button title={crop.isArchived ? 'Unarchive crop' : 'Archive crop'} variant="outline" onPress={async () => { await repos.crops.setArchived(crop.id, !crop.isArchived); await reload(); }} />
        <Button title="Delete crop and all its records" variant="danger" onPress={() => confirm('Delete crop?', 'All harvests, grades and sales for this crop will be permanently deleted. Tagged inventory usage stays but becomes untagged.', 'Delete', async () => { await repos.crops.remove(crop.id); router.back(); }, true)} />
      </View>

      <Sheet visible={mode === 'harvest'} title="Record harvest" onClose={() => setMode(null)}>
        <HarvestForm unit={crop.harvestUnit} onSubmit={async (v) => { await repos.crops.addHarvest(crop.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'segregate'} title="Segregate by grade" onClose={() => setMode(null)}>
        <SegregateForm grades={d.stock} unit={crop.harvestUnit} onSubmit={async (v) => { await repos.crops.segregate(crop.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'sell'} title="Sell crop" onClose={() => setMode(null)}>
        <SellForm grades={d.stock} unit={crop.harvestUnit} onSubmit={async (v) => { await repos.crops.sell(crop.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'edit'} title="Edit crop" onClose={() => setMode(null)}>
        <CropForm initial={crop} submitLabel="Save changes" onSubmit={async (v) => { await repos.crops.update(crop.id, { ...v, expectedHarvestDate: v.expectedHarvestDate || null }); await done(); }} />
      </Sheet>
    </Screen>
  );
}

function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  return { busy, go: async () => { setBusy(true); try { await fn(); } catch (e) { fail(e); } finally { setBusy(false); } } };
}

function HarvestForm({ unit, onSubmit }: { unit: string; onSubmit: (v: { quantity: number; harvestDate: string; notes: string }) => Promise<void> }) {
  const [q, setQ] = useState(''); const [date, setDate] = useState(todayDMY()); const [notes, setNotes] = useState('');
  const { busy, go } = useSubmit(() => onSubmit({ quantity: num(q), harvestDate: dmyToIso(date, 'Harvest date'), notes }));
  return (
    <>
      <Field label={`Quantity (${unit}) *`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
      <Field label="Harvest date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Save harvest" loading={busy} onPress={go} />
    </>
  );
}

function SegregateForm({ grades, unit, onSubmit }: { grades: { grade: string; quantity: number }[]; unit: string; onSubmit: (v: { sourceGrade: string; targetGrade: string; quantity: number; date: string }) => Promise<void> }) {
  const [source, setSource] = useState(grades[0]?.grade ?? UNSEGREGATED);
  const [target, setTarget] = useState(''); const [q, setQ] = useState(''); const [date, setDate] = useState(todayDMY());
  const { busy, go } = useSubmit(() => onSubmit({ sourceGrade: source, targetGrade: target, quantity: num(q), date: dmyToIso(date, 'Date') }));
  const avail = grades.find((g) => g.grade === source)?.quantity ?? 0;
  return (
    <>
      <Chips label="Move from grade" value={source} onChange={setSource} options={grades.map((g) => ({ value: g.grade, label: `${g.grade} (${qty(g.quantity)})` }))} />
      <Field label="To grade *" value={target} onChangeText={setTarget} placeholder="e.g. A, B, Grade 1" />
      <Field label={`Quantity (${unit}) — max ${qty(avail)}`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
      <Field label="Date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Button title="Save segregation" loading={busy} onPress={go} />
    </>
  );
}

function SellForm({ grades, unit, onSubmit }: { grades: { grade: string; quantity: number }[]; unit: string; onSubmit: (v: { grade: string; quantity: number; unitPrice: number; buyerName: string; saleDate: string; notes: string }) => Promise<void> }) {
  const [grade, setGrade] = useState(grades[0]?.grade ?? UNSEGREGATED);
  const [q, setQ] = useState(''); const [price, setPrice] = useState(''); const [buyer, setBuyer] = useState('');
  const [date, setDate] = useState(todayDMY()); const [notes, setNotes] = useState('');
  const { busy, go } = useSubmit(() => onSubmit({ grade, quantity: num(q), unitPrice: num(price), buyerName: buyer, saleDate: dmyToIso(date, 'Sale date'), notes }));
  const avail = grades.find((g) => g.grade === grade)?.quantity ?? 0;
  const total = num(q) * num(price);
  return (
    <>
      <Chips label="Grade" value={grade} onChange={setGrade} options={grades.map((g) => ({ value: g.grade, label: `${g.grade} (${qty(g.quantity)})` }))} />
      <Field label={`Quantity (${unit}) — max ${qty(avail)}`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
      <Field label={`Price per ${unit} (₹) *`} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      {Number.isFinite(total) && total > 0 ? <Text style={{ marginBottom: 12, fontWeight: '700', color: colors.income }}>Total: {inr(total)}</Text> : null}
      <Field label="Buyer" value={buyer} onChangeText={setBuyer} />
      <Field label="Sale date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Record sale" loading={busy} onPress={go} />
    </>
  );
}
