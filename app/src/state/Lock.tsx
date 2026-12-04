import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import { Button, Field } from '@/ui';
import { useApp } from './AppContext';
import { colors, space } from '@/lib/theme';

/** SHA-256 with a fixed app salt. The PIN only gates the UI; data stays in the app's private storage. */
export const hashPin = (pin: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `farm360:${pin}`);

/** Shows a PIN / biometric screen on launch and when returning from background (if a PIN is set). */
export function LockGate({ children }: { children: React.ReactNode }) {
  const { repos, profile } = useApp();
  const [locked, setLocked] = useState(profile.pinSet);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const tryBiometric = useCallback(async () => {
    if (!profile.biometricLock || Platform.OS === 'web') return;
    const ok = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Farm360' });
    if (ok.success) setLocked(false);
  }, [profile.biometricLock]);

  useEffect(() => { if (locked) void tryBiometric(); }, [locked, tryBiometric]);

  useEffect(() => {
    if (!profile.pinSet) { setLocked(false); return; }
    const sub = AppState.addEventListener('change', (st) => { if (st === 'background') setLocked(true); });
    return () => sub.remove();
  }, [profile.pinSet]);

  if (!locked) return <>{children}</>;

  const submit = async () => {
    const stored = await repos.profile.getPinHash();
    if (stored && (await hashPin(pin)) === stored) { setPin(''); setError(''); setLocked(false); }
    else setError('Incorrect PIN');
  };

  return (
    <View style={s.wrap}>
      <Text style={s.title}>🌱 Farm360</Text>
      <Text style={s.sub}>Enter your PIN to continue</Text>
      <View style={{ width: '100%', maxWidth: 320 }}>
        <Field label="PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={6} error={error} onSubmitEditing={submit} />
        <Button title="Unlock" onPress={submit} disabled={pin.length < 4} />
        {profile.biometricLock ? <View style={{ marginTop: space.md }}><Button title="Use fingerprint / face" variant="ghost" onPress={tryBiometric} /></View> : null}
      </View>
    </View>
  );
}

export const Splash = () => (
  <View style={s.wrap}><Text style={s.title}>🌱 Farm360</Text><ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} /></View>
);

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: space.xl },
  title: { fontSize: 28, fontWeight: '800', color: colors.primaryDark },
  sub: { color: colors.muted, marginTop: 6, marginBottom: space.xl },
});
