import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Sky } from '@/components/sky';
import { Display, Text } from '@/components/text';
import { column } from '@/components/ui';
import { AFTER, cardsFor, FAMILIES, FAMILY_ORDER, HELPLINE, INTRO, moodBySlug, MOODS, STRENGTHS, type CardKind, type Mood, type Strength } from '@/lib/content/heart';
import { tick } from '@/lib/haptics';
import { addJournal, logFeeling } from '@/lib/heart-log';
import { fonts } from '@/lib/theme';

// Colours on the night sky, the same in light and dark mode.
const INK = '#F5EFE3';
const SOFT = 'rgba(245,239,227,0.72)';
const FAINT = 'rgba(245,239,227,0.5)';
const GOLD = '#E8C97E';
const GLASS = 'rgba(255,255,255,0.08)';
const EDGE = 'rgba(255,255,255,0.16)';
const NEUTRAL: [string, string, string] = ['#141821', '#2A3442', '#7C8A96'];

type Step = { kind: 'pick' } | { kind: 'strength'; mood: Mood } | { kind: 'moment'; mood: Mood; strength: Strength };

export default function Heart() {
  const params = useLocalSearchParams<{ mood?: string }>();
  const insets = useSafeAreaInsets();
  const first = moodBySlug(params.mood);
  const [step, setStep] = useState<Step>(first ? { kind: 'strength', mood: first } : { kind: 'pick' });
  const scroll = useRef<ScrollView>(null);

  const sky = step.kind === 'pick' ? NEUTRAL : FAMILIES[step.mood.family].sky;
  const go = (s: Step) => {
    setStep(s);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: sky[0] }}>
      <Stack.Screen options={{ headerShown: false, title: 'How is your heart?' }} />
      <Sky colors={sky} />
      <ScrollView ref={scroll} contentContainerStyle={[column, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 48, paddingHorizontal: 20 }]}>
        <View style={styles.top}>
          {step.kind !== 'pick' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Choose another feeling" hitSlop={10} onPress={() => go({ kind: 'pick' })} style={styles.round}>
              <Icon name="back" size={20} color={INK} />
            </Pressable>
          ) : (
            <View style={{ width: 44 }} />
          )}
          <Text style={{ color: FAINT, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 }}>A MOMENT FOR YOU</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={close} style={styles.round}>
            <Icon name="close" size={20} color={INK} />
          </Pressable>
        </View>

        {step.kind === 'pick' && <Pick onPick={(mood) => go({ kind: 'strength', mood })} />}
        {step.kind === 'strength' && <StrengthStep mood={step.mood} onPick={(strength) => go({ kind: 'moment', mood: step.mood, strength })} />}
        {step.kind === 'moment' && <Moment key={`${step.mood.slug}-${step.strength}`} mood={step.mood} strength={step.strength} />}
      </ScrollView>
    </View>
  );
}

function Pick({ onPick }: { onPick: (m: Mood) => void }) {
  return (
    <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 22 }}>
      <View style={{ gap: 8 }}>
        <Display style={{ color: INK, fontSize: 34, lineHeight: 42 }}>How is your heart today?</Display>
        <Text style={{ color: SOFT, fontSize: 15, lineHeight: 22 }}>Name the feeling. Naming it is the first step to easing it.</Text>
      </View>
      {FAMILY_ORDER.map((f, i) => (
        <Animated.View key={f} entering={FadeInDown.delay(120 + i * 90).duration(500)} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.dot, { backgroundColor: FAMILIES[f].sky[2] }]} />
            <Text style={{ color: SOFT, fontWeight: '700', fontSize: 13, letterSpacing: 1 }}>{FAMILIES[f].name.toUpperCase()}</Text>
          </View>
          <View style={styles.wrap}>
            {MOODS.filter((m) => m.family === f).map((m) => (
              <Pressable
                key={m.slug}
                accessibilityRole="button"
                onPress={() => {
                  tick('select');
                  onPick(m);
                }}
                style={({ pressed }) => [styles.chip, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
                <Text style={{ color: INK, fontWeight: '700', fontSize: 15 }}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ))}
      <Text style={{ color: FAINT, fontSize: 12, lineHeight: 18 }}>What you choose stays on this phone.</Text>
    </Animated.View>
  );
}

function StrengthStep({ mood, onPick }: { mood: Mood; onPick: (s: Strength) => void }) {
  return (
    <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Text style={{ color: GOLD, fontWeight: '700', fontSize: 14 }}>{mood.label}</Text>
        <Display style={{ color: INK, fontSize: 32, lineHeight: 40 }}>How strong is it?</Display>
      </View>
      {STRENGTHS.map((s, i) => (
        <Animated.View key={s.value} entering={FadeInDown.delay(100 + i * 90).duration(450)}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tick('select');
              onPick(s.value);
            }}
            style={({ pressed }) => [styles.option, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
            <View style={styles.bars}>
              {[1, 2, 3].map((b) => (
                <View key={b} style={[styles.bar, { height: 6 + b * 6, backgroundColor: b <= s.value ? GOLD : EDGE }]} />
              ))}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: INK, fontWeight: '700', fontSize: 17 }}>{s.label}</Text>
              <Text style={{ color: SOFT, fontSize: 13 }}>{s.sub}</Text>
            </View>
            <Icon name="chevron" size={18} color={FAINT} />
          </Pressable>
        </Animated.View>
      ))}
      <Pressable accessibilityRole="button" onPress={() => onPick(2)} style={{ alignSelf: 'center', padding: 10 }}>
        <Text style={{ color: SOFT, fontWeight: '700' }}>Skip</Text>
      </Pressable>
    </Animated.View>
  );
}

