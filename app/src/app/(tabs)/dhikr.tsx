import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Display, Text } from '@/components/text';
import { ArabicText, column, Page } from '@/components/ui';
import { COUNTS, DHIKR, dhikrById, dhikrFor, isFriday, OCCASIONS, type Dhikr, type Occasion } from '@/lib/content/dhikr';
import { tick } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { dayKey, deviceStore } from '@/lib/local-store';
import { fonts, radius, shadow, TAB_SPACE, useTheme } from '@/lib/theme';

// Where the count stands, kept on the device. A target of 0 means "no limit"; null is the dhikr's own count.
type Saved = { id: string; target: number | null; stage: number; count: number; sets: number; total: number; day: string; today: number };
const store = deviceStore<Saved>('khutbah.tasbih.v2', { id: 'salah', target: null, stage: 0, count: 0, sets: 0, total: 0, day: '', today: 0 });

const fmt = (n: number) => (n === Infinity ? '∞' : String(n));
const SIZE = 290;
const R = 126;

/** The count for a dhikr's current line: fixed in a sequence, else the reader's choice or its own. */
function targetOf(d: Dhikr, stage: number, chosen: number | null) {
  if (d.steps.length > 1) return d.steps[stage].n;
  return chosen === null ? d.steps[0].n : chosen === 0 ? Infinity : chosen;
}

