import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Card, Chips, Empty, H, Muted, Row, Screen, Sheet, useLoad } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FirstTimeGuideCard, TourTarget } from '@/components/PageGuide';
import { NeedFarm } from '@/lib/ui-helpers';
import { CropForm } from '@/components/CropForm';
import { fmtDate } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function FarmTab() {
  const { repos, activeFarm } = useApp();
  const [archived, setArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const farmId = activeFarm?.id;
  const { data: crops, reload } = useLoad(async () => (farmId ? repos.crops.list(farmId, archived) : []), [repos, farmId, archived]);

  if (!activeFarm) return <Screen><NeedFarm /></Screen>;
  return (
    <Screen>
      <FirstTimeGuideCard page="farm" />
      <TourTarget id="farm-card">
        <Card>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{activeFarm.name}</Text>
          <Muted>{activeFarm.location}{activeFarm.totalArea ? ` · ${activeFarm.totalArea} ${activeFarm.areaUnit}` : ''}</Muted>
          <View style={{ marginTop: 10, flexDirection: 'row', gap: 8 }}>
            <Button small variant="outline" title="Manage farms" onPress={() => router.push('/farms')} />
          </View>
        </Card>
      </TourTarget>

      <H right={<TourTarget id="farm-add-crop"><Button small title="+ Add crop" onPress={() => setAdding(true)} /></TourTarget>}>Crops</H>
      <TourTarget id="farm-tabs">
        <Chips<'active' | 'archived'> value={archived ? 'archived' : 'active'} onChange={(v) => setArchived(v === 'archived')}
          options={[{ value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }]} />
      </TourTarget>

      {!crops || crops.length === 0 ? (
        <Card><Empty title={archived ? 'No archived crops' : 'No crops yet'} hint={archived ? undefined : 'Add a crop, then record harvests, grades and sales.'} /></Card>
      ) : crops.map((c, idx) => {
        const card = (
          <Card key={c.id} onPress={() => router.push({ pathname: '/crop/[id]', params: { id: c.id } })}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{c.name}{c.variety ? ` · ${c.variety}` : ''}</Text>
                <Muted>Planted {fmtDate(c.plantingDate)}{c.areaPlanted ? ` · ${c.areaPlanted} ${c.areaUnit}` : ''}</Muted>
              </View>
              <Badge text={c.cropType} tone={c.cropType === 'perennial' ? 'warn' : 'primary'} />
            </Row>
          </Card>
        );
        return idx === 0 ? <TourTarget key={c.id} id="farm-first-crop">{card}</TourTarget> : card;
      })}

      <Sheet visible={adding} title="Add crop" onClose={() => setAdding(false)}>
        <CropForm submitLabel="Save crop" onSubmit={async (v) => {
          await repos.crops.create(activeFarm.id, { ...v, areaUnit: activeFarm.areaUnit, expectedHarvestDate: v.expectedHarvestDate || null });
          setAdding(false); await reload();
        }} />
      </Sheet>
    </Screen>
  );
}
