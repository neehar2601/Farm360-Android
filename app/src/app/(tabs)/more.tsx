import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { seedDemoFarm } from '@data';
import { Badge, Button, Card, H, Muted, Row, Screen } from '@/ui';
import { useApp } from '@/state/AppContext';
import { useGuide } from '@/components/PageGuide';
import { PAGE_GUIDES, type GuideId } from '@/lib/guides';
import { FUTURE_MODULES } from '@/lib/future';
import { fail, notify } from '@/lib/ui-helpers';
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
  const { repos, profile, farms, refresh } = useApp();
  const { openGuide, resetAllTips } = useGuide();
  const [seeding, setSeeding] = useState(false);

  const loadDemo = async () => {
    setSeeding(true);
    try {
      await seedDemoFarm(repos);
      await refresh();
      notify('Demo Farm Ready', 'Switched to "Demo Plantation (Sample)" with crops, workers, attendance, payroll, and stock. Switch back anytime under My Farms.');
      router.push('/');
    } catch (e) { fail(e, 'Could not load demo'); }
    finally { setSeeding(false); }
  };

  return (
    <Screen>
      <H>Account</H>
      <Item title="Farmer profile" sub={profile.name || 'Add your name and contact details'} onPress={() => router.push('/profile')} />
      <Item title="My farms" sub={`${farms.length} active farm${farms.length === 1 ? '' : 's'} · add, edit, archive`} onPress={() => router.push('/farms')} />
      <Item title="App lock" sub={profile.pinSet ? 'PIN enabled' : 'Protect the app with a PIN or fingerprint'} onPress={() => router.push('/security')} />

      <H>How to Use & Demo Farm</H>
      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
        <Text style={{ fontWeight: '800', fontSize: 15, color: colors.text }}>🌾 Try Demo Farm (Preloaded Sample Data)</Text>
        <Muted style={{ marginTop: 4, marginBottom: 10 }}>
          Loads a sample coffee & pepper plantation with harvests, sales, workers, attendance, settled payroll, and stock so you can explore every chart and ledger.
        </Muted>
        <Button small title="Load Demo Farm (1-Click)" loading={seeding} onPress={loadDemo} />
      </Card>

      <Card>
        <Text style={{ fontWeight: '700', fontSize: 15, color: colors.text, marginBottom: 6 }}>📖 Step-by-Step Feature Guides</Text>
        <Muted style={{ marginBottom: 10 }}>Tap any module below to see what it does, how to navigate, and how to make entries (or tap "? Guide" at the top-left of any screen).</Muted>
        <View style={{ gap: 8 }}>
          {(['dashboard', 'farm', 'workers', 'inventory', 'finance'] as GuideId[]).map((id) => {
            const g = PAGE_GUIDES[id];
            return (
              <Button key={id} small variant="outline" title={`${g.icon} ${g.name} — How to Use`} onPress={() => openGuide(id, false)} />
            );
          })}
          <Button
            small
            variant="ghost"
            title="🔄 Show First-Time Tips Again on All Tabs"
            onPress={async () => { await resetAllTips(); notify('Tips Reset', 'First-time guide banners will appear again as you visit each tab.'); }}
          />
        </View>
      </Card>

      <H>Future scope (demo)</H>
      <Muted style={{ marginBottom: 8 }}>These modules show sample data only and are not functional yet.</Muted>
      {FUTURE_MODULES.map((m) => (
        <Item key={m.slug} title={`${m.icon} ${m.title}`} sub={m.summary} badge="Demo" onPress={() => router.push({ pathname: '/future/[slug]', params: { slug: m.slug } })} />
      ))}

      <H>About</H>
      <Card>
        <Muted>Farm360 Standalone · all data is stored only on this device (SQLite). Cloud backup and sync are planned.</Muted>
      </Card>
    </Screen>
  );
}
