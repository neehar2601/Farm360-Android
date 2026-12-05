import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PAGE_GUIDES, type GuideId } from '@/lib/guides';
import { Badge, Button, Card, H, Muted, Row } from '@/ui';
import { colors, radius, space } from '@/lib/theme';

const SEEN_KEY = 'farm360_seen_guides_v1';

interface GuideCtx {
  openGuide: (id: GuideId, startTour?: boolean) => void;
  closeGuide: () => void;
  isSeen: (id: GuideId) => boolean;
  markSeen: (id: GuideId) => void;
  resetAllTips: () => Promise<void>;
}

const Ctx = createContext<GuideCtx | null>(null);
export const useGuide = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGuide must be used inside <GuideProvider>');
  return v;
};

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  const [activeId, setActiveId] = useState<GuideId | null>(null);
  const [tab, setTab] = useState<'guide' | 'tour'>('guide');
  const [step, setStep] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => { if (raw) setSeen(JSON.parse(raw)); })
      .catch(() => { /* ignore */ })
      .finally(() => setLoaded(true));
  }, []);

  const markSeen = useCallback((id: GuideId) => {
    setSeen((prev) => {
      if (prev[id]) return prev;
      const next = { ...prev, [id]: true };
      AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next)).catch(() => { /* ignore */ });
      return next;
    });
  }, []);

  const openGuide = useCallback((id: GuideId, startTour = false) => {
    setActiveId(id);
    setTab(startTour ? 'tour' : 'guide');
    setStep(0);
    markSeen(id);
  }, [markSeen]);

  const closeGuide = useCallback(() => setActiveId(null), []);

  const resetAllTips = useCallback(async () => {
    setSeen({});
    await AsyncStorage.removeItem(SEEN_KEY).catch(() => { /* ignore */ });
  }, []);

  const isSeen = useCallback((id: GuideId) => !loaded || Boolean(seen[id]), [loaded, seen]);
  const guide = activeId ? PAGE_GUIDES[activeId] : null;

  return (
    <Ctx.Provider value={{ openGuide, closeGuide, isSeen, markSeen, resetAllTips }}>
      {children}
      <Modal visible={guide !== null} animationType="slide" transparent onRequestClose={closeGuide}>
        <View style={s.backdrop}>
          <Pressable style={{ flex: 1 }} onPress={closeGuide} />
          {guide ? (
            <View style={s.modal}>
              <Row style={s.head}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Row style={{ justifyContent: 'flex-start', gap: 8 }}>
                    <Text style={{ fontSize: 22 }}>{guide.icon}</Text>
                    <Text style={s.title}>How to Use: {guide.name}</Text>
                  </Row>
                  <Muted>Everything you need to navigate and make entries here.</Muted>
                </View>
                <Pressable onPress={closeGuide} hitSlop={12}>
                  <Text style={{ fontSize: 22, color: colors.muted }}>✕</Text>
                </Pressable>
              </Row>

              <Row style={{ gap: 8, marginBottom: space.md }}>
                <View style={{ flex: 1 }}>
                  <Button small title="📖 Full Guide" variant={tab === 'guide' ? 'primary' : 'outline'} onPress={() => setTab('guide')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button small title="🎯 Step-by-Step Tour" variant={tab === 'tour' ? 'primary' : 'outline'} onPress={() => { setTab('tour'); setStep(0); }} />
                </View>
              </Row>

              {tab === 'guide' ? (
                <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
                  <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
                    <Text style={s.secTitle}>📌 What This Page Does</Text>
                    <Text style={s.body}>{guide.whatItDoes}</Text>
                  </Card>

                  <H>🧭 How to Navigate</H>
                  <Card>
                    {guide.howToNavigate.map((line, i) => (
                      <Text key={i} style={[s.bullet, i > 0 && { marginTop: 6 }]}>• {line}</Text>
                    ))}
                  </Card>

                  <H>✍️ Step-by-Step: How to Make Entries</H>
                  <Card>
                    {guide.howToMakeEntries.map((line, i) => (
                      <Text key={i} style={[s.bullet, i > 0 && { marginTop: 8 }]}>{line}</Text>
                    ))}
                  </Card>

                  <H>🧩 Components & Buttons</H>
                  <Card>
                    {guide.components.map((c, i) => (
                      <View key={c.name} style={i > 0 ? { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
                        <Text style={{ fontWeight: '700', color: colors.text }}>{c.name}</Text>
                        <Muted style={{ marginTop: 2 }}>{c.desc}</Muted>
                      </View>
                    ))}
                  </Card>

                  <Button title="Start Interactive Walkthrough →" onPress={() => { setTab('tour'); setStep(0); }} />
                </ScrollView>
              ) : (
                <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
                  {(() => {
                    const st = guide.tourSteps[step] ?? guide.tourSteps[0];
                    const last = step >= guide.tourSteps.length - 1;
                    return (
                      <>
                        <Row style={{ marginBottom: 10 }}>
                          <Badge text={st.category} tone="primary" />
                          <Muted>Step {step + 1} of {guide.tourSteps.length}</Muted>
                        </Row>
                        <Card style={{ borderColor: colors.primary, borderWidth: 1.5 }}>
                          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 8 }}>{st.title}</Text>
                          <Text style={s.body}>{st.content}</Text>
                          <View style={s.tipBox}>
                            <Text style={{ fontWeight: '700', color: colors.primaryDark, fontSize: 12 }}>💡 Pro Tip</Text>
                            <Text style={{ color: colors.text, fontSize: 13, marginTop: 2 }}>{st.tip}</Text>
                          </View>
                        </Card>
                        <Row style={{ gap: 8, marginTop: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Button variant="outline" title="← Back" disabled={step === 0} onPress={() => setStep((n) => Math.max(0, n - 1))} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button
                              title={last ? 'Got it! Done ✓' : 'Next Step →'}
                              onPress={() => (last ? closeGuide() : setStep((n) => n + 1))}
                            />
                          </View>
                        </Row>
                      </>
                    );
                  })()}
                </ScrollView>
              )}
            </View>
          ) : null}
        </View>
      </Modal>
    </Ctx.Provider>
  );
}

/** Compact header button to open the current tab's How-to-Use guide anytime. */
export function GuideHeaderButton({ page }: { page: GuideId }) {
  const { openGuide } = useGuide();
  return (
    <Pressable
      onPress={() => openGuide(page, false)}
      style={{
        marginLeft: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>? Guide</Text>
    </Pressable>
  );
}

/** First-time visit helper card shown once per tab until dismissed. */
export function FirstTimeGuideCard({ page }: { page: GuideId }) {
  const { isSeen, markSeen, openGuide } = useGuide();
  if (isSeen(page)) return null;
  const g = PAGE_GUIDES[page];
  return (
    <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Badge text="FIRST TIME HERE?" tone="primary" />
          <Text style={{ fontWeight: '800', fontSize: 15, color: colors.text, marginTop: 6 }}>
            {g.icon} Quick Guide: {g.name}
          </Text>
          <Muted style={{ marginTop: 3 }}>{g.whatItDoes}</Muted>
        </View>
        <Pressable onPress={() => markSeen(page)} hitSlop={10}>
          <Text style={{ color: colors.muted, fontSize: 18 }}>✕</Text>
        </Pressable>
      </Row>
      <Row style={{ gap: 8, marginTop: 10 }}>
        <View style={{ flex: 1 }}>
          <Button small title="🎯 Step-by-Step Tour" onPress={() => openGuide(page, true)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button small variant="outline" title="📖 How to Use" onPress={() => openGuide(page, false)} />
        </View>
      </Row>
    </Card>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  modal: {
    backgroundColor: colors.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: space.lg, maxHeight: '90%',
  },
  head: { marginBottom: space.md, alignItems: 'flex-start' },
  title: { fontSize: 17, fontWeight: '800', color: colors.text, flexShrink: 1 },
  secTitle: { fontSize: 14, fontWeight: '800', color: colors.primaryDark, marginBottom: 4 },
  body: { fontSize: 14, color: colors.text, lineHeight: 20 },
  bullet: { fontSize: 13.5, color: colors.text, lineHeight: 20 },
  tipBox: {
    marginTop: 12, padding: 10, borderRadius: radius.sm,
    backgroundColor: colors.primarySoft, borderLeftWidth: 3, borderLeftColor: colors.primary,
  },
});
