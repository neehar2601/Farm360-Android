import React, { useEffect, useState } from 'react';
import { Platform, Switch, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Button, Card, Field, H, Muted, Row, Screen } from '@/ui';
import { useApp } from '@/state/AppContext';
import { hashPin } from '@/state/Lock';
import { fail } from '@/lib/ui-helpers';
import { colors } from '@/lib/theme';

export default function Security() {
  const { repos, profile, refresh } = useApp();
  const [pin, setPin] = useState(''); const [pin2, setPin2] = useState(''); const [current, setCurrent] = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    (async () => setBioAvailable((await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync())))();
  }, []);

  const setNewPin = async () => {
    if (!/^\d{4,6}$/.test(pin)) return fail(new Error('PIN must be 4 to 6 digits'), 'Invalid PIN');
    if (pin !== pin2) return fail(new Error('PINs do not match'), 'Invalid PIN');
    if (profile.pinSet) {
      const stored = await repos.profile.getPinHash();
      if (stored !== (await hashPin(current))) return fail(new Error('Current PIN is incorrect'), 'Invalid PIN');
    }
    await repos.profile.setPinHash(await hashPin(pin));
    setPin(''); setPin2(''); setCurrent(''); await refresh();
  };
  const removePin = async () => {
    const stored = await repos.profile.getPinHash();
    if (stored !== (await hashPin(current))) return fail(new Error('Current PIN is incorrect'), 'Invalid PIN');
    await repos.profile.setPinHash(null); setCurrent(''); await refresh();
  };

  return (
    <Screen>
      <Card>
        <H>{profile.pinSet ? 'Change PIN' : 'Set a PIN'}</H>
        <Muted style={{ marginBottom: 12 }}>The app asks for the PIN on launch and when you return to it. If you forget the PIN, you will need to reinstall the app, which erases its data.</Muted>
        {profile.pinSet ? <Field label="Current PIN" value={current} onChangeText={setCurrent} keyboardType="number-pad" secureTextEntry maxLength={6} /> : null}
        <Field label="New PIN (4–6 digits)" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={6} />
        <Field label="Confirm PIN" value={pin2} onChangeText={setPin2} keyboardType="number-pad" secureTextEntry maxLength={6} />
        <Button title={profile.pinSet ? 'Update PIN' : 'Enable PIN'} onPress={() => setNewPin().catch((e) => fail(e))} />
        {profile.pinSet ? <View style={{ marginTop: 8 }}><Button title="Remove PIN" variant="danger" onPress={() => removePin().catch((e) => fail(e))} disabled={current.length < 4} /></View> : null}
      </Card>
      {profile.pinSet && bioAvailable ? (
        <Card>
          <Row>
            <Text style={{ color: colors.text, fontWeight: '600' }}>Unlock with fingerprint / face</Text>
            <Switch value={profile.biometricLock} onValueChange={async (v) => { await repos.profile.setBiometric(v); await refresh(); }} trackColor={{ true: colors.primary }} />
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}
