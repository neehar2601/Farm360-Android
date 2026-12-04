import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, space } from '@/lib/theme';

/* ───────────── Layout ───────────── */

export function Screen({ children, scroll = true, refreshKey }: { children: React.ReactNode; scroll?: boolean; refreshKey?: unknown }) {
  void refreshKey;
  const body = scroll ? (
    <ScrollView contentContainerStyle={s.screenContent} keyboardShouldPersistTaps="handled">{children}</ScrollView>
  ) : (
    <View style={s.screenContent}>{children}</View>
  );
  return <SafeAreaView edges={['left', 'right']} style={s.screen}>{body}</SafeAreaView>;
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const inner = <View style={[s.card, style]}>{children}</View>;
  return onPress ? <Pressable onPress={onPress} android_ripple={{ color: colors.border }}>{inner}</Pressable> : inner;
}

export const H = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <View style={s.hRow}><Text style={s.h}>{children}</Text>{right}</View>
);
export const Muted = ({ children, style }: { children: React.ReactNode; style?: any }) => <Text style={[s.muted, style]}>{children}</Text>;
export const Row = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.row, style]}>{children}</View>;

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyTitle}>{title}</Text>
      {hint ? <Muted style={{ textAlign: 'center' }}>{hint}</Muted> : null}
      {action}
    </View>
  );
}

export function Badge({ text, tone = 'primary' }: { text: string; tone?: 'primary' | 'warn' | 'danger' | 'demo' | 'muted' }) {
  const map = {
    primary: [colors.primarySoft, colors.primaryDark], warn: [colors.warnSoft, colors.warn],
    danger: [colors.dangerSoft, colors.danger], demo: [colors.demoSoft, colors.demo], muted: ['#eceff1', colors.muted],
  } as const;
  const [bg, fg] = map[tone];
  return <View style={[s.badge, { backgroundColor: bg }]}><Text style={[s.badgeText, { color: fg }]}>{text}</Text></View>;
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

/* ───────────── Controls ───────────── */

export function Button({ title, onPress, variant = 'primary', disabled, loading, small }: {
  title: string; onPress: () => void; variant?: 'primary' | 'outline' | 'danger' | 'ghost'; disabled?: boolean; loading?: boolean; small?: boolean;
}) {
  const bg = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? '#fff' : variant === 'ghost' ? colors.primary : colors.primary;
  return (
    <Pressable
      onPress={onPress} disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'outline' && { borderWidth: 1, borderColor: colors.primary },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, small && { fontSize: 13 }, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9aa79c" {...props} style={[s.input, props.multiline && { height: 80, textAlignVertical: 'top' }, error ? { borderColor: colors.danger } : null]} />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label?: string;
}) {
  return (
    <View style={{ marginBottom: space.md }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, on && s.chipOn]}>
              <Text style={[s.chipText, on && { color: '#fff' }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Bottom-sheet style modal for forms. */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.sheetHead}>
            <Text style={s.h}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12}><Text style={{ color: colors.muted, fontSize: 22 }}>✕</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ───────────── Charts ───────────── */

export function BarChart({ data, height = 120 }: {
  data: { label: string; a: number; b?: number }[]; height?: number;
}) {
  const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b ?? 0]));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: height + 22, gap: 6 }}>
      {data.map((d) => (
        <View key={d.label} style={{ flex: 1, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 2 }}>
            <View style={{ width: 10, height: Math.max(2, (d.a / max) * height), backgroundColor: colors.income, borderRadius: 3 }} />
            {d.b !== undefined ? <View style={{ width: 10, height: Math.max(2, (d.b / max) * height), backgroundColor: colors.expense, borderRadius: 3 }} /> : null}
          </View>
          <Text style={s.chartLabel}>{d.label.split(' ')[0]}</Text>
        </View>
      ))}
    </View>
  );
}

/* ───────────── Data loading ───────────── */

/** Runs `fn` on every screen focus; returns data, loading flag, error and a manual reload. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    try { setError(null); setData(await fn()); }
    catch (e: any) { setError(e?.message ?? 'Something went wrong'); }
    finally { setLoading(false); }
  }, deps);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return { data, error, loading, reload: load };
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { padding: space.lg, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.md, borderWidth: 1, borderColor: colors.border },
  hRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm, marginTop: space.xs },
  h: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { alignItems: 'center', padding: space.xl, gap: space.sm },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, borderWidth: 1, borderColor: colors.border },
  statLabel: { fontSize: 12, color: colors.muted, marginBottom: 4 },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  btn: { borderRadius: radius.md, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 },
  btnText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.text, backgroundColor: '#fff' },
  error: { color: colors.danger, fontSize: 12, marginTop: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', marginRight: 8 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: colors.text, fontWeight: '600' },
  sheetWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, maxHeight: '88%' },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md },
  chartLabel: { fontSize: 10, color: colors.muted, marginTop: 4 },
});
