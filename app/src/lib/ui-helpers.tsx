import { Alert, Platform, View } from 'react-native';
import { router } from 'expo-router';
import React from 'react';
import { Button, Card, Empty } from '@/ui';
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
  const { startTour } = useGuide();
  return (
    <Card>
      <Empty
        title="Add your farm first"
        hint="Create a farm to start tracking crops, workers, inventory, and finances."
        action={
          <View style={{ width: '100%', gap: 10, marginTop: 8 }}>
            <Button title="+ Add My Farm" onPress={() => router.push('/farms')} />
            <Button title="🎯 Start Interactive Guide" variant="outline" onPress={() => startTour('dashboard', 0)} />
          </View>
        }
      />
    </Card>
  );
}
