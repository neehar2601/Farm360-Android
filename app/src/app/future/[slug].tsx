import React from 'react';
import { Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Badge, Card, Muted, Row, Screen } from '@/ui';
import { FUTURE_MODULES } from '@/lib/future';
import { colors } from '@/lib/theme';

export default function FutureModuleDemo() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const m = FUTURE_MODULES.find((x) => x.slug === slug);
  if (!m) return <Screen><Muted>Module not found.</Muted></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: m.title }} />
      <Card style={{ backgroundColor: colors.demoSoft, borderColor: colors.demo }}>
        <Badge text="DEMO · FUTURE SCOPE" tone="demo" />
        <Text style={{ fontSize: 20, fontWeight: '800', marginTop: 8, color: colors.text }}>{m.icon} {m.title}</Text>
        <Muted style={{ marginTop: 4 }}>{m.description}</Muted>
        <Muted style={{ marginTop: 8 }}>Everything below is sample data. Nothing is saved.</Muted>
      </Card>
      {m.sample.map((s) => (
        <Card key={s.title}>
          <Row>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>{s.title}</Text>
              <Muted>{s.subtitle}</Muted>
            </View>
            {s.value ? <Text style={{ fontWeight: '800', color: colors.text }}>{s.value}</Text> : null}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
