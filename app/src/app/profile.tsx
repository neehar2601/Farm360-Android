import React, { useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Field, Muted, Screen } from '@/ui';
import { useApp } from '@/state/AppContext';
import { fail } from '@/lib/ui-helpers';

export default function Profile() {
  const { repos, profile, refresh } = useApp();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [email, setEmail] = useState(profile.email ?? '');
  const [village, setVillage] = useState(profile.village ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return fail(new Error('Enter a valid email address'));
    if (phone.trim() && !/^[0-9+\-\s]{7,15}$/.test(phone.trim())) return fail(new Error('Enter a valid phone number'));
    setBusy(true);
    try {
      await repos.profile.update({ name, phone: phone.trim() || null, email: email.trim() || null, village: village.trim() || null });
      await refresh();
      Alert.alert('Saved', 'Profile updated.', [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <Card>
        <Muted style={{ marginBottom: 12 }}>This profile is stored only on this device. There is no login in the standalone version.</Muted>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <Field label="Village / town" value={village} onChangeText={setVillage} />
        <Button title="Save profile" loading={busy} onPress={save} />
      </Card>
    </Screen>
  );
}
