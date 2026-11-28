import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ListenControls } from '@/components/listen-controls';
import { Pattern } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { ArabicText, Button, column, Segmented, StatusBadge, TranslationText } from '@/components/ui';
import { StudyToggle } from '@/components/verse-study';
import { data, normalizeArabic } from '@/lib/data';
import { FRAME_BLOCKED, inFrame, listenToSample, listenWithMic, micSupported, SAMPLE_KHUTBAH, SPEAKER_LANGUAGES, type SpeakerLanguage, type Stop } from '@/lib/listener';
import { pickTranslation, useSettings } from '@/lib/languages';
import { formatClock, saveKhutbah } from '@/lib/sessions';
import { speakLine, speakTranslation, stopSpeaking } from '@/lib/speech';
import { explainLine, translateLine } from '@/lib/translate';
import { matchVerses, verseText } from '@/lib/verse-match';
import { radius, shadow, useTheme } from '@/lib/theme';

type Verse = { key: string; surahName: string; ar: string; tr: Record<string, string> };
type Line = { id: number; ar: string; lang: SpeakerLanguage; verses?: Verse[]; tr?: Record<string, string>; status: 'working' | 'done' | 'arabic-only' };
type Source = 'mic' | 'sample';
type Phase = 'idle' | 'listening' | 'paused' | 'stopped';

