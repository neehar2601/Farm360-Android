import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { PAGE_GUIDES, type GuideId } from '@/lib/guides';
import { Badge, Button, Card, H, Muted, Row } from '@/ui';
import { colors, radius, space } from '@/lib/theme';

const SEEN_KEY = 'farm360_seen_guides_v2';

interface Rect { x: number; y: number; width: number; height: number }
interface MeasurableNode {
  measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
}

interface GuideCtx {
  openGuideModal: (id: GuideId) => void;
  startTour: (id: GuideId, stepIndex?: number, navigateFirst?: boolean) => void;
  stopTour: () => void;
  isSeen: (id: GuideId) => boolean;
  markSeen: (id: GuideId) => void;
  resetAllTips: () => Promise<void>;
  registerTarget: (id: string, ref: MeasurableNode | null) => void;
}

const Ctx = createContext<GuideCtx | null>(null);
export const useGuide = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGuide must be used inside <GuideProvider>');
  return v;
};

/**
 * Wrap any live button, card, or section with <TourTarget id="..."> so the
 * interactive spotlight tour can measure its exact screen position and point to it.
 */
export function TourTarget({ id, children, style }: { id: string; children: React.ReactNode; style?: any }) {
  const { registerTarget } = useGuide();
  const ref = useRef<MeasurableNode | null>(null);
  useEffect(() => () => registerTarget(id, null), [id, registerTarget]);
  return (
    <View
      ref={(node) => {
        ref.current = node as unknown as MeasurableNode | null;
        registerTarget(id, ref.current);
      }}
      collapsable={false}
      style={style}
    >
      {children}
    </View>
  );
}

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  // Full guide modal state
  const [modalId, setModalId] = useState<GuideId | null>(null);

  // Live spotlight tour state
  const [tourId, setTourId] = useState<GuideId | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  const targetsRef = useRef<Map<string, MeasurableNode>>(new Map());

  const registerTarget = useCallback((id: string, ref: MeasurableNode | null) => {
    if (ref) targetsRef.current.set(id, ref);
    else targetsRef.current.delete(id);
  }, []);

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

  const openGuideModal = useCallback((id: GuideId) => {
    setTourId(null);
    setModalId(id);
    markSeen(id);
  }, [markSeen]);

  const startTour = useCallback((id: GuideId, stepIndex = 0, navigateFirst = false) => {
    setModalId(null);
    markSeen(id);
    if (navigateFirst) {
      router.push(PAGE_GUIDES[id].route as any);
      setTimeout(() => {
        setTourId(id);
        setStepIdx(stepIndex);
      }, 320);
    } else {
      setTourId(id);
      setStepIdx(stepIndex);
    }
  }, [markSeen]);

  const stopTour = useCallback(() => {
    setTourId(null);
    setRect(null);
  }, []);

  const resetAllTips = useCallback(async () => {
    setSeen({});
    await AsyncStorage.removeItem(SEEN_KEY).catch(() => { /* ignore */ });
  }, []);

  const isSeen = useCallback((id: GuideId) => !loaded || Boolean(seen[id]), [loaded, seen]);

  // Measure the active tour step's target element on screen
  const tourGuide = tourId ? PAGE_GUIDES[tourId] : null;
  const currentStep = tourGuide ? tourGuide.tourSteps[stepIdx] ?? null : null;

  useEffect(() => {
    if (!tourId || !currentStep) {
      setRect(null);
      return;
    }

    let cancelled = false;
    const measure = () => {
      const node =
        targetsRef.current.get(currentStep.target) ||
        (currentStep.fallbackTarget ? targetsRef.current.get(currentStep.fallbackTarget) : undefined);
      if (!node || typeof node.measureInWindow !== 'function') {
        if (!cancelled) setRect(null);
        return;
      }
      node.measureInWindow((x, y, width, height) => {
        if (cancelled) return;
        if (width > 0 && height > 0) setRect({ x, y, width, height });
        else setRect(null);
      });
    };

    const t1 = setTimeout(measure, 80);
    const t2 = setTimeout(measure, 300);
    return () => { cancelled = true; clearTimeout(t1); clearTimeout(t2); };
  }, [tourId, stepIdx, currentStep]);

  const modalGuide = modalId ? PAGE_GUIDES[modalId] : null;

  return (
    <Ctx.Provider value={{ openGuideModal, startTour, stopTour, isSeen, markSeen, resetAllTips, registerTarget }}>
      {children}

      {/* ── 1. FULL PAGE GUIDE MODAL (with clickable spotlight launchers) ── */}
      <Modal visible={modalGuide !== null} animationType="slide" transparent onRequestClose={() => setModalId(null)}>
        <View style={s.sheetBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setModalId(null)} />
          {modalGuide ? (
            <View style={s.sheet}>
              <Row style={{ marginBottom: space.md, alignItems: 'flex-start' }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Row style={{ justifyContent: 'flex-start', gap: 8 }}>
                    <Text style={{ fontSize: 22 }}>{modalGuide.icon}</Text>
                    <Text style={s.sheetTitle}>How to Use: {modalGuide.name}</Text>
                  </Row>
                  <Muted>Tap any item below or start the tour to highlight it on screen.</Muted>
                </View>
                <Pressable onPress={() => setModalId(null)} hitSlop={12}>
                  <Text style={{ fontSize: 22, color: colors.muted }}>✕</Text>
                </Pressable>
              </Row>

              <View style={{ marginBottom: space.md }}>
                <Button title="🎯 Start Interactive Spotlight Tour" onPress={() => startTour(modalGuide.id, 0)} />
              </View>

              <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
                <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
                  <Text style={s.secTitle}>📌 What This Page Does</Text>
                  <Text style={s.body}>{modalGuide.whatItDoes}</Text>
                </Card>

                <H>🧭 How to Navigate</H>
                <Card>
                  {modalGuide.howToNavigate.map((item, i) => (
                    <Pressable key={i} onPress={() => startTour(modalGuide.id, item.tourStepIndex)} style={[s.tapRow, i > 0 && s.tapRowBorder]}>
                      <Text style={[s.bullet, { flex: 1 }]}>• {item.text}</Text>
                      <Text style={s.showMe}>Show →</Text>
                    </Pressable>
                  ))}
                </Card>

                <H>✍️ How to Make Entries</H>
                <Card>
                  {modalGuide.howToMakeEntries.map((item, i) => (
                    <Pressable key={i} onPress={() => startTour(modalGuide.id, item.tourStepIndex)} style={[s.tapRow, i > 0 && s.tapRowBorder]}>
                      <Text style={[s.bullet, { flex: 1 }]}>{item.text}</Text>
                      <Text style={s.showMe}>Show →</Text>
                    </Pressable>
                  ))}
                </Card>

                <H>🧩 Buttons & Sections</H>
                <Card>
                  {modalGuide.components.map((c, i) => (
                    <Pressable key={c.name} onPress={() => startTour(modalGuide.id, c.tourStepIndex)} style={[s.tapRow, i > 0 && s.tapRowBorder]}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={{ fontWeight: '700', color: colors.text }}>{c.name}</Text>
                        <Muted style={{ marginTop: 2 }}>{c.desc}</Muted>
                      </View>
                      <Text style={s.showMe}>Show →</Text>
                    </Pressable>
                  ))}
                </Card>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* ── 2. LIVE SPOTLIGHT COACH-MARK OVERLAY (points directly at buttons/sections) ── */}
      <SpotlightOverlay
        visible={tourGuide !== null && currentStep !== null}
        guide={tourGuide}
        stepIdx={stepIdx}
        rect={rect}
        onPrev={() => setStepIdx((n) => Math.max(0, n - 1))}
        onNext={() => {
          if (!tourGuide) return;
          if (stepIdx >= tourGuide.tourSteps.length - 1) stopTour();
          else setStepIdx((n) => n + 1);
        }}
        onSkip={stopTour}
        onOpenFullGuide={() => { if (tourGuide) openGuideModal(tourGuide.id); }}
      />
    </Ctx.Provider>
  );
}

function SpotlightOverlay({
  visible, guide, stepIdx, rect, onPrev, onNext, onSkip, onOpenFullGuide,
}: {
  visible: boolean;
  guide: (typeof PAGE_GUIDES)[GuideId] | null;
  stepIdx: number;
  rect: Rect | null;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
  onOpenFullGuide: () => void;
}) {
  if (!visible || !guide) return null;
  const step = guide.tourSteps[stepIdx];
  if (!step) return null;

  const { width: winW, height: winH } = Dimensions.get('window');
  const pad = 6;

  const hole = rect
    ? {
        left: Math.max(4, rect.x - pad),
        top: Math.max(4, rect.y - pad),
        width: Math.min(winW - 8, rect.width + pad * 2),
        height: Math.min(winH - 8, rect.height + pad * 2),
      }
    : null;

  const holeRight = hole ? hole.left + hole.width : 0;
  const holeBottom = hole ? hole.top + hole.height : 0;

  // Position tooltip below the highlighted target if there's room, otherwise above it
  const cardWidth = Math.min(winW - 24, 380);
  const cardLeft = Math.max(12, Math.min(winW - cardWidth - 12, hole ? hole.left + hole.width / 2 - cardWidth / 2 : (winW - cardWidth) / 2));
  const showBelow = hole ? winH - holeBottom >= 240 || hole.top < 220 : true;
  const tooltipTop = hole
    ? showBelow
      ? Math.min(winH - 250, holeBottom + 14)
      : Math.max(40, hole.top - 240)
    : Math.max(80, (winH - 260) / 2);

  // Pointer arrow horizontal offset inside the tooltip card, aligned to the target's center
  const targetCenterX = hole ? hole.left + hole.width / 2 : winW / 2;
  const arrowLeft = Math.max(18, Math.min(cardWidth - 34, targetCenterX - cardLeft - 8));
  const isLast = stepIdx >= guide.tourSteps.length - 1;

  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onSkip}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {/* 4-panel dark mask punching a crystal-clear spotlight hole around the live UI element */}
        {hole ? (
          <>
            <Pressable onPress={onSkip} style={[s.mask, { top: 0, left: 0, right: 0, height: hole.top }]} />
            <Pressable onPress={onSkip} style={[s.mask, { top: holeBottom, left: 0, right: 0, bottom: 0 }]} />
            <Pressable onPress={onSkip} style={[s.mask, { top: hole.top, left: 0, width: hole.left, height: hole.height }]} />
            <Pressable onPress={onSkip} style={[s.mask, { top: hole.top, left: holeRight, right: 0, height: hole.height }]} />
            {/* Glowing emerald ring around the highlighted element */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: hole.left,
                top: hole.top,
                width: hole.width,
                height: hole.height,
                borderRadius: 12,
                borderWidth: 2.5,
                borderColor: '#34d399',
              }}
            />
          </>
        ) : (
          <Pressable onPress={onSkip} style={[s.mask, StyleSheet.absoluteFill]} />
        )}

        {/* Floating Tooltip Card with Pointer Arrow */}
        <View style={[s.tooltipWrap, { left: cardLeft, top: tooltipTop, width: cardWidth }]}>
          {hole && showBelow ? <View style={[s.arrowUp, { left: arrowLeft }]} /> : null}
          <View style={s.tooltipCard}>
            <Row style={{ marginBottom: 6 }}>
              <Badge text={step.category} tone="primary" />
              <Row style={{ gap: 10 }}>
                <Muted>Step {stepIdx + 1} / {guide.tourSteps.length}</Muted>
                <Pressable onPress={onSkip} hitSlop={10}>
                  <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 16 }}>✕</Text>
                </Pressable>
              </Row>
            </Row>

            <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 4 }}>{step.title}</Text>
            <Text style={{ fontSize: 13.5, color: colors.text, lineHeight: 19 }}>{step.content}</Text>

            <View style={s.tipBox}>
              <Text style={{ fontSize: 12, color: colors.primaryDark }}>💡 {step.tip}</Text>
            </View>

            <Row style={{ gap: 8, marginTop: 12 }}>
              <Pressable onPress={onOpenFullGuide} hitSlop={8}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>📖 Full Guide</Text>
              </Pressable>
              <Row style={{ gap: 8 }}>
                {stepIdx > 0 ? <Button small variant="outline" title="← Back" onPress={onPrev} /> : null}
                <Button small title={isLast ? 'Done ✓' : 'Next →'} onPress={onNext} />
              </Row>
            </Row>
          </View>
          {hole && !showBelow ? <View style={[s.arrowDown, { left: arrowLeft }]} /> : null}
        </View>
      </View>
    </Modal>
  );
}