export default function Tasbih() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ d?: string }>();
  const s = store.useValue();
  const [lib, setLib] = useState(false);
  const [why, setWhy] = useState(false);
  const [custom, setCustom] = useState(false);
  const [customText, setCustomText] = useState('');
  const opened = useRef(false);

  // A link from the heart check-in or the Friday list opens that dhikr, fresh.
  useEffect(() => {
    const id = params.d;
    if (opened.current || !id || !dhikrById(id)) return;
    opened.current = true;
    store.update((v) => (v.id === id ? v : { ...v, id, target: null, stage: 0, count: 0, sets: 0 }));
  }, [params.d]);

  const d = dhikrById(s.id) ?? DHIKR[0];
  const seq = d.steps.length > 1;
  const stage = Math.min(s.stage, d.steps.length - 1);
  const line = d.steps[stage];
  const target = targetOf(d, stage, s.target);
  const lap = target === Infinity ? 33 : Math.min(target, 33);
  const finished = target !== Infinity && s.count >= target && stage === d.steps.length - 1;
  const inLap = s.count === 0 ? 0 : s.count % lap === 0 ? lap : s.count % lap;
  const lapNo = Math.max(1, Math.ceil(s.count / lap));
  const laps = target === Infinity ? Infinity : Math.ceil(target / lap);
  const today = s.day === dayKey() ? s.today : 0;
  const ownCount = !COUNTS.includes(target);

  const pulse = useSharedValue(1);
  const glow = useSharedValue(0);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  const press = () => {
    pulse.value = withSequence(withTiming(0.965, { duration: 70 }), withSpring(1, { damping: 9, stiffness: 260 }));
    const v = store.get();
    const cur = dhikrById(v.id) ?? DHIKR[0];
    const last = cur.steps.length - 1;
    const at = Math.min(v.stage, last);
    // A finished set starts again from the first line.
    const done = at === last && v.count >= targetOf(cur, at, v.target);
    const st = done ? 0 : at;
    const tg = targetOf(cur, st, v.target);
    const count = (done ? 0 : v.count) + 1;
    const completes = tg !== Infinity && count >= tg;
    if (completes) glow.value = withSequence(withTiming(0.3, { duration: 180 }), withTiming(0, { duration: 900 }));
    tick(completes ? 'done' : count % 33 === 0 ? 'select' : 'soft');
    store.update((x) => {
      const day = dayKey();
      const base = { ...x, total: x.total + 1, day, today: (x.day === day ? x.today : 0) + 1 };
      if (completes && st < last) return { ...base, stage: st + 1, count: 0 };
      return { ...base, stage: st, count, sets: completes ? x.sets + 1 : x.sets };
    });
  };

  const choose = (id: string) => {
    store.update((v) => ({ ...v, id, target: null, stage: 0, count: 0, sets: 0 }));
    setLib(false);
    setWhy(false);
    setCustom(false);
    tick('select');
  };
  const setTarget = (n: number) => {
    store.update((v) => ({ ...v, target: n === Infinity ? 0 : n === d.steps[0].n ? null : n, stage: 0, count: 0, sets: 0 }));
    setCustom(false);
    tick('select');
  };
  const reset = () => store.update((v) => ({ ...v, stage: 0, count: 0, sets: 0 }));
  const submitCustom = () => (Number(customText) > 0 ? setTarget(Number(customText)) : setCustom(false));

  const arSize = line.ar.length > 120 ? 22 : line.ar.length > 60 ? 26 : 34;
  const friBanner = isFriday() && !d.occ.includes('friday');
  const kicker = d.when ?? OCCASIONS.find((o) => o.id === d.occ[0])?.label ?? '';

  return (
    <Page contentStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_SPACE, gap: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Change dhikr" onPress={() => setLib(true)} style={({ pressed }) => [styles.headCard, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.9 : 1 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: t.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 }}>{T(kicker).toUpperCase()}</Text>
          <Display style={{ color: t.text, fontSize: 22 }}>{d.name}</Display>
        </View>
        <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Change')}</Text>
        <Icon name="chevron" size={16} color={t.muted} />
      </Pressable>

      {friBanner && (
        <Animated.View entering={FadeInDown}>
          <Pressable accessibilityRole="button" onPress={() => choose('salawat-ummi')} style={[styles.banner, { backgroundColor: t.goldSoft, borderColor: t.gold }]}>
            <Text style={{ color: t.text, flex: 1, fontSize: 14, lineHeight: 20 }}>
              {T('It is Jumuʿah.')} <Text style={{ color: t.gold, fontWeight: '700' }}>{T('Send salawat on the Prophet ﷺ')}</Text>
            </Text>
            <Icon name="chevron" size={16} color={t.gold} />
          </Pressable>
        </Animated.View>
      )}

      {seq && (
        <View style={styles.bars}>
          {d.steps.map((x, i) => {
            const done = i < stage || (finished && i === stage);
            const name = x.tl.split(',')[0].split(' ').slice(0, 2).join(' ');
            return <View key={i} accessible accessibilityLabel={`${done ? 'Done: ' : i === stage ? 'Now: ' : ''}${name} ${x.n}`} style={[styles.bar, { backgroundColor: done || i === stage ? t.accent : t.border, opacity: i === stage && !done ? 0.75 : 1 }]} />;
          })}
        </View>
      )}

      <Animated.View key={`${d.id}-${stage}`} entering={FadeIn.duration(400)} style={{ gap: 6, alignItems: 'center' }}>
        <ArabicText size={arSize + 4} style={{ textAlign: 'center', color: t.text }}>{line.ar}</ArabicText>
        <Text style={{ color: t.text, fontWeight: '700', textAlign: 'center', fontSize: 15, lineHeight: 21 }}>{line.tl}</Text>
        <Text style={{ color: t.muted, textAlign: 'center', fontSize: 14, lineHeight: 20 }}>{line.en}</Text>
      </Animated.View>

      {seq ? null : (
        <View style={styles.counts} accessibilityLabel="How many times">
          {COUNTS.map((n) => {
            const on = !custom && target === n;
            return (
              <Pressable key={n} accessibilityRole="button" aria-pressed={on} accessibilityLabel={n === Infinity ? 'No limit' : `${n} times`} onPress={() => setTarget(n)} style={[styles.count, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : t.card }]}>
                <Text style={{ color: on ? t.accentText : t.text, fontWeight: '700' }}>{fmt(n)}</Text>
              </Pressable>
            );
          })}
          {custom ? (
            <TextInput
              autoFocus
              value={customText}
              onChangeText={(x) => setCustomText(x.replace(/\D/g, '').slice(0, 5))}
              onSubmitEditing={submitCustom}
              onBlur={submitCustom}
              keyboardType="number-pad"
              returnKeyType="done"
              placeholder={T('How many?')}
              placeholderTextColor={t.faint}
              accessibilityLabel="Your own count"
              style={[styles.count, styles.customInput, { borderColor: t.accent, color: t.text, fontFamily: fonts.bold }]}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              aria-pressed={ownCount}
              accessibilityLabel={ownCount ? `Your own count: ${target}` : 'Choose your own count'}
              onPress={() => {
                setCustomText(ownCount ? String(target) : '');
                setCustom(true);
              }}
              style={[styles.count, { borderColor: ownCount ? t.accent : t.border, backgroundColor: ownCount ? t.accent : t.card }]}>
              <Text style={{ color: ownCount ? t.accentText : t.text, fontWeight: '700' }}>{ownCount ? `${fmt(target)} ✎` : T('Your own')}</Text>
            </Pressable>
          )}
        </View>
      )}

      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={`Count ${line.tl}. ${s.count} of ${fmt(target)}`} style={styles.ringWrap}>
        <Animated.View style={[styles.glow, { backgroundColor: t.gold }, glowStyle]} />
        <Animated.View style={[styles.ring, ringStyle]}>
          <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={StyleSheet.absoluteFill}>
            <Beads lap={lap} filled={inLap} color={t.gold} empty={t.cardAlt} line={t.border} />
            <Path d={`M${SIZE / 2 - 7} 2 L${SIZE / 2 + 7} 2 L${SIZE / 2} 13 Z`} fill={t.gold} />
          </Svg>
          <Text style={{ color: t.text, fontFamily: fonts.medium, fontSize: s.count > 999 ? 60 : 84, lineHeight: 100, letterSpacing: -2, fontVariant: ['tabular-nums'] }}>{finished ? '✓' : String(s.count).padStart(2, '0')}</Text>
          <Text style={{ color: t.muted, fontWeight: '700', textAlign: 'center' }}>{finished ? T('Done. Tap to begin again') : target === Infinity ? T('No limit') : T('of {n}', { n: target })}</Text>
          {laps > 1 && !finished && <Text style={{ color: t.faint, fontSize: 12, marginTop: 4 }}>{laps === Infinity ? T('Round {n}', { n: lapNo }) : T('Round {n} of {m}', { n: lapNo, m: laps })}</Text>}
        </Animated.View>
      </Pressable>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
        <Stat label={T('Sets done')} value={s.sets} />
        <Stat label={T('Today')} value={today} />
        <Stat label={T('All time')} value={s.total} />
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Pressable onPress={() => setWhy(!why)} accessibilityRole="button" aria-expanded={why} style={[styles.pill, { borderColor: t.border }]}>
          <Icon name="info" size={16} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Why this dhikr')}</Text>
        </Pressable>
        <Pressable onPress={reset} accessibilityRole="button" style={[styles.pill, { borderColor: t.border }]}>
          <Icon name="reset" size={16} color={t.muted} />
          <Text style={{ color: t.muted, fontWeight: '700' }}>{T('Start again')}</Text>
        </Pressable>
      </View>

      {why && (
        <Animated.View entering={FadeInDown.duration(350)} style={[styles.why, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={{ color: t.text, fontSize: 16, lineHeight: 24, fontFamily: fonts.display }}>{d.virtue}</Text>
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>{d.src}</Text>
          {d.when && (
            <Text style={{ color: t.gold, fontSize: 13, fontWeight: '700' }}>
              {T('When')}: {d.when}
            </Text>
          )}
          <Text style={{ color: t.faint, fontSize: 11 }}>{T('Not yet reviewed by a scholar.')}</Text>
        </Animated.View>
      )}

      {seq && <Text style={{ color: t.muted, fontSize: 12, textAlign: 'center' }}>{T('Counts follow the sunnah: {c}', { c: d.steps.map((x) => x.n).join(' · ') })}</Text>}

      <Library visible={lib} current={d.id} onClose={() => setLib(false)} onChoose={choose} />
    </Page>
  );
}

