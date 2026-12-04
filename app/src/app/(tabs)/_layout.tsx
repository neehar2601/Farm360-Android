import React from 'react';
import { Tabs, router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/lib/theme';
import { useApp } from '@/state/AppContext';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const tab = (name: string, title: string, icon: Icon) => (
  <Tabs.Screen
    name={name}
    options={{ title, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={icon} color={color as string} size={size} /> }}
  />
);

export default function TabsLayout() {
  const { activeFarm } = useApp();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.primary,
        headerRight: () => (
          <Pressable onPress={() => router.push('/farms')} style={{ marginRight: 14 }}>
            <Text style={{ color: '#fff', fontWeight: '600' }} numberOfLines={1}>🌾 {activeFarm?.name ?? 'Add farm'} ▾</Text>
          </Pressable>
        ),
      }}
    >
      {tab('index', 'Home', 'view-dashboard')}
      {tab('farm', 'Farm', 'sprout')}
      {tab('workers', 'Workers', 'account-hard-hat')}
      {tab('inventory', 'Stock', 'warehouse')}
      {tab('finance', 'Finance', 'cash-multiple')}
      {tab('more', 'More', 'dots-horizontal')}
    </Tabs>
  );
}
