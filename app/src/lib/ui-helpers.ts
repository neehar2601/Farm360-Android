import { Alert } from 'react-native';
import { router } from 'expo-router';
import React from 'react';
import { Button, Empty } from '@/ui';

/** Shows an error alert for a failed action (validation errors come from the data layer). */
export const fail = (e: unknown, title = 'Could not save') =>
  Alert.alert(title, e instanceof Error ? e.message : String(e));

export const confirm = (title: string, message: string, okText: string, onOk: () => void, destructive = false) =>
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: okText, style: destructive ? 'destructive' : 'default', onPress: onOk },
  ]);

export const NeedFarm = () =>
  React.createElement(Empty, {
    title: 'Add your farm first',
    hint: 'Create a farm to start tracking crops, inventory and finances.',
    action: React.createElement(Button, { title: 'Add farm', onPress: () => router.push('/farms') }),
  });
