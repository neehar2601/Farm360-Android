import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Card, H, Muted, Row, Screen } from '@/ui';
import { useApp } from '@/state/AppContext';
import { TourTarget, useGuide } from '@/components/PageGuide';
import { PAGE_GUIDES, type GuideId } from '@/lib/guides';
import { FUTURE_MODULES } from '@/lib/future';
import { notify } from '@/lib/ui-helpers';
import { colors } from '@/lib/theme';

const Item = ({ title, sub, onPress, badge }: { title: string; sub: string; onPress: () => void; badge?: string }) => (
  <Card onPress={onPress}>
    <Row>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{title}</Text>
        <Muted>{sub}</Muted>
      </View>
      {badge ? <Badge text={badge} tone="demo" /> : <Text style={{ color: colors.muted, fontSize: 18 }}>›</Text>}
    </Row>
  </Card>
);

export default function More() {
  const { profile, farms } = useApp();
  const { startTour, resetAllTips } = useGuide();

  return (
    <Screen>
      <H>Account</H>
      <TourTarget id="more-account">
        <Item title="Farmer profile" sub={profile.name || 'Add your name and contact details'} onPress={() => router.push('/profile')} />
        <Item title="My farms" sub={`${farms.length} active farm${farms.length === 1 ? '' : 's'} · add, edit, archive`} onPress={() => router.push('/farms')} />
        <Item title="App lock" sub={profile.pinSet ? 'PIN enabled' : 'Protect the app with a PIN or fingerprint'} onPress={() => router.push('/security')} />
      </TourTarget>

      <H>Interactive Guides (How to Use)</H>
      <TourTarget id="more-guides">
        <Card>
          <Muted style={{ marginBottom: 10 }}>
            Tap any screen below to jump there and highlight each button & section with step-by-step tooltips (or tap "? Guide" in the top-left header of any screen).
          </Muted>
          <View style={{ gap: 8 }}>
            {(['dashboard', 'farm', 'workers', 'inventory', 'finance'] as GuideId[]).map((id) => {
              const g = PAGE_GUIDES[id];
              return (
                <Button key={id} small variant="outline" title={`🎯 ${g.icon} ${g.name} Tour`} onPress={() => startTour(id, 0, true)} />
              );
            })}
            <Button
              small
              variant="ghost"
              title="🔄 Show First-Time Tips Again on All Tabs"
              onPress={async () => { await resetAllTips(); notify('Tips Reset', 'First-time walkthrough prompts will appear again as you visit each tab.'); }}
            />
          </View>
        </Card>
      </TourTarget>

      <H>Future scope (demo)</H>
      <Muted style={{ marginBottom: 8 }}>These modules show sample data only and are not functional yet.</Muted>
      <TourTarget id="more-future">
        {FUTURE_MODULES.map((m) => (
          <Item key={m.slug} title={`${m.icon} ${m.title}`} sub={m.summary} badge="Demo" onPress={() => router.push({ pathname: '/future/[slug]', params: { slug: m.slug } })} />
        ))}
      </TourTarget>

      <H>About</H>
      <Card>
        <Muted>Farm360 Standalone · all data is stored only on this device (SQLite). Cloud backup and sync are planned.</Muted>
      </Card>
    </Screen>
  );
}
