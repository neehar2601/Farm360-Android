import React from 'react';
import { Tabs, router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/lib/theme';
import { useApp } from '@/state/AppContext';
import { GuideHeaderButton, TourTarget } from '@/components/PageGuide';
import type { GuideId } from '@/lib/guides';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const tab = (name: string, title: string, icon: Icon, guide: GuideId) => (
  <Tabs.Screen
    name={name}
    options={{
      title,
      headerLeft: () => <GuideHeaderButton page={guide} />,
      tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={icon} color={color as string} size={size} />,
    }}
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
          <TourTarget id="header-farm-switcher">
            <Pressable onPress={() => router.push('/farms')} style={{ marginRight: 14, paddingVertical: 4, paddingHorizontal: 6 }}>
              <Text style={{ color: '#fff', fontWeight: '600' }} numberOfLines={1}>🌾 {activeFarm?.name ?? 'Add farm'} ▾</Text>
            </Pressable>
          </TourTarget>
        ),
      }}
    >
      {tab('index', 'Home', 'view-dashboard', 'dashboard')}
      {tab('farm', 'Farm', 'sprout', 'farm')}
      {tab('workers', 'Workers', 'account-hard-hat', 'workers')}
      {tab('inventory', 'Stock', 'warehouse', 'inventory')}
      {tab('finance', 'Finance', 'cash-multiple', 'finance')}
      {tab('more', 'More', 'dots-horizontal', 'more')}
    </Tabs>
  );
}
