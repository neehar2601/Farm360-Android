import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, H, Muted, Row, Screen } from '@/ui';
import { useApp } from '@/state/AppContext';
import { FUTURE_MODULES } from '@/lib/future';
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
  return (
    <Screen>
      <H>Account</H>
      <Item title="Farmer profile" sub={profile.name || 'Add your name and contact details'} onPress={() => router.push('/profile')} />
      <Item title="My farms" sub={`${farms.length} active farm${farms.length === 1 ? '' : 's'} · add, edit, archive`} onPress={() => router.push('/farms')} />
      <Item title="App lock" sub={profile.pinSet ? 'PIN enabled' : 'Protect the app with a PIN or fingerprint'} onPress={() => router.push('/security')} />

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