export default function Listen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { language } = useSettings();
  const [source, setSource] = useState<Source>(micSupported() ? 'mic' : 'sample');
  const [phase, setPhase] = useState<Phase>('idle');
  const [partial, setPartial] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [readAloud, setReadAloud] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [speaker, setSpeaker] = useState<SpeakerLanguage>('ar');
  const [level, setLevel] = useState(0);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  const stopRef = useRef<Stop | null>(null);
  const nextId = useRef(1);
  const history = useRef<string[]>([]);
  const sampleLine = useRef(0);
  const scroll = useRef<ScrollView>(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const langRef = useRef(language);
  langRef.current = language;
  const readRef = useRef(readAloud);
  readRef.current = readAloud;
  const clock = useRef({ started: 0, pausedTotal: 0, pausedAt: 0, ended: 0 });
  const [now, setNow] = useState(Date.now());
  const listening = phase === 'listening';
  const active = phase === 'listening' || phase === 'paused';

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    activateKeepAwakeAsync('listen').catch(() => {});
    return () => {
      clearInterval(timer);
      deactivateKeepAwake('listen').catch(() => {});
    };
  }, [active]);

  useEffect(() => {
    if (!listening) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [listening, pulse]);

  useEffect(
    () => () => {
      stopRef.current?.();
      stopSpeaking();
    },
    [],
  );

  const speak = (l: Partial<Line>) => {
    if (!readRef.current) return;
    const lang = langRef.current.code;
    if (l.tr) speakTranslation(l.tr, lang);
    else l.verses?.forEach((v) => speakTranslation(v.tr, lang));
  };

  const update = (id: number, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    if (patch.tr || (patch.verses && patch.status === 'done')) speak(patch);
  };

  const onFinal = async (ar: string, known?: Record<string, string>) => {
    if (!ar) return;
    const id = nextId.current++;
    sampleLine.current += 1;
    const from = known ? 'ar' : speakerRef.current;
    const fromLabel = SPEAKER_LANGUAGES.find((l) => l.code === from)?.label ?? 'Arabic';
    setLines((ls) => [...ls, { id, ar, lang: from, status: 'working' }]);
    const context = history.current.slice();
    history.current.push(ar);
    if (from !== 'ar') return translateSpoken(id, ar, from, fromLabel, context);
    try {
      const hits = await matchVerses(ar);
      if (hits.length) {
        const index = await data.surahs();
        const verses = await Promise.all(hits.map(async (h) => ({ key: `${h.surah}:${h.ayah}`, surahName: index[h.surah - 1]?.name ?? '', ...(await verseText(h.surah, h.ayah)) })));
        // The imam often quotes part of a verse inside his own sentence; then translate the sentence too.
        const quoted = verses.reduce((n, v) => n + normalizeArabic(v.ar).length, 0);
        const onlyQuran = normalizeArabic(ar).length <= quoted * 1.25;
        update(id, { verses, status: onlyQuran ? 'done' : 'working' });
        if (onlyQuran) return;
      }
    } catch {
      /* verse matching needs the data folder; carry on with translation */
    }
    if (known) return update(id, { tr: known, status: 'done' });
    const lang = langRef.current;
    if (lang.code === 'ur-Latn') {
      // Roman Urdu is read aloud from the Urdu-script version by an Urdu voice, so fetch both.
      const [roman, urdu] = await Promise.all([translateLine(ar, 'Roman Urdu (Urdu in Latin letters)', context), translateLine(ar, 'Urdu', context)]);
      return update(id, roman ? { tr: { 'ur-Latn': roman, ...(urdu ? { ur: urdu } : {}) }, status: 'done' } : { status: 'arabic-only' });
    }
    const text = await translateLine(ar, lang.label, context);
    update(id, text ? { tr: { [lang.code]: text }, status: 'done' } : { status: 'arabic-only' });
  };

  // A bayan in Urdu, Hindi or English: no verse matching, and no translation when it is already in the listener's language.
  const translateSpoken = async (id: number, text: string, from: SpeakerLanguage, fromLabel: string, context: string[]) => {
    const lang = langRef.current;
    if (lang.code === from) return update(id, { tr: { [from]: text }, status: 'done' });
    if (lang.code === 'ur-Latn') {
      const roman = await translateLine(text, 'Roman Urdu (Urdu in Latin letters)', context, fromLabel);
      const urdu = from === 'ur' ? text : await translateLine(text, 'Urdu', context, fromLabel);
      return update(id, roman ? { tr: { 'ur-Latn': roman, ...(urdu ? { ur: urdu } : {}) }, status: 'done' } : { status: 'arabic-only' });
    }
    const out = await translateLine(text, lang.label, context, fromLabel);
    update(id, out ? { tr: { [lang.code]: out }, status: 'done' } : { status: 'arabic-only' });
  };

  const run = () => {
    setError(null);
    setPhase('listening');
    const handlers = {
      partial: setPartial,
      final: (ar: string, known?: Record<string, string>) => void onFinal(ar, known),
      error: (m: string) => setError(m),
      level: setLevel,
      ended: () => {
        stopRef.current = null;
        setPartial('');
        setLevel(0);
        // A sample that plays to the end finishes like a real khutbah.
        setPhase((p) => (p === 'listening' ? (source === 'sample' && sampleLine.current >= SAMPLE_KHUTBAH.length ? 'stopped' : 'idle') : p));
      },
    };
    stopRef.current = source === 'mic' ? listenWithMic(handlers, speaker) : listenToSample(handlers, sampleLine.current);
  };

  const start = () => {
    stopSpeaking();
    setLines([]);
    setSavedId(null);
    history.current = [];
    sampleLine.current = 0;
    clock.current = { started: Date.now(), pausedTotal: 0, pausedAt: 0, ended: 0 };
    run();
  };

  const halt = () => {
    stopRef.current?.();
    stopRef.current = null;
    setPartial('');
  };

  const togglePause = () => {
    if (phase === 'paused') {
      clock.current.pausedTotal += Date.now() - clock.current.pausedAt;
      run();
    } else {
      halt();
      stopSpeaking();
      clock.current.pausedAt = Date.now();
      setPhase('paused');
    }
  };

  const stop = () => {
    halt();
    stopSpeaking();
    if (phase === 'paused') clock.current.pausedTotal += Date.now() - clock.current.pausedAt;
    clock.current.ended = Date.now();
    setPhase('stopped');
  };

  // Save once the khutbah stops and its last lines are translated.
  useEffect(() => {
    if (phase !== 'stopped' || savedId || !lines.length || lines.some((l) => l.status === 'working')) return;
    saveKhutbah({
      title: source === 'sample' ? 'Sample khutbah' : 'Khutbah I listened to',
      source: source === 'sample' ? 'sample' : 'phone',
      startedAt: clock.current.started,
      endedAt: clock.current.ended || Date.now(),
      lines: lines.map((l) => ({ ar: l.ar, tr: l.tr ?? {}, verses: l.verses })),
    }).then(setSavedId);
  }, [phase, lines, savedId, source]);

  const elapsedMs = (phase === 'stopped' ? clock.current.ended : phase === 'paused' ? clock.current.pausedAt : now) - clock.current.started - clock.current.pausedTotal;
  const ring = { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }], opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }) };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: 'Listen with my phone' }} />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 40 }} onContentSizeChange={() => listening && scroll.current?.scrollToEnd({ animated: true })}>
        <View style={[styles.hero, { backgroundColor: t.hero }, active && styles.heroSmall]}>
          <Pattern color={t.gold} opacity={0.2} />
          {active ? (
            <View style={[column, { paddingHorizontal: 20, gap: 4, alignItems: 'center' }]}>
              <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.4, fontSize: 12 }}>{phase === 'paused' ? 'PAUSED' : source === 'mic' ? 'LISTENING THROUGH YOUR MICROPHONE' : 'PLAYING THE SAMPLE KHUTBAH'}</Text>
              <Text style={{ color: t.heroMuted, fontSize: 13 }}>
                {source === 'mic' ? `${SPEAKER_LANGUAGES.find((l) => l.code === speaker)?.label} → ` : 'Translating into '}
                {language.label}
                {readAloud ? ' · reading aloud' : ''}
              </Text>
              {source === 'mic' && listening && Platform.OS === 'web' && <LevelMeter level={level} />}
            </View>
          ) : (
            <View style={[column, { alignItems: 'center', gap: 14, paddingHorizontal: 20 }]}>
              <View style={styles.btnWrap}>
                {listening && <Animated.View style={[styles.ring, { borderColor: t.gold }, ring]} />}
                <Pressable accessibilityRole="button" accessibilityLabel="Start listening" onPress={start} style={({ pressed }) => [styles.bigBtn, shadow, { backgroundColor: t.gold, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
                  <Icon name={source === 'mic' ? 'mic' : 'play'} size={44} color="#1C1608" />
                </Pressable>
              </View>
              <Display style={{ color: t.heroText, fontSize: 26, textAlign: 'center' }}>{phase === 'stopped' ? 'Start a new khutbah' : source === 'mic' ? 'Tap to start listening' : 'Tap to play a sample khutbah'}</Display>
              <Text style={{ color: t.heroMuted, textAlign: 'center', lineHeight: 21, maxWidth: 460 }}>
                {source === 'mic'
                  ? 'Hold your phone towards the speaker. Arabic appears as the imam speaks, Qur’an verses are recognised from the verified text, and each line is translated. Turn on Read aloud to hear it in your language with earphones.'
                  : 'Plays a short khutbah as the microphone would hear it, so you can see captions, verse detection, read-aloud and notes working.'}
              </Text>
              <View style={{ width: '100%', maxWidth: 420 }}>
                <Segmented<Source> value={source} onChange={setSource} options={[{ value: 'mic', label: 'Microphone' }, { value: 'sample', label: 'Try a sample' }]} />
              </View>
              {source === 'mic' && (
                <View style={{ width: '100%', maxWidth: 420, gap: 6 }}>
                  <Text style={{ color: t.heroMuted, fontSize: 12, textAlign: 'center' }}>The imam speaks</Text>
                  <Segmented<SpeakerLanguage> value={speaker} onChange={setSpeaker} options={SPEAKER_LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} />
                </View>
              )}
              {source === 'mic' && inFrame() && phase !== 'stopped' && !error && (
                <Text style={{ color: t.gold, fontSize: 12, textAlign: 'center', lineHeight: 18, maxWidth: 420 }}>If nothing is heard here, this preview window is blocking the microphone. Open the app from its own link or use the phone app.</Text>
              )}
              <Text style={{ color: t.heroMuted, fontSize: 12 }}>Translating into {language.label} · change in Settings</Text>
            </View>
          )}
        </View>

        <View style={[column, { paddingHorizontal: 14, gap: 12 }]}>
          {error && (
            <View style={[styles.note, { backgroundColor: t.goldSoft }]}>
              <Icon name="alert" size={18} color={t.gold} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={{ color: t.text, lineHeight: 20 }}>{error}</Text>
                {source === 'mic' && error !== FRAME_BLOCKED && (
                  <Pressable onPress={() => { setError(null); setPhase('idle'); }} accessibilityRole="button">
                    <Text style={{ color: t.accent, fontWeight: '700' }}>Try again →</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {lines.length === 0 && !partial && !error && (
            <Text style={{ color: t.muted, textAlign: 'center', padding: 20, lineHeight: 21 }}>{active ? 'Waiting for the imam to begin…' : 'The khutbah will appear here, line by line: Arabic first, your language below.'}</Text>
          )}

          {lines.map((l, i) => <LineCard key={l.id} line={l} context={lines.slice(Math.max(0, i - 4), i).map((x) => x.ar)} />)}

          {partial ? (
            <View style={[styles.partial, { borderColor: t.accent, backgroundColor: t.accentSoft }]}>
              {source === 'sample' || speaker === 'ar' ? <ArabicText size={22} style={{ color: t.muted }}>{partial}</ArabicText> : <TranslationText lang={speaker} style={{ color: t.muted }}>{partial}</TranslationText>}
              <Text style={{ color: t.accent, fontSize: 13, fontWeight: '700' }}>Listening… the line closes when the imam pauses</Text>
            </View>
          ) : null}

          {phase === 'stopped' && lines.length > 0 && (
            <View style={[styles.done, { backgroundColor: t.card, borderColor: t.gold }]}>
              <Icon name="check" size={22} color={t.ok} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{savedId ? 'Khutbah saved' : 'Saving…'} · {formatClock(elapsedMs)}</Text>
              <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>Open your notes for a summary, key lessons, the verses quoted and one thing to act on this week.</Text>
              {savedId && <Button label="See notes & lessons" icon="book" onPress={() => router.push({ pathname: '/notes/[id]', params: { id: savedId } })} />}
            </View>
          )}
          <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 8 }}>
            Automatic captions and translations can contain mistakes. Qur’an verses are always shown from the verified text. Khutbahs are saved only on this device.
          </Text>
        </View>
      </ScrollView>
      {active && (
        <ListenControls
          mode={source === 'sample' ? 'play' : 'listen'}
          elapsed={formatClock(elapsedMs)}
          paused={phase === 'paused'}
          readAloud={readAloud}
          onToggleRead={() => {
            if (readAloud) stopSpeaking();
            setReadAloud(!readAloud);
          }}
          onPause={togglePause}
          onStop={stop}
          bottom={insets.bottom}
        />
      )}
    </View>
  );
}

function LineCard({ line, context }: { line: Line; context: string[] }) {
  const t = useTheme();
  const { language } = useSettings();
  const tr = line.tr ? pickTranslation(line.tr, language.code) : null;
  const sentence = !line.verses?.length || line.tr || line.status !== 'done';
  const same = line.lang !== 'ar' && line.lang === language.code;
  const [explain, setExplain] = useState<{ busy: boolean; text?: string | null; open: boolean }>({ busy: false, open: false });
  const askExplain = async () => {
    if (explain.text) return setExplain({ ...explain, open: !explain.open });
    setExplain({ busy: true, open: true });
    const from = SPEAKER_LANGUAGES.find((l) => l.code === line.lang)?.label ?? 'Arabic';
    const text = await explainLine(line.ar, language.code === 'ur-Latn' ? 'Roman Urdu (Urdu in Latin letters)' : language.label, context, from);
    setExplain({ busy: false, text, open: true });
  };
  return (
    <View style={{ gap: 8 }}>
      {sentence && (
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          {line.lang === 'ar' ? <ArabicText size={22}>{line.ar}</ArabicText> : <TranslationText lang={line.lang} size={same ? 17 : 15} style={same ? undefined : { color: t.muted }}>{line.ar}</TranslationText>}
          {line.status === 'working' && <Text style={{ color: t.faint, fontSize: 13 }}>Translating…</Text>}
          {tr && !same && <TranslationText lang={tr.fallback ? 'en' : language.code}>{tr.text}</TranslationText>}
          {line.status === 'arabic-only' && <Text style={{ color: t.faint, fontSize: 12 }}>Translation needs the app’s translation service; showing what was heard.</Text>}
          {line.status !== 'working' && (
            <Pressable onPress={askExplain} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 }}>
              <Icon name="book" size={15} color={t.accent} />
              <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>{explain.open && !explain.busy ? 'Hide explanation' : 'Explain · tafseer'}</Text>
            </Pressable>
          )}
          {explain.open && (
            <View style={[styles.explain, { backgroundColor: t.goldSoft }]}>
              {explain.busy ? (
                <Text style={{ color: t.muted, fontSize: 13 }}>Explaining…</Text>
              ) : explain.text ? (
                <>
                  <TranslationText lang={language.code} size={15}>{explain.text}</TranslationText>
                  <Text style={{ color: t.faint, fontSize: 11 }}>Explained by AI from mainstream tafseer. Check anything important with your imam.</Text>
                </>
              ) : (
                <Text style={{ color: t.muted, fontSize: 13 }}>Explanations need the app’s translation service.</Text>
              )}
            </View>
          )}
        </View>
      )}
      {line.verses?.length ? <QuranCard verses={line.verses} /> : null}
    </View>
  );
}