function Moment({ mood, strength }: { mood: Mood; strength: Strength }) {
  const words = mood.verse.ar.split(' ');
  const WORD = 320;
  const after = 500 + words.length * WORD;
  const cards = cardsFor(mood, strength);
  const [feel, setFeel] = useState<keyof typeof AFTER | null>(null);

  useEffect(() => {
    logFeeling(mood.slug, mood.family);
    tick('soft');
  }, [mood]);

  return (
    <View style={{ gap: 16 }}>
      <Animated.View entering={FadeIn.duration(500)} style={{ gap: 6 }}>
        <Text style={{ color: GOLD, fontWeight: '700', fontSize: 14 }}>{mood.title}</Text>
        {INTRO[strength] ? <Text style={{ color: SOFT, fontSize: 15, lineHeight: 22 }}>{INTRO[strength]}</Text> : null}
      </Animated.View>

      <View style={[styles.card, { paddingVertical: 24 }]}>
        <View style={styles.verse} accessible accessibilityLabel={`${mood.verse.ar}. ${mood.verse.en}`}>
          {words.map((w, i) => (
            <Animated.Text key={i} entering={FadeInDown.delay(400 + i * WORD).duration(600)} style={styles.word}>
              {w}
            </Animated.Text>
          ))}
        </View>
        <Animated.View entering={FadeIn.delay(after).duration(700)} style={{ gap: 8, marginTop: 10 }}>
          <Text style={{ color: INK, fontSize: 17, lineHeight: 26, textAlign: 'center' }}>{mood.verse.en}</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              const [s, a] = mood.verse.key.split(':');
              router.push({ pathname: '/quran/[n]', params: { n: s, ayah: a } });
            }}
            style={{ alignSelf: 'center', padding: 4 }}>
            <Text style={{ color: GOLD, fontWeight: '700', fontSize: 13 }}>{mood.verse.ref} · Read in the Qur’an →</Text>
          </Pressable>
        </Animated.View>
      </View>

      {cards.map((c, i) => (
        <Animated.View key={c} entering={FadeInDown.delay(after + 200 + i * 140).duration(550)}>
          <MomentCard kind={c} mood={mood} />
        </Animated.View>
      ))}

      <Animated.View entering={FadeInDown.delay(after + 300 + cards.length * 140).duration(550)} style={[styles.card, { gap: 12 }]}>
        <Kicker>How do you feel now?</Kicker>
        <View style={styles.wrap}>
          {(['lighter', 'same', 'heavier'] as const).map((f) => (
            <Pressable
              key={f}
              accessibilityRole="button"
              aria-pressed={feel === f}
              onPress={() => {
                setFeel(f);
                tick(f === 'lighter' ? 'done' : 'select');
              }}
              style={[styles.chip, feel === f && { backgroundColor: INK, borderColor: INK }]}>
              <Text style={{ color: feel === f ? '#1B1F27' : INK, fontWeight: '700' }}>{f === 'lighter' ? 'Lighter' : f === 'same' ? 'The same' : 'Heavier'}</Text>
            </Pressable>
          ))}
        </View>
        {feel && (
          <Animated.Text key={feel} entering={FadeIn.duration(500)} aria-live="polite" style={{ color: INK, fontSize: 15, lineHeight: 22 }}>
            {AFTER[feel]}
          </Animated.Text>
        )}
        {feel === 'heavier' && <CallButton />}
      </Animated.View>

      <Text style={{ color: FAINT, fontSize: 11, lineHeight: 17 }}>
        Verses are the Qur’an text. Duas and hadith show their source and have not yet been reviewed by a scholar. This is comfort, not a fatwa or medical advice.
      </Text>
    </View>
  );
}

