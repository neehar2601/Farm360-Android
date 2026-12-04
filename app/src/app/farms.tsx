import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { Farm, AreaUnit } from '@data';
import { Badge, Button, Card, Chips, Empty, Field, H, Muted, Row, Screen, Sheet, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { confirm, fail } from '@/lib/ui-helpers';
import { num } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function Farms() {
  const { repos, profile, refresh, setActiveFarm } = useApp();
  const [editing, setEditing] = useState<Farm | 'new' | null>(null);
  const { data: all, reload } = useLoad(() => repos.farms.list(true), [repos, profile.activeFarmId]);
  const after = async () => { setEditing(null); await refresh(); await reload(); };
  const active = (all ?? []).filter((f) => f.isActive);
  const archived = (all ?? []).filter((f) => !f.isActive);

  return (
    <Screen>
      <H right={<Button small title="+ Add farm" onPress={() => setEditing('new')} />}>Active farms</H>
      {active.length === 0 ? <Card><Empty title="No farms yet" hint="Add your first farm to get started." /></Card> : active.map((f) => (
        <Card key={f.id}>
          <Row>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{f.name}</Text>
              <Muted>{f.location}{f.totalArea ? ` · ${f.totalArea} ${f.areaUnit}` : ''}</Muted>
            </View>
            {profile.activeFarmId === f.id ? <Badge text="Selected" /> : null}
          </Row>
          <Row style={{ gap: 8, marginTop: 10, justifyContent: 'flex-start' }}>
            {profile.activeFarmId !== f.id ? <Button small title="Select" onPress={async () => { await setActiveFarm(f.id); await reload(); }} /> : null}
            <Button small variant="outline" title="Edit" onPress={() => setEditing(f)} />
            <Button small variant="ghost" title="Archive" onPress={() => confirm('Archive farm?', 'Archived farms are hidden and cannot be edited, but their records are kept. You can restore it later.', 'Archive', async () => { await repos.farms.archive(f.id); await after(); }, true)} />
          </Row>
        </Card>
      ))}

      {archived.length > 0 ? (
        <>
          <H>Archived</H>
          {archived.map((f) => (
            <Card key={f.id}>
              <Row>
                <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '600' }}>{f.name}</Text><Muted>{f.location}</Muted></View>
                <Button small variant="outline" title="Restore" onPress={async () => { await repos.farms.restore(f.id); await after(); }} />
              </Row>
            </Card>
          ))}
        </>
      ) : null}

      <Sheet visible={editing !== null} title={editing === 'new' ? 'Add farm' : 'Edit farm'} onClose={() => setEditing(null)}>
        {editing !== null ? (
          <FarmForm initial={editing === 'new' ? undefined : editing} onSubmit={async (v) => {
            if (editing === 'new') await repos.farms.create(v); else await repos.farms.update(editing.id, v);
            await after();
          }} />
        ) : null}
      </Sheet>
    </Screen>
  );
}

function FarmForm({ initial, onSubmit }: { initial?: Farm; onSubmit: (v: { name: string; location: string; totalArea: number | null; areaUnit: AreaUnit }) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [loc, setLoc] = useState(initial?.location ?? '');
  const [area, setArea] = useState(initial?.totalArea != null ? String(initial.totalArea) : '');
  const [unit, setUnit] = useState<AreaUnit>(initial?.areaUnit ?? 'acres');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Field label="Farm name *" value={name} onChangeText={setName} />
      <Field label="Location *" value={loc} onChangeText={setLoc} placeholder="Village, district" />
      <Field label="Total area" value={area} onChangeText={setArea} keyboardType="decimal-pad" />
      <Chips<AreaUnit> label="Area unit" value={unit} onChange={setUnit} options={[{ value: 'acres', label: 'Acres' }, { value: 'hectares', label: 'Hectares' }]} />
      <Button title="Save farm" loading={busy} onPress={async () => {
        setBusy(true);
        try { await onSubmit({ name, location: loc, totalArea: area.trim() ? num(area) : null, areaUnit: unit }); }
        catch (e) { fail(e); } finally { setBusy(false); }
      }} />
    </>
  );
}
