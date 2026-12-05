import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '@/state/AppContext';
import { LockGate, Splash } from '@/state/Lock';
import { GuideProvider } from '@/components/PageGuide';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppProvider
        fallback={<Splash />}
        onError={(msg) => (
          <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
            <Text style={{ fontWeight: '700', fontSize: 18, color: colors.danger }}>Database failed to start</Text>
            <Text style={{ marginTop: 8 }}>{msg}</Text>
          </View>
        )}
      >
        <LockGate>
          <GuideProvider>
            <Stack screenOptions={{ headerStyle: { backgroundColor: colors.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="farms" options={{ title: 'My Farms' }} />
              <Stack.Screen name="profile" options={{ title: 'Farmer Profile' }} />
              <Stack.Screen name="security" options={{ title: 'App Lock' }} />
              <Stack.Screen name="crop/[id]" options={{ title: 'Crop' }} />
              <Stack.Screen name="worker/[id]" options={{ title: 'Worker' }} />
              <Stack.Screen name="inventory/[id]" options={{ title: 'Inventory Item' }} />
              <Stack.Screen name="future/[slug]" options={{ title: 'Coming soon' }} />
            </Stack>
          </GuideProvider>
        </LockGate>
      </AppProvider>
    </SafeAreaProvider>
  );
}