/** The beads of one round, placed around the circle; the counted ones glow gold. */
function Beads({ lap, filled, color, empty, line }: { lap: number; filled: number; color: string; empty: string; line: string }) {
  const r = lap > 20 ? 7.5 : lap > 8 ? 9 : 10;
  return (
    <>
      {Array.from({ length: lap }, (_, i) => {
        const a = (i / lap) * Math.PI * 2 - Math.PI / 2;
        return <Circle key={i} cx={SIZE / 2 + R * Math.cos(a)} cy={SIZE / 2 + R * Math.sin(a)} r={i < filled ? r + 0.8 : r} fill={i < filled ? color : empty} stroke={i < filled ? 'none' : line} strokeWidth={1.2} />;
      })}
    </>
  );
}

function Library({ visible, current, onClose, onChoose }: { visible: boolean; current: string; onClose: () => void; onChoose: (id: string) => void }) {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const [occ, setOcc] = useState<Occasion>('now');
  const items = useMemo(() => {
    let last = '';
    return dhikrFor(occ).map((x) => {
      const head = x.why && x.why !== last ? x.why : '';
      if (x.why) last = x.why;
      return { ...x, head };
    });
  }, [occ]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}>
        <View style={[column, styles.libHead]}>
          <Display style={{ color: t.text, fontSize: 26, flex: 1 }}>{T('Choose a dhikr')}</Display>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={[styles.close, { backgroundColor: t.card, borderColor: t.border }]}>
            <Icon name="close" size={20} color={t.text} />
          </Pressable>
        </View>
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.occs}>
            {OCCASIONS.map((o) => (
              <Pressable key={o.id} accessibilityRole="tab" aria-selected={o.id === occ} onPress={() => setOcc(o.id)} style={[styles.occ, { borderColor: o.id === occ ? t.accent : t.border, backgroundColor: o.id === occ ? t.accent : t.card }]}>
                <Text style={{ color: o.id === occ ? t.accentText : t.text, fontWeight: '700', fontSize: 13 }}>{T(o.label)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <ScrollView contentContainerStyle={[column, { padding: 18, gap: 10, paddingBottom: insets.bottom + 40 }]}>
          {items.map(({ d, head }, i) => (
            <Animated.View key={`${occ}-${d.id}`} entering={FadeInDown.delay(Math.min(i, 8) * 40).duration(350)} style={{ gap: 8 }}>
              {head ? <Text style={{ color: t.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.1, marginTop: i ? 8 : 0 }}>{T(head).toUpperCase()}</Text> : null}
              <DhikrRow d={d} on={d.id === current} onPress={() => onChoose(d.id)} />
            </Animated.View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

function DhikrRow({ d, on, onPress }: { d: Dhikr; on: boolean; onPress: () => void }) {
  const t = useTheme();
  const counts = d.steps.map((x) => x.n).join(' · ');
  const ar = d.steps.map((x) => x.ar).join(' · ');
  return (
    <Pressable accessibilityRole="button" aria-selected={on} onPress={onPress} style={({ pressed }) => [styles.row, shadow, { backgroundColor: pressed ? t.cardAlt : t.card, borderColor: on ? t.accent : t.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, flex: 1 }}>{d.name}</Text>
        <View style={[styles.badge, { backgroundColor: t.goldSoft }]}>
          <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12 }}>×{counts}</Text>
        </View>
      </View>
      <ArabicText size={19} style={{ color: t.accent, lineHeight: 36 }}>{ar.length > 90 ? `${ar.slice(0, 90)}…` : ar}</ArabicText>
      <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={2}>{d.virtue}</Text>
      <Text style={{ color: t.faint, fontSize: 11 }} numberOfLines={1}>{d.src}</Text>
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ color: t.accent, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, padding: 14 },
  headCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 14 },
  bars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  bar: { width: 26, height: 4, borderRadius: 2 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999 },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stepPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '100%' },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  count: { minWidth: 52, minHeight: 42, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  customInput: { width: 120, textAlign: 'center', fontSize: 15 },
  ringWrap: { width: SIZE, height: SIZE, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginVertical: 6 },
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: SIZE + 24, height: SIZE + 24, borderRadius: (SIZE + 24) / 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, minHeight: 44 },
  why: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: 18, gap: 8 },
  libHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  occs: { gap: 8, paddingHorizontal: 18, paddingVertical: 8 },
  occ: { minHeight: 40, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, justifyContent: 'center' },
  row: { borderWidth: 1, borderRadius: radius.md, padding: 16, gap: 4 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