function QuranCard({ verses }: { verses: Verse[] }) {
  const t = useTheme();
  const { language } = useSettings();
  return (
    <View style={[styles.card, shadow, { backgroundColor: t.card, borderColor: t.gold }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Icon name="book" size={16} color={t.gold} />
        <Text style={{ color: t.gold, fontWeight: '700' }}>Qur’an · {verses[0].surahName} {verses.map((v) => v.key).join(', ')}</Text>
        <StatusBadge status="canonical" />
      </View>
      {verses.map((v) => {
        const tr = pickTranslation(v.tr, language.code);
        return (
          <View key={v.key} style={{ gap: 6 }}>
            <ArabicText size={24}>{v.ar}</ArabicText>
            <TranslationText lang={tr.fallback ? 'en' : language.code}>{tr.text}</TranslationText>
            <StudyToggle verseKey={v.key} />
          </View>
        );
      })}
    </View>
  );
}

function LevelMeter({ level }: { level: number }) {
  const t = useTheme();
  const bars = 15;
  const on = level > 0.08;
  return (
    <View style={{ alignItems: 'center', gap: 4, marginTop: 6 }} accessibilityLabel={level > 0.08 ? 'Hearing sound' : 'Quiet'}>
      <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center', height: 22 }}>
        {Array.from({ length: bars }, (_, i) => (
          <View key={i} style={{ width: 4, borderRadius: 2, height: 4 + 18 * level * Math.sin((Math.PI * (i + 0.5)) / bars), backgroundColor: on ? t.gold : 'rgba(255,255,255,0.25)' }} />
        ))}
      </View>
      <Text style={{ color: t.heroMuted, fontSize: 11 }}>{level > 0.08 ? 'Hearing sound' : 'Quiet · hold the phone towards the speaker'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  explain: { borderRadius: 12, padding: 12, gap: 6 },
  hero: { paddingTop: 26, paddingBottom: 26, overflow: 'hidden', borderBottomLeftRadius: 30, borderBottomRightRadius: 30, marginBottom: 16 },
  heroSmall: { paddingTop: 14, paddingBottom: 14 },
  done: { borderWidth: 1, borderRadius: 22, padding: 20, gap: 10, alignItems: 'center' },
  btnWrap: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 130, height: 130, borderRadius: 65, borderWidth: 3 },
  bigBtn: { width: 130, height: 130, borderRadius: 65, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 10, borderRadius: 16, padding: 14 },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 18, gap: 10 },
  partial: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.lg, padding: 16, gap: 6 },
});
