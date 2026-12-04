import React, { useState } from 'react';
import type { Crop, CropType } from '@data';
import { Button, Chips, Field } from '@/ui';
import { fail } from '@/lib/ui-helpers';
import { dmyToIso, isoToDMY, num, optionalDmyToIso, todayDMY } from '@/lib/format';

export function CropForm({ initial, onSubmit, submitLabel }: {
  initial?: Crop; submitLabel: string;
  onSubmit: (v: { name: string; variety: string; cropType: CropType; harvestUnit: string; areaPlanted: number | null; plantingDate: string; expectedHarvestDate: string | null; notes: string }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [variety, setVariety] = useState(initial?.variety ?? '');
  const [type, setType] = useState<CropType>(initial?.cropType ?? 'seasonal');
  const [unit, setUnit] = useState(initial?.harvestUnit ?? 'kg');
  const [area, setArea] = useState(initial?.areaPlanted != null ? String(initial.areaPlanted) : '');
  const [planted, setPlanted] = useState(initial ? isoToDMY(initial.plantingDate) : todayDMY());
  const [expected, setExpected] = useState(initial?.expectedHarvestDate ? isoToDMY(initial.expectedHarvestDate) : '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Field label="Crop name *" value={name} onChangeText={setName} placeholder="e.g. Coffee, Paddy" />
      <Field label="Variety" value={variety} onChangeText={setVariety} />
      <Chips<CropType> label="Crop type" value={type} onChange={setType} options={[{ value: 'seasonal', label: 'Seasonal' }, { value: 'perennial', label: 'Perennial' }]} />
      <Field label="Harvest unit" value={unit} onChangeText={setUnit} placeholder="kg, quintal, bags…" />
      <Field label="Area planted (farm's area unit)" value={area} onChangeText={setArea} keyboardType="decimal-pad" />
      <Field label="Planting date (DD-MM-YYYY) *" value={planted} onChangeText={setPlanted} placeholder="DD-MM-YYYY" />
      <Field label="Expected harvest date (DD-MM-YYYY)" value={expected} onChangeText={setExpected} placeholder="DD-MM-YYYY (optional)" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title={submitLabel} loading={busy} onPress={async () => {
        setBusy(true);
        try {
          const plantingDate = dmyToIso(planted, 'Planting date');
          const expectedHarvestDate = optionalDmyToIso(expected, 'Expected harvest date');
          await onSubmit({ name, variety, cropType: type, harvestUnit: unit, areaPlanted: area.trim() ? num(area) : null, plantingDate, expectedHarvestDate, notes });
        } catch (e) { fail(e); } finally { setBusy(false); }
      }} />
    </>
  );
}