function Kicker({ children }: { children: string }) {
  return <Text style={{ color: GOLD, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }}>{children.toUpperCase()}</Text>;
}

function CallButton() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Call ${HELPLINE.name} on ${HELPLINE.number}`} onPress={() => Linking.openURL(`tel:${HELPLINE.number}`).catch(() => {})} style={[styles.btn, { alignSelf: 'flex-start' }]}>
      <Text style={{ color: '#1B1F27', fontWeight: '700' }}>Call {HELPLINE.name} · {HELPLINE.number}</Text>
    </Pressable>
  );
}

function MomentCard({ kind, mood }: { kind: CardKind; mood: Mood }) {
  const [done, setDone] = useState(false);
  const [text, setText] = useState('');
  const [kept, setKept] = useState(false);

  if (kind === 'dua')
    return (
      <View style={[styles.card, { gap: 10 }]}>
        <Kicker>A dua for this</Kicker>
        <Text style={styles.ar}>{mood.dua.ar}</Text>
        <Text style={{ color: SOFT, fontStyle: 'italic', fontSize: 14, lineHeight: 21 }}>{mood.dua.tl}</Text>
        <Text style={{ color: INK, fontSize: 16, lineHeight: 24 }}>{mood.dua.en}</Text>
        <Text style={{ color: FAINT, fontSize: 12 }}>{mood.dua.src}</Text>
      </View>
    );
  if (kind === 'hadith')
    return (
      <View style={[styles.card, { gap: 10 }]}>
        <Kicker>From the Sunnah</Kicker>
        <Text style={{ color: INK, fontSize: 17, lineHeight: 26, fontFamily: fonts.display }}>“{mood.hadith.en}”</Text>
        <Text style={{ color: FAINT, fontSize: 12 }}>{mood.hadith.src}</Text>
      </View>
    );
  if (kind === 'step')
    return (
      <View style={[styles.card, { gap: 12 }]}>
        <Kicker>One small step</Kicker>
        <Text style={{ color: INK, fontSize: 16, lineHeight: 24 }}>{mood.step}</Text>
        <View style={styles.wrap}>
          <Pressable
            accessibilityRole="button"
            aria-pressed={done}
            onPress={() => {
              setDone(!done);
              if (!done) tick('done');
            }}
            style={[styles.btn, done && { backgroundColor: GOLD }]}>
            {done && <Icon name="check" size={16} color="#1B1F27" />}
            <Text style={{ color: '#1B1F27', fontWeight: '700' }}>{done ? 'In shāʾ Allāh' : 'I’ll do this'}</Text>
          </Pressable>
          {mood.action && (
            <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/tasbih', params: { d: mood.action!.dhikr } })} style={styles.ghost}>
              <Text style={{ color: INK, fontWeight: '700' }}>{mood.action.label}</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  if (kind === 'breathe') return <Breathe />;
  if (kind === 'write')
    return (
      <View style={[styles.card, { gap: 12 }]}>
        <Kicker>Write it down</Kicker>
        {kept ? (
          <Animated.View entering={FadeIn} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Icon name="check" size={18} color={GOLD} />
            <Text style={{ color: INK, flex: 1 }}>Kept, only on this phone. Find it under Your heart on Home.</Text>
          </Animated.View>
        ) : (
          <>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder="Only you will see this"
              placeholderTextColor={FAINT}
              accessibilityLabel="Write what is on your heart"
              style={[styles.input, { fontFamily: fonts.body }]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={!text.trim()}
              onPress={() => {
                addJournal(mood.slug, text.trim());
                setKept(true);
                tick('done');
              }}
              style={[styles.ghost, { alignSelf: 'flex-start', opacity: text.trim() ? 1 : 0.5 }]}>
              <Icon name="shield" size={16} color={INK} />
              <Text style={{ color: INK, fontWeight: '700' }}>Keep it private</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  return (
    <View style={[styles.card, { gap: 12, borderColor: 'rgba(232,201,126,0.45)' }]}>
      <Kicker>You do not have to carry this alone</Kicker>
      <Text style={{ color: INK, fontSize: 16, lineHeight: 24 }}>
        Talk to someone you trust today. If you ever feel unsafe, in India you can call {HELPLINE.name} on {HELPLINE.number}, free, at any hour.
      </Text>
      <CallButton />
    </View>
  );
}

/** Three slow breaths: in on Subḥān (4 s), out on Allāh (6 s). */
function Breathe() {
  const [phase, setPhase] = useState<'idle' | 'in' | 'out' | 'done'>('idle');
  const [cycle, setCycle] = useState(0);
  const scale = useSharedValue(0.62);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      cancelAnimation(scale);
    },
    [scale],
  );

  const start = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const ease = Easing.bezier(0.45, 0, 0.55, 1);
    for (let c = 0; c < 3; c++) {
      timers.current.push(
        setTimeout(() => {
          setCycle(c + 1);
          setPhase('in');
          tick('select');
          scale.value = withSequence(withTiming(1, { duration: 4000, easing: ease }), withTiming(0.62, { duration: 6000, easing: ease }));
        }, c * 10000),
        setTimeout(() => {
          setPhase('out');
          tick('soft');
        }, c * 10000 + 4000),
      );
    }
    timers.current.push(
      setTimeout(() => {
        setPhase('done');
        tick('done');
      }, 30000),
    );
  };

  const word = phase === 'out' ? 'Allāh' : phase === 'done' ? 'ٱلْحَمْدُ لِلَّهِ' : 'Subḥān';
  const hint =
    phase === 'idle' ? 'In on Subḥān, out on Allāh. Three slow breaths.' : phase === 'done' ? 'Your heart remembered Allah.' : `Breathe ${phase} · ${cycle} of 3`;
  return (
    <View style={[styles.card, { alignItems: 'center', gap: 14 }]}>
      <View style={{ alignSelf: 'stretch' }}>
        <Kicker>Breathe with dhikr</Kicker>
      </View>
      <View style={styles.ringBox}>
        <Animated.View style={[styles.ring, ring]} />
        <Text aria-live="polite" style={phase === 'done' ? [styles.ar, { textAlign: 'center' }] : { color: INK, fontSize: 22, fontFamily: fonts.display }}>
          {word}
        </Text>
      </View>
      <Text style={{ color: SOFT, fontSize: 13, textAlign: 'center' }}>{hint}</Text>
      {(phase === 'idle' || phase === 'done') && (
        <Pressable accessibilityRole="button" onPress={start} style={styles.btn}>
          <Text style={{ color: '#1B1F27', fontWeight: '700' }}>{phase === 'done' ? 'Again' : 'Begin'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: GLASS, borderWidth: 1, borderColor: EDGE },
  dot: { width: 10, height: 10, borderRadius: 5 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 999, backgroundColor: GLASS, borderWidth: 1, borderColor: EDGE, flexDirection: 'row', alignItems: 'center', gap: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, borderRadius: 22, backgroundColor: GLASS, borderWidth: 1, borderColor: EDGE },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, width: 30 },
  bar: { width: 6, borderRadius: 3 },
  card: { borderRadius: 24, padding: 20, backgroundColor: GLASS, borderWidth: 1, borderColor: EDGE },
  verse: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: 10 },
  word: { color: INK, fontFamily: fonts.quran, fontSize: 30, lineHeight: 62 },
  ar: { color: INK, fontFamily: fonts.arabic, fontSize: 24, lineHeight: 46, textAlign: 'right', writingDirection: 'rtl' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: INK, justifyContent: 'center' },
  ghost: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, borderColor: EDGE, justifyContent: 'center' },
  input: { minHeight: 96, color: INK, fontSize: 15, lineHeight: 22, padding: 14, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.18)', borderWidth: 1, borderColor: EDGE, textAlignVertical: 'top' },
  ringBox: { width: 180, height: 180, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(232,201,126,0.16)', borderWidth: 2, borderColor: 'rgba(232,201,126,0.6)' },
});