/** Compact "? Guide" button in the top-left header of every tab. */
export function GuideHeaderButton({ page }: { page: GuideId }) {
  const { startTour } = useGuide();
  return (
    <Pressable
      onPress={() => startTour(page, 0)}
      style={{
        marginLeft: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>? Guide</Text>
    </Pressable>
  );
}

/** First-time visit helper prompt shown once per tab until dismissed. */
export function FirstTimeGuideCard({ page }: { page: GuideId }) {
  const { isSeen, markSeen, startTour, openGuideModal } = useGuide();
  if (isSeen(page)) return null;
  const g = PAGE_GUIDES[page];
  return (
    <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Badge text="FIRST TIME HERE?" tone="primary" />
          <Text style={{ fontWeight: '800', fontSize: 15, color: colors.text, marginTop: 6 }}>
            {g.icon} Quick Walkthrough: {g.name}
          </Text>
          <Muted style={{ marginTop: 3 }}>Want a quick spotlight tour showing what each button does?</Muted>
        </View>
        <Pressable onPress={() => markSeen(page)} hitSlop={10}>
          <Text style={{ color: colors.muted, fontSize: 18 }}>✕</Text>
        </Pressable>
      </Row>
      <Row style={{ gap: 8, marginTop: 10 }}>
        <View style={{ flex: 1 }}>
          <Button small title="🎯 Start Tour" onPress={() => startTour(page, 0)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button small variant="outline" title="📖 Page Guide" onPress={() => openGuideModal(page)} />
        </View>
      </Row>
    </Card>
  );
}

const s = StyleSheet.create({
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: colors.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: space.lg, maxHeight: '90%',
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.text, flexShrink: 1 },
  secTitle: { fontSize: 14, fontWeight: '800', color: colors.primaryDark, marginBottom: 4 },
  body: { fontSize: 14, color: colors.text, lineHeight: 20 },
  bullet: { fontSize: 13.5, color: colors.text, lineHeight: 19 },
  tapRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 8 },
  tapRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  showMe: { fontSize: 12, fontWeight: '700', color: colors.primary },
  mask: { position: 'absolute', backgroundColor: 'rgba(15, 23, 42, 0.72)' },
  tooltipWrap: { position: 'absolute' },
  tooltipCard: {
    backgroundColor: '#fff', borderRadius: radius.md, padding: 14,
    borderWidth: 1.5, borderColor: '#34d399',
    shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  tipBox: {
    marginTop: 8, padding: 8, borderRadius: radius.sm,
    backgroundColor: colors.primarySoft, borderLeftWidth: 3, borderLeftColor: colors.primary,
  },
  arrowUp: {
    position: 'absolute', top: -8, zIndex: 2,
    width: 0, height: 0,
    borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#34d399',
  },
  arrowDown: {
    position: 'absolute', bottom: -8, zIndex: 2,
    width: 0, height: 0,
    borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#34d399',
  },
});
