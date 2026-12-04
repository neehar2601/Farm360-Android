import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chips, Field, Row } from '@/ui';
import { fail } from '@/lib/ui-helpers';

export function ItemForm({ categories, initial, submitLabel, onSubmit, onAddCategory }: {
  categories: { id: string; name: string }[]; initial?: { name: string; categoryId: string; unit: string; notes: string | null }; submitLabel: string;
  onSubmit: (v: { name: string; categoryId: string; unit: string; notes: string }) => Promise<void>; onAddCategory: (name: string) => Promise<string>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [catId, setCatId] = useState(initial?.categoryId ?? categories[0]?.id ?? '');
  const [unit, setUnit] = useState(initial?.unit ?? 'kg');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [newCat, setNewCat] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Field label="Item name *" value={name} onChangeText={setName} placeholder="e.g. Urea, Coffee seedlings" />
      <Chips label="Category" value={catId} onChange={setCatId} options={categories.map((c) => ({ value: c.id, label: c.name }))} />
      <Row style={{ gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label="Or create a category" value={newCat} onChangeText={setNewCat} /></View>
        <View style={{ marginBottom: 12 }}><Button small variant="outline" title="Add" disabled={!newCat.trim()} onPress={async () => { try { setCatId(await onAddCategory(newCat)); setNewCat(''); } catch (e) { fail(e); } }} /></View>
      </Row>
      <Field label="Unit *" value={unit} onChangeText={setUnit} placeholder="kg, litre, bag, piece" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title={submitLabel} loading={busy} onPress={async () => { setBusy(true); try { await onSubmit({ name, categoryId: catId, unit, notes }); } catch (e) { fail(e); } finally { setBusy(false); } }} />
    </>
  );
}
