import { Alert, Platform, View } from 'react-native';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { seedDemoFarm } from '@data';
import { Button, Card, Empty } from '@/ui';
import { useApp } from '@/state/AppContext';
import { useGuide } from '@/components/PageGuide';

/** Shows an error alert for a failed action (works on both Android and browser). */
export const fail = (e: unknown, title = 'Could not save') => {
  const msg = e instanceof Error ? e.message : String(e);
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(`${title}\n\n${msg}`);
  else Alert.alert(title, msg);
};

export const notify = (title: string, message: string, onOk?: () => void) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n\n${message}`);
    onOk?.();
  } else {
    Alert.alert(title, message, [{ text: 'OK', onPress: onOk }]);
  }
};

export const confirm = (title: string, message: string, okText: string, onOk: () => void, destructive = false) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: okText, style: destructive ? 'destructive' : 'default', onPress: onOk },
  ]);
};

export function NeedFarm() {
  const { repos, refresh } = useApp();
  const { openGuide } = useGuide();
  const [busy, setBusy] = useState(false);

  const loadDemo = async () => {
    setBusy(true);
    try {
      await seedDemoFarm(repos);
      await refresh();
      notify('Demo Farm Ready', 'Loaded "Demo Plantation (Sample)" with crops, workers, attendance, payroll, and inventory so you can explore every screen.');
    } catch (e) {
      fail(e, 'Could not load demo');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Empty
        title="Welcome to Farm360 🌱"
        hint="Create your farm to start tracking crops, workers, inventory, and finances — or load a 1-click Demo Farm with realistic sample data."
        action={
          <View style={{ width: '100%', gap: 10, marginTop: 8 }}>
            <Button title="+ Add My Farm" onPress={() => router.push('/farms')} />
            <Button title="🌾 Try Demo Farm (Sample Data)" variant="outline" loading={busy} onPress={loadDemo} />
            <Button title="📖 How to Use Farm360" variant="ghost" onPress={() => openGuide('dashboard', false)} />
          </View>
        }
      />
    </Card>
  );
}
