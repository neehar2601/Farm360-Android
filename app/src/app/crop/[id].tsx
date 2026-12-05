import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { UNSEGREGATED, type SegregationBatchInput, type StockBucket } from '@data';
import { Badge, Button, Card, Chips, Field, H, Muted, Row, Screen, Sheet, Stat, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { CropForm } from '@/components/CropForm';
import { confirm, fail } from '@/lib/ui-helpers';
import { dmyToIso, fmtDate, inr, num, qty, todayDMY } from '@/lib/format';
import { colors } from '@/lib/theme';

type Mode = null | 'harvest' | 'segregate' | 'sell' | 'edit';
const bucketKey = (b: { grade: string; unit: string }) => `${b.grade}\0${b.unit}`;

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

      <H>Stock by grade & unit</H>
      <Card>
        {d.stock.length === 0 ? <Muted>No stock. Record a harvest first.</Muted> : d.stock.map((s) => (
          <Row key={bucketKey(s)} style={{ paddingVertical: 5 }}>
            <Text style={{ color: colors.text }}>{s.grade}</Text>
            <Text style={{ fontWeight: '700' }}>{qty(s.quantity)} {s.unit}</Text>
          </Row>
        ))}
      </Card>

      <H>Sales</H>
      <Card>
        {d.sales.length === 0 ? <Muted>No sales yet.</Muted> : d.sales.map((x) => (
          <Row key={x.id} style={{ paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text }}>{qty(x.quantity)} {x.unit} · {x.grade} @ {inr(x.unitPrice)}/{x.unit}</Text>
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
          <H>Segregations & processing</H>
          <Card>
            {d.segregations.map((x, i) => {
              const converted = x.outputUnit !== x.unit || Math.abs(x.outputQuantity - x.quantity) > 0.00005;
              return (
                <View key={x.id} style={{ paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <Row>
                    <Text style={{ color: colors.text, flex: 1, paddingRight: 8 }}>
                      {converted
                        ? `${qty(x.quantity)} ${x.unit} (${x.sourceGrade}) → ${qty(x.outputQuantity)} ${x.outputUnit} (${x.targetGrade})`
                        : `${qty(x.quantity)} ${x.unit}: ${x.sourceGrade} → ${x.targetGrade}`}
                    </Text>
                    <Muted>{fmtDate(x.date)}</Muted>
                  </Row>
                  {x.notes ? <Muted>{x.notes}</Muted> : null}
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      <View style={{ gap: 8, marginTop: 8 }}>
        <Button title="Edit crop" variant="outline" onPress={() => setMode('edit')} />
        <Button title={crop.isArchived ? 'Unarchive crop' : 'Archive crop'} variant="outline" onPress={async () => { await repos.crops.setArchived(crop.id, !crop.isArchived); await reload(); }} />
        <Button title="Delete crop and all its records" variant="danger" onPress={() => confirm('Delete crop?', 'All harvests, grades and sales for this crop will be permanently deleted. Tagged inventory usage stays but becomes untagged.', 'Delete', async () => { await repos.crops.remove(crop.id); router.back(); }, true)} />
      </View>

      <Sheet visible={mode === 'harvest'} title="Record harvest" onClose={() => setMode(null)}>
        <HarvestForm defaultUnit={crop.harvestUnit} onSubmit={async (v) => { await repos.crops.addHarvest(crop.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'segregate'} title="Segregate / Process" onClose={() => setMode(null)}>
        <SegregateForm buckets={d.stock} onSubmit={async (v) => { await repos.crops.segregate(crop.id, v); await done(); }} />
      </Sheet>
      <Sheet visible={mode === 'sell'} title="Sell crop" onClose={() => setMode(null)}>
        <SellForm buckets={d.stock} onSubmit={async (v) => { await repos.crops.sell(crop.id, v); await done(); }} />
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

function HarvestForm({ defaultUnit, onSubmit }: { defaultUnit: string; onSubmit: (v: { quantity: number; unit: string; harvestDate: string; notes: string }) => Promise<void> }) {
  const [q, setQ] = useState(''); const [unit, setUnit] = useState(defaultUnit);
  const [date, setDate] = useState(todayDMY()); const [notes, setNotes] = useState('');
  const { busy, go } = useSubmit(() => onSubmit({ quantity: num(q), unit, harvestDate: dmyToIso(date, 'Harvest date'), notes }));
  return (
    <>
      <Field label={`Quantity (${unit || defaultUnit}) *`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
      <Field label="Unit *" value={unit} onChangeText={setUnit} placeholder="kg, pieces, bags…" />
      <Field label="Harvest date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Save harvest" loading={busy} onPress={go} />
    </>
  );
}

interface BatchDraft { targetGrade: string; quantity: string; outputQuantity: string; outputUnit: string }

/**
 * Unified Segregate / Process form: handles same-unit grade sorting,
 * same-unit drying/shrinkage (e.g. 400 kg -> 120 kg Dried Parchment),
 * and cross-unit conversion (e.g. 600 pieces -> 250 kg Dehusked) in one call.
 */
function SegregateForm({ buckets, onSubmit }: {
  buckets: StockBucket[];
  onSubmit: (v: { sourceGrade: string; sourceUnit: string; date: string; notes: string; batches: SegregationBatchInput[] }) => Promise<void>;
}) {
  const [srcKey, setSrcKey] = useState(buckets[0] ? bucketKey(buckets[0]) : `${UNSEGREGATED}\0kg`);
  const src = buckets.find((b) => bucketKey(b) === srcKey) ?? buckets[0];
  const [date, setDate] = useState(todayDMY());
  const [notes, setNotes] = useState('');
  const [batches, setBatches] = useState<BatchDraft[]>([{ targetGrade: '', quantity: '', outputQuantity: '', outputUnit: '' }]);

  const updateBatch = (idx: number, patch: Partial<BatchDraft>) =>
    setBatches((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));

  const { busy, go } = useSubmit(async () => {
    if (!src) throw new Error('No source stock available');
    const parsed: SegregationBatchInput[] = batches.map((b) => ({
      targetGrade: b.targetGrade,
      quantity: num(b.quantity),
      outputQuantity: b.outputQuantity.trim() ? num(b.outputQuantity) : null,
      outputUnit: b.outputUnit.trim() || null,
    }));
    await onSubmit({ sourceGrade: src.grade, sourceUnit: src.unit, date: dmyToIso(date, 'Date'), notes, batches: parsed });
  });

  return (
    <>
      <Muted style={{ marginBottom: 10 }}>
        Use this for grade sorting, drying/shrinkage (enter lower output qty), or dehusking/conversion (enter new output qty & unit).
      </Muted>
      <Chips
        label="Source stock bucket"
        value={srcKey}
        onChange={setSrcKey}
        options={buckets.map((b) => ({ value: bucketKey(b), label: `${b.grade} (${qty(b.quantity)} ${b.unit})` }))}
      />

      {batches.map((b, idx) => (
        <Card key={idx} style={{ backgroundColor: colors.bg }}>
          <Row style={{ marginBottom: 6 }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>Output batch #{idx + 1}</Text>
            {batches.length > 1 ? (
              <Pressable onPress={() => setBatches((prev) => prev.filter((_, i) => i !== idx))}>
                <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>Remove</Text>
              </Pressable>
            ) : null}
          </Row>
          <Field label="Target grade / processed form *" value={b.targetGrade} onChangeText={(v) => updateBatch(idx, { targetGrade: v })} placeholder="e.g. Grade A, Dehusked, Dried Parchment" />
          <Field label={`Input quantity (${src?.unit ?? ''}) — max ${qty(src?.quantity)}`} value={b.quantity} onChangeText={(v) => updateBatch(idx, { quantity: v })} keyboardType="decimal-pad" />
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field label="Output qty (if dried/converted)" value={b.outputQuantity} onChangeText={(v) => updateBatch(idx, { outputQuantity: v })} keyboardType="decimal-pad" placeholder="Same as input" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Output unit (if changed)" value={b.outputUnit} onChangeText={(v) => updateBatch(idx, { outputUnit: v })} placeholder={src?.unit ?? 'Same'} />
            </View>
          </Row>
        </Card>
      ))}

      <View style={{ marginBottom: 12 }}>
        <Button small variant="outline" title="+ Add another output batch" onPress={() => setBatches((prev) => [...prev, { targetGrade: '', quantity: '', outputQuantity: '', outputUnit: '' }])} />
      </View>

      <Field label="Date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="e.g. Dehusked 600 coconuts, Sun-dried batch" />
      <Button title="Save segregation / processing" loading={busy} onPress={go} />
    </>
  );
}

function SellForm({ buckets, onSubmit }: {
  buckets: StockBucket[];
  onSubmit: (v: { grade: string; unit: string; quantity: number; unitPrice: number; buyerName: string; saleDate: string; notes: string }) => Promise<void>;
}) {
  const [selKey, setSelKey] = useState(buckets[0] ? bucketKey(buckets[0]) : `${UNSEGREGATED}\0kg`);
  const sel = buckets.find((b) => bucketKey(b) === selKey) ?? buckets[0];
  const [q, setQ] = useState(''); const [price, setPrice] = useState(''); const [buyer, setBuyer] = useState('');
  const [date, setDate] = useState(todayDMY()); const [notes, setNotes] = useState('');
  const { busy, go } = useSubmit(async () => {
    if (!sel) throw new Error('No stock bucket available');
    await onSubmit({ grade: sel.grade, unit: sel.unit, quantity: num(q), unitPrice: num(price), buyerName: buyer, saleDate: dmyToIso(date, 'Sale date'), notes });
  });
  const total = num(q) * num(price);
  return (
    <>
      <Chips
        label="Stock bucket (unit locked to bucket)"
        value={selKey}
        onChange={setSelKey}
        options={buckets.map((b) => ({ value: bucketKey(b), label: `${b.grade} (${qty(b.quantity)} ${b.unit})` }))}
      />
      <Field label={`Quantity (${sel?.unit ?? ''}) — max ${qty(sel?.quantity)}`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
      <Field label={`Price per ${sel?.unit ?? 'unit'} (₹) *`} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      {Number.isFinite(total) && total > 0 ? <Text style={{ marginBottom: 12, fontWeight: '700', color: colors.income }}>Total: {inr(total)}</Text> : null}
      <Field label="Buyer" value={buyer} onChangeText={setBuyer} />
      <Field label="Sale date (DD-MM-YYYY) *" value={date} onChangeText={setDate} placeholder="DD-MM-YYYY" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Record sale" loading={busy} onPress={go} />
    </>
  );
}
