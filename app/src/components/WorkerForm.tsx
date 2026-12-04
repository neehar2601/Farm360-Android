import React, { useState } from 'react';
import { Text } from 'react-native';
import type { Worker } from '@data';
import { Button, Field, Muted } from '@/ui';
import { fail } from '@/lib/ui-helpers';
import { dmyToIso, fmtDate, num, todayDMY } from '@/lib/format';
import { colors } from '@/lib/theme';

export function WorkerForm({ initial, submitLabel, onSubmit }: {
  initial?: Worker;
  submitLabel: string;
  onSubmit: (v: {
    name: string; role: string; contact: string; perDaySalary: number;
    skills: string; location: string; effectiveFrom?: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [role, setRole] = useState(initial?.role ?? '');
  const [contact, setContact] = useState(initial?.contact ?? '');
  const [salary, setSalary] = useState(initial ? String(initial.perDaySalary) : '');
  const [effectiveFrom, setEffectiveFrom] = useState(todayDMY());
  const [skills, setSkills] = useState(initial?.skills ?? '');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [busy, setBusy] = useState(false);

  const wageChanged = Boolean(initial && salary.trim() !== '' && num(salary) !== initial.perDaySalary);

  return (
    <>
      <Field label="Worker name *" value={name} onChangeText={setName} placeholder="e.g. Ramesh K." />
      <Field label="Role" value={role} onChangeText={setRole} placeholder="e.g. Plucker, Supervisor" />
      <Field label="Phone" value={contact} onChangeText={setContact} keyboardType="phone-pad" placeholder="Optional" />
      <Field label="Daily wage (₹) *" value={salary} onChangeText={setSalary} keyboardType="decimal-pad" placeholder="e.g. 500" />
      {wageChanged ? (
        <>
          <Field
            label="Wage effective from (DD-MM-YYYY) *"
            value={effectiveFrom}
            onChangeText={setEffectiveFrom}
            placeholder="DD-MM-YYYY"
          />
          <Text style={{ fontSize: 12, color: colors.warn, marginBottom: 12 }}>
            Wage changes never re-price past settled days
            {initial?.settledThrough ? ` (locked through ${fmtDate(initial.settledThrough)})` : ''}.
          </Text>
        </>
      ) : null}
      <Field label="Skills" value={skills} onChangeText={setSkills} placeholder="e.g. Pruning, Spraying" />
      <Field label="Location / village" value={location} onChangeText={setLocation} />
      {initial ? <Muted style={{ marginBottom: 10 }}>All past attendance and payroll history is preserved.</Muted> : null}
      <Button
        title={submitLabel}
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            const effIso = wageChanged ? dmyToIso(effectiveFrom, 'Effective from date') : undefined;
            await onSubmit({ name, role, contact, perDaySalary: num(salary), skills, location, effectiveFrom: effIso });
          } catch (e) { fail(e); } finally { setBusy(false); }
        }}
      />
    </>
  );
}
