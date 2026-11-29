import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ListenControls } from '@/components/listen-controls';
import { Pattern } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { ArabicText, Button, column, Segmented, StatusBadge, TranslationText } from '@/components/ui';
import { StudyToggle } from '@/components/verse-study';
import { data, TAFSIR, useData } from '@/lib/data';
import { FRAME_BLOCKED, inFrame, listenToSample, listenWithMic, micSupported, SAMPLE_KHUTBAH, SPEAKER_LANGUAGES, type SpeakerLanguage, type Stop } from '@/lib/listener';
import { pickTranslation, useSettings } from '@/lib/languages';
import { END_SILENCE_MS, endSignal, MIN_KHUTBAH_MS } from '@/lib/khutbah-end';
import { phrasebookTranslate } from '@/lib/phrasebook';
import { formatClock, saveKhutbah } from '@/lib/sessions';
import { speakTranslation, stopSpeaking } from '@/lib/speech';
import { translateLine } from '@/lib/translate';
import { detectVerses, type Piece, type Verse } from '@/lib/verse-detect';
import { warmVerses } from '@/lib/verse-match';
import { fonts, radius, shadow, useTheme } from '@/lib/theme';

// "Listen with my phone". While the khutbah runs the screen shows only two
// growing paragraphs: everything the imam says (Qur'an recitation included,
// inline, snapped to the verified Uthmani text in a mushaf font) and its
// translation. A "." closes each sentence at the imam's pause and "…" shows
// while waiting for his next words. Verse cards, words & tafseer and notes
// come after the khutbah, once the listener taps Stop.

type Sentence = {
  id: number;
  ar: string;
  lang: SpeakerLanguage;
  /** The Arabic paragraph's pieces when the sentence holds recited Qur'an: verified text in place of the heard words. */
  pieces?: Piece[];
  /** Verses recited or quoted in this sentence (listed after the khutbah). */
  verses?: Verse[];
  /** Verses whose verified translation is shown with this sentence (each verse once). */
  shown?: Verse[];
  tr?: Record<string, string>;
  status: 'working' | 'done' | 'arabic-only';
  /** Shows the verified verse translation; a late machine translation must not replace it. */
  locked?: boolean;
};
type Source = 'mic' | 'sample';
type Phase = 'idle' | 'listening' | 'paused' | 'stopped';

/** How each spoken language ends a sentence. */
const STOP: Record<string, string> = { ar: '.', ur: '۔', hi: '।', en: '.' };
const endsSentence = (s: string) => /[.!?؟۔।"”’)\]﴾﴿:;,،…]$/.test(s.trim());

export default function Listen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { language } = useSettings();
  const [source, setSource] = useState<Source>(micSupported() ? 'mic' : 'sample');
  const [phase, setPhase] = useState<Phase>('idle');
  const [partial, setPartial] = useState('');
  const [sentences, setSentences] = useState<Sentence[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [speaker, setSpeaker] = useState<SpeakerLanguage>('ar');
  const [level, setLevel] = useState(0);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  const stopRef = useRef<Stop | null>(null);
  const nextId = useRef(1);
  const history = useRef<string[]>([]);
  const previous = useRef<{ id: number; ar: string; lang: SpeakerLanguage; verseKeys: Set<string> } | null>(null);
  /** Verse keys of the last few sentences (filled in as each is matched), for the surah being recited. */
  const recent = useRef<Set<string>[]>([]);
  const sampleLine = useRef(0);
  const langRef = useRef(language);
  langRef.current = language;
  const readRef = useRef(readAloud);
  readRef.current = readAloud;
  const clock = useRef({ started: 0, pausedTotal: 0, pausedAt: 0, ended: 0 });
  const [now, setNow] = useState(Date.now());
  // End of the khutbah: when the closing words were heard, when the imam last spoke, the last minute of text.
  const closingAt = useRef<number | null>(null);
  const lastWordAt = useRef(0);
  const lastMinute = useRef<{ at: number; ar: string }[]>([]);
  const [ending, setEnding] = useState(false);
  const [endedByItself, setEndedByItself] = useState(false);
  const autoStop = useRef<() => void>(() => {});
  const listening = phase === 'listening';
  const active = phase === 'listening' || phase === 'paused';
  const wide = width >= 900;
  const spoken = source === 'sample' ? 'ar' : speaker;

  // Index the Qur'an while the listener is still on the start screen, so the first sentence isn't kept waiting.
  useEffect(() => warmVerses(), []);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      // The closing words were heard and the imam has gone quiet: the khutbah is over.
      if (closingAt.current && Date.now() - lastWordAt.current > END_SILENCE_MS) autoStop.current();
    }, 500);
    activateKeepAwakeAsync('listen').catch(() => {});
    return () => {
      clearInterval(timer);
      deactivateKeepAwake('listen').catch(() => {});
    };
  }, [active]);

  useEffect(
    () => () => {
      stopRef.current?.();
      stopSpeaking();
    },
    [],
  );

  const speak = (s: Partial<Sentence>) => {
    if (!readRef.current) return;
    const lang = langRef.current.code;
    if (s.tr) speakTranslation(s.tr, lang);
    else s.shown?.forEach((v) => speakTranslation(v.tr, lang));
  };

  const update = (id: number, patch: Partial<Sentence>) => {
    setSentences((ss) => ss.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    if (patch.tr || patch.shown?.length) speak(patch);
  };

  /** A machine translation arrived; it never replaces a verified verse translation. */
  const translated = (id: number, patch: Partial<Sentence>) => {
    let applied = false;
    setSentences((ss) =>
      ss.map((s) => {
        if (s.id !== id || s.locked) return s;
        applied = true;
        return { ...s, ...patch };
      }),
    );
    if (applied && patch.tr) speak(patch);
  };

  const onFinal = async (ar: string, known?: Record<string, string>) => {
    if (!ar) return;
    const id = nextId.current++;
    sampleLine.current += 1;
    const from: SpeakerLanguage = known ? 'ar' : speakerRef.current;
    const fromLabel = SPEAKER_LANGUAGES.find((l) => l.code === from)?.label ?? 'Arabic';
    setSentences((ss) => [...ss, { id, ar, lang: from, status: 'working' }]);
    const context = history.current.slice();
    history.current.push(ar);
    lastWordAt.current = Date.now();
    const recentText = lastMinute.current.filter((x) => Date.now() - x.at < 75_000).map((x) => x.ar).join(' ');
    lastMinute.current = [...lastMinute.current.filter((x) => Date.now() - x.at < 75_000), { at: Date.now(), ar }];
    if (!known && Date.now() - clock.current.started >= MIN_KHUTBAH_MS) {
      const signal = endSignal(ar, recentText);
      if (signal === 'iqamah') setTimeout(() => autoStop.current(), 0);
      else if (signal === 'closing' && !closingAt.current) {
        closingAt.current = Date.now();
        setEnding(true);
      }
    }
    const prev = previous.current;
    const mine = { id, ar, lang: from, verseKeys: new Set<string>() };
    previous.current = mine;
    // Surahs recited in the three sentences before the previous one.
    const recentSurahs = new Set(recent.current.slice(-4, -1).flatMap((keys) => [...keys].map((k) => k.split(':')[0])));
    recent.current = [...recent.current.slice(-3), mine.verseKeys];
    if (from !== 'ar') return translateSpoken(id, ar, from, fromLabel, context);
    try {
      const d = await detectVerses(ar, prev && { ...prev, recentSurahs });
      if (d.kind !== 'none') d.verses.forEach((v) => mine.verseKeys.add(v.key));
      // The imam paused inside a verse already shown: show its next words, no new translation.
      if (d.kind === 'continues') return update(id, { verses: d.verses, pieces: d.pieces, status: 'done', locked: true });
      // A verse that began in the previous sentence: snap both halves. Its translation is shown once,
      // with the half that is mostly verse; a half that also holds the imam's own words is translated as usual.
      if (d.kind === 'completes' && prev) {
        d.verses.forEach((v) => prev.verseKeys.add(v.key));
        if (d.prevMostly) update(prev.id, { verses: d.verses, shown: d.verses, pieces: d.prevPieces, tr: undefined, status: 'done', locked: true });
        else update(prev.id, { verses: d.verses, pieces: d.prevPieces });
        if (d.curMostly) return update(id, { verses: d.verses, pieces: d.pieces, shown: d.prevMostly ? undefined : d.verses, status: 'done', locked: true });
        update(id, { verses: d.verses, pieces: d.pieces });
      }
      if (d.kind === 'recited') return update(id, { verses: d.verses, shown: d.fresh, pieces: d.pieces, status: 'done', locked: true });
      // A quotation inside the imam's own sentence: the quoted verse is shown in its verified text, the
      // sentence is translated (or, with no translator, the verse's own translation is shown).
      if (d.kind === 'quoted') update(id, { verses: d.verses, pieces: d.pieces });
    } catch {
      /* verse matching needs the data folder; carry on with translation */
    }
    if (known) return translated(id, { tr: known, status: 'done' });
    // Known khutbah formulas are translated on the device, instantly and offline.
    const formula = phrasebookTranslate(ar);
    if (formula) return translated(id, { tr: formula, status: 'done' });
    const lang = langRef.current;
    if (lang.code === 'ur-Latn') {
      // Roman Urdu is read aloud from the Urdu-script version by an Urdu voice, so fetch both.
      const [roman, urdu] = await Promise.all([translateLine(ar, 'Roman Urdu (Urdu in Latin letters)', context, 'Arabic', 'ur-Latn'), translateLine(ar, 'Urdu', context, 'Arabic', 'ur')]);
      return translated(id, roman ? { tr: { 'ur-Latn': roman, ...(urdu ? { ur: urdu } : {}) }, status: 'done' } : { status: 'arabic-only' });
    }
    const text = await translateLine(ar, lang.label, context, 'Arabic', lang.code);
    translated(id, text ? { tr: { [lang.code]: text }, status: 'done' } : { status: 'arabic-only' });
  };

  // A bayan in Urdu, Hindi or English: no verse matching, and no translation when it is already in the listener's language.
  const translateSpoken = async (id: number, text: string, from: SpeakerLanguage, fromLabel: string, context: string[]) => {
    const lang = langRef.current;
    if (lang.code === from) return translated(id, { tr: { [from]: text }, status: 'done' });
    if (lang.code === 'ur-Latn') {
      const roman = await translateLine(text, 'Roman Urdu (Urdu in Latin letters)', context, fromLabel, 'ur-Latn');
      const urdu = from === 'ur' ? text : await translateLine(text, 'Urdu', context, fromLabel, 'ur');
      return translated(id, roman ? { tr: { 'ur-Latn': roman, ...(urdu ? { ur: urdu } : {}) }, status: 'done' } : { status: 'arabic-only' });
    }
    const out = await translateLine(text, lang.label, context, fromLabel, lang.code);
    translated(id, out ? { tr: { [lang.code]: out }, status: 'done' } : { status: 'arabic-only' });
  };

  const run = () => {
    setError(null);
    setReconnecting(false);
    setPhase('listening');
    const handlers = {
      partial: (text: string) => {
        if (text) lastWordAt.current = Date.now();
        setPartial(text);
      },
      final: (ar: string, known?: Record<string, string>) => void onFinal(ar, known),
      error: (m: string) => setError(m),
      level: setLevel,
      status: (s: 'listening' | 'reconnecting') => setReconnecting(s === 'reconnecting'),
      ended: () => {
        stopRef.current = null;
        setPartial('');
        setLevel(0);
        setReconnecting(false);
        // A sample that plays to the end finishes like a real khutbah.
        setPhase((p) => {
          if (p !== 'listening') return p;
          if (source === 'sample' && sampleLine.current >= SAMPLE_KHUTBAH.length) {
            clock.current.ended = Date.now();
            return 'stopped';
          }
          return 'idle';
        });
      },
    };
    stopRef.current = source === 'mic' ? listenWithMic(handlers, speaker) : listenToSample(handlers, sampleLine.current);
  };

  const start = () => {
    stopSpeaking();
    setSentences([]);
    setSavedId(null);
    history.current = [];
    previous.current = null;
    recent.current = [];
    sampleLine.current = 0;
    closingAt.current = null;
    lastMinute.current = [];
    setEnding(false);
    setEndedByItself(false);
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
    closingAt.current = null;
    setEnding(false);
    setPhase('stopped');
  };
  // The khutbah ended (closing words, then silence; or the iqamah): stop and show the notes.
  autoStop.current = () => {
    if (phase !== 'listening') return;
    setEndedByItself(true);
    stop();
  };

  // Save once the khutbah stops and its last sentences are translated.
  useEffect(() => {
    if (phase !== 'stopped' || savedId || !sentences.length || sentences.some((s) => s.status === 'working')) return;
    saveKhutbah({
      title: source === 'sample' ? 'Sample khutbah' : 'Khutbah I listened to',
      source: source === 'sample' ? 'sample' : 'phone',
      startedAt: clock.current.started,
      endedAt: clock.current.ended || Date.now(),
      // A verse spread over several sentences is saved once.
      lines: dedupeVerses(sentences).map((s) => ({ ar: s.ar, tr: s.tr ?? {}, verses: s.verses })),
    }).then(setSavedId);
  }, [phase, sentences, savedId, source]);

  const elapsedMs = (phase === 'stopped' ? clock.current.ended : phase === 'paused' ? clock.current.pausedAt : now) - clock.current.started - clock.current.pausedTotal;

  // ---- the two paragraphs -----------------------------------------------------
  const stopMark = STOP[spoken] ?? '.';
  const waiting = listening && !partial;
  // Recited Qur'an is shown in the verified text and mushaf font, in the verse colour; the imam's own
  // words as heard. A sentence ends with "." unless it ends inside or at the end of a verse.
  const quranStyle = { fontFamily: fonts.quran, color: t.quran };
  const spokenNodes = sentences.map((s) => {
    if (s.pieces?.length) {
      const endsInQuran = !!s.pieces[s.pieces.length - 1].quran;
      return (
        <Text key={s.id}>
          {s.pieces.map((p, k) => (
            <Text key={k} style={p.quran ? quranStyle : undefined}>
              {(k ? ' ' : '') + p.text}
            </Text>
          ))}
          {endsInQuran ? ' ' : `${stopMark} `}
        </Text>
      );
    }
    return <Text key={s.id}>{(endsSentence(s.ar) ? s.ar : s.ar + stopMark) + ' '}</Text>;
  });
  const sourceParagraph = (
    <SpokenText lang={spoken} size={24}>
      {spokenNodes}
      {partial ? <Text style={{ color: t.muted }}>{partial}</Text> : null}
      {waiting ? <Text style={{ color: t.faint }}>…</Text> : null}
    </SpokenText>
  );

  // The translation: the imam's sentences, and each verse once in its verified translation with its reference.
  const versesShown = new Set<string>();
  const translationNodes = sentences.flatMap((s): ReactNode[] => {
    if (s.tr) {
      const text = pickTranslation(s.tr, language.code).text.trim();
      return text ? [<Text key={s.id}>{(endsSentence(text) ? text : `${text}.`) + ' '}</Text>] : [];
    }
    // No translator for a sentence quoting a verse: at least the verse's verified translation is shown.
    const list = (s.shown?.length ? s.shown : s.status === 'arabic-only' ? (s.verses ?? []) : []).filter((v) => !versesShown.has(v.key));
    list.forEach((v) => versesShown.add(v.key));
    return list.map((v) => (
      <Text key={`${s.id}-${v.key}`}>
        <Text style={{ color: t.quran }}>{pickTranslation(v.tr, language.code).text.trim()}</Text>
        <Text style={{ color: t.faint, fontSize: 13 }}>{` (${v.key}) `}</Text>
      </Text>
    ));
  });
  const translating = sentences.some((s) => s.status === 'working') || (listening && !!partial);
  const noTranslator = sentences.some((s) => s.status === 'arabic-only');
  const translationParagraph =
    translationNodes.length || translating ? (
      <TranslationText lang={language.code} size={17}>
        {translationNodes}
        {translating ? <Text style={{ color: t.faint }}>…</Text> : null}
      </TranslationText>
    ) : (
      <Text style={{ color: t.faint, lineHeight: 22 }}>{active ? 'The translation appears here as the imam speaks.' : 'No translation.'}</Text>
    );
  const translatorNote = noTranslator ? <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Only Qur’an verses are translated here: other sentences need the app’s translation service.</Text> : null;

  const spokenLabel = source === 'sample' ? 'Khutbah · Arabic' : `Khutbah · ${SPEAKER_LANGUAGES.find((l) => l.code === speaker)?.label}`;
  const translationLabel = `Translation · ${language.label}`;

  // ---- while the khutbah runs: two panels, nothing else ------------------------
  if (active) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <Stack.Screen options={{ title: 'Listen with my phone' }} />
        <View style={[styles.hero, styles.heroSmall, { backgroundColor: t.hero }]}>
          <Pattern color={t.gold} opacity={0.2} />
          <View style={[column, { paddingHorizontal: 20, gap: 4, alignItems: 'center' }]}>
            <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.4, fontSize: 12 }}>
              {phase === 'paused' ? 'PAUSED' : reconnecting ? 'RECONNECTING…' : ending ? 'THE KHUTBAH IS ENDING…' : source === 'mic' ? 'LISTENING THROUGH YOUR MICROPHONE' : 'PLAYING THE SAMPLE KHUTBAH'}
            </Text>
            <Text style={{ color: t.heroMuted, fontSize: 13 }}>
              {source === 'mic' ? `${SPEAKER_LANGUAGES.find((l) => l.code === speaker)?.label} → ` : 'Translating into '}
              {language.label}
              {readAloud ? ' · reading aloud' : ''}
            </Text>
            {source === 'mic' && listening && Platform.OS === 'web' && <LevelMeter level={level} />}
          </View>
        </View>
        {error && (
          <View style={[styles.note, { backgroundColor: t.goldSoft, marginHorizontal: 14, marginBottom: 10 }]}>
            <Icon name="alert" size={18} color={t.gold} />
            <Text style={{ color: t.text, lineHeight: 20, flex: 1 }}>{error}</Text>
          </View>
        )}
        <View style={[styles.panels, { flexDirection: wide ? 'row-reverse' : 'column', maxWidth: wide ? 1240 : 820 }]}>
          <Panel label={spokenLabel} live>
            {sentences.length || partial ? sourceParagraph : <Text style={{ color: t.muted, lineHeight: 22 }}>{phase === 'paused' ? 'Paused.' : 'Waiting for the imam to begin…'}</Text>}
          </Panel>
          <Panel label={translationLabel} live note={translatorNote}>
            {translationParagraph}
          </Panel>
        </View>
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
      </View>
    );
  }

  // ---- after the khutbah: the results come first, then a way to start again ------
  if (phase === 'stopped' && sentences.length > 0) {
    const verses = uniqueVerses(sentences);
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <Stack.Screen options={{ title: 'Your khutbah' }} />
        <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 40 + insets.bottom }}>
          <View style={[column, { paddingHorizontal: 14, gap: 14 }]}>
            <View style={[styles.done, { backgroundColor: t.card, borderColor: t.gold }]}>
              <Icon name="check" size={22} color={t.ok} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{savedId ? 'Khutbah saved' : 'Saving…'} · {formatClock(elapsedMs)}</Text>
              {endedByItself && <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>The khutbah ended, so listening stopped by itself.</Text>}
              <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>Your notes have a summary, key lessons, the verses quoted and one thing to act on this week.</Text>
              {savedId && <Button label="See notes & lessons" icon="book" onPress={() => router.push({ pathname: '/notes/[id]', params: { id: savedId } })} />}
            </View>
            <Panel label={spokenLabel}>{sourceParagraph}</Panel>
            <Panel label={translationLabel} note={translatorNote}>
              {translationParagraph}
            </Panel>
            {verses.length > 0 && (
              <View style={{ gap: 12 }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 17 }}>Qur’an in this khutbah · {verses.length}</Text>
                <Text style={{ color: t.muted, lineHeight: 20, marginTop: -6 }}>Each verse with its words and tafseer.</Text>
                {verses.map((v) => (
                  <QuranCard key={v.key} verse={v} />
                ))}
              </View>
            )}
            <Button label="Start a new khutbah" icon="mic" kind="secondary" onPress={() => setPhase('idle')} />
            <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
              Automatic captions and translations can contain mistakes. Qur’an verses are always shown from the verified text. Khutbahs are saved only on this device.
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---- start screen ---------------------------------------------------------------
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: 'Listen with my phone' }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <View style={[styles.hero, { backgroundColor: t.hero }]}>
          <Pattern color={t.gold} opacity={0.2} />
          <View style={[column, { alignItems: 'center', gap: 14, paddingHorizontal: 20 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Start listening" onPress={start} style={({ pressed }) => [styles.bigBtn, shadow, { backgroundColor: t.gold, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
              <Icon name={source === 'mic' ? 'mic' : 'play'} size={44} color="#1C1608" />
            </Pressable>
            <Display style={{ color: t.heroText, fontSize: 26, textAlign: 'center' }}>{phase === 'stopped' ? 'Start a new khutbah' : source === 'mic' ? 'Tap to start listening' : 'Tap to play a sample khutbah'}</Display>
            <Text style={{ color: t.heroMuted, textAlign: 'center', lineHeight: 21, maxWidth: 460 }}>
              {source === 'mic'
                ? 'Hold your phone towards the speaker. The khutbah appears as one paragraph as the imam speaks, with your translation as a second paragraph. Verses, tafseer and notes come when you tap Stop.'
                : 'Plays a short khutbah as the microphone would hear it, so you can see the two paragraphs, verse detection, read-aloud and notes working.'}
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
        </View>

        <View style={[column, { paddingHorizontal: 14, gap: 14 }]}>
          {error && (
            <View style={[styles.note, { backgroundColor: t.goldSoft }]}>
              <Icon name="alert" size={18} color={t.gold} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={{ color: t.text, lineHeight: 20 }}>{error}</Text>
                {source === 'mic' && error !== FRAME_BLOCKED && (
                  <Pressable onPress={() => setError(null)} accessibilityRole="button">
                    <Text style={{ color: t.accent, fontWeight: '700' }}>Try again →</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          <Text style={{ color: t.muted, textAlign: 'center', padding: 20, lineHeight: 21 }}>The khutbah will appear here as one Arabic paragraph, with your translation as a second paragraph.</Text>

          <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 8 }}>
            Automatic captions and translations can contain mistakes. Qur’an verses are always shown from the verified text. Khutbahs are saved only on this device.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** Each verse kept only on the first sentence it appears in (a verse can span several sentences). */
function dedupeVerses(sentences: Sentence[]): Sentence[] {
  const seen = new Set<string>();
  return sentences.map((s) => {
    const verses = (s.verses ?? []).filter((v) => !seen.has(v.key));
    verses.forEach((v) => seen.add(v.key));
    return { ...s, verses: verses.length ? verses : undefined };
  });
}

/** Verses quoted in the khutbah, each once, in the order they were heard. */
function uniqueVerses(sentences: Sentence[]) {
  const seen = new Set<string>();
  const out: Verse[] = [];
  for (const s of sentences)
    for (const v of s.verses ?? [])
      if (!seen.has(v.key)) {
        seen.add(v.key);
        out.push(v);
      }
  return out;
}

/** The imam's words: Arabic right-to-left in the Arabic font, other languages as translation text. */
function SpokenText({ lang, size, children }: { lang: SpeakerLanguage; size: number; children: ReactNode }) {
  return lang === 'ar' ? <ArabicText size={size}>{children}</ArabicText> : <TranslationText lang={lang} size={size * 0.75}>{children}</TranslationText>;
}

/** A labelled paragraph. While live it fills its share of the screen and follows the newest words. */
function Panel({ label, children, live, note }: { label: string; children: ReactNode; live?: boolean; note?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: t.card, borderColor: t.border }, live && { flex: 1 }]}>
      <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>{label.toUpperCase()}</Text>
      {note}
      {live ? <FollowScroll>{children}</FollowScroll> : children}
    </View>
  );
}

/** Scrolls with the newest words; scrolling up to reread stops following until "Jump to live". */
function FollowScroll({ children }: { children: ReactNode }) {
  const t = useTheme();
  const ref = useRef<ScrollView>(null);
  const following = useRef(true);
  const lastY = useRef(0);
  const [off, setOff] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={ref}
        scrollEventThrottle={100}
        onContentSizeChange={() => following.current && ref.current?.scrollToEnd({ animated: false })}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          const y = contentOffset.y;
          const atEnd = y + layoutMeasurement.height >= contentSize.height - 40;
          // New words make the text taller without moving it; only the listener scrolling UP stops following.
          if (y < lastY.current - 4 && !atEnd) {
            following.current = false;
            setOff(true);
          } else if (atEnd) {
            following.current = true;
            setOff(false);
          }
          lastY.current = y;
        }}>
        {children}
      </ScrollView>
      {off && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            following.current = true;
            setOff(false);
            ref.current?.scrollToEnd({ animated: true });
          }}
          style={[styles.jump, { backgroundColor: t.accent }]}>
          <Text style={{ color: t.accentText, fontWeight: '700', fontSize: 12 }}>Jump to live ↓</Text>
        </Pressable>
      )}
    </View>
  );
}

function QuranCard({ verse }: { verse: Verse }) {
  const t = useTheme();
  const { language } = useSettings();
  const tr = pickTranslation(verse.tr, language.code);
  return (
    <View style={[styles.card, shadow, { backgroundColor: t.card, borderColor: t.gold }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Icon name="book" size={16} color={t.gold} />
        <Text style={{ color: t.gold, fontWeight: '700' }}>Qur’an · {verse.surahName} {verse.key}</Text>
        <StatusBadge status="canonical" />
      </View>
      <ArabicText size={24} style={verse.uthmani ? { fontFamily: fonts.quran } : undefined}>
        {verse.uthmani || verse.ar}
      </ArabicText>
      <TranslationText lang={tr.fallback ? 'en' : language.code}>{tr.text}</TranslationText>
      <TafsirPreview verse={verse} />
      <StudyToggle verseKey={verse.key} />
    </View>
  );
}

/** The start of the verse's tafseer in the listener's language, shown right away after the khutbah. */
function TafsirPreview({ verse }: { verse: Verse }) {
  const t = useTheme();
  const { language } = useSettings();
  const info = TAFSIR[language.code] ?? TAFSIR.en;
  const tafsir = useData(() => data.tafsir(language.code, verse.surah), [language.code, verse.surah]);
  const [open, setOpen] = useState(false);
  const text = (tafsir.value?.[verse.ayah] ?? '').trim();
  if (tafsir.loading) return <Text style={{ color: t.faint, fontSize: 13 }}>Loading tafseer…</Text>;
  if (!text) return null;
  const long = text.length > 340;
  const shown = long && !open ? `${text.slice(0, 320).replace(/\s+\S*$/, '')}…` : text;
  return (
    <View style={[styles.tafsir, { backgroundColor: t.goldSoft }]}>
      <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12, letterSpacing: 0.8 }}>TAFSEER · {info.name}</Text>
      <TranslationText lang={info.lang} size={15}>
        {shown}
      </TranslationText>
      {long && (
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button">
          <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>{open ? 'Show less' : 'Read more'}</Text>
        </Pressable>
      )}
    </View>
  );
}

function LevelMeter({ level }: { level: number }) {
  const t = useTheme();
  const bars = 15;
  const on = level > 0.08;
  return (
    <View style={{ alignItems: 'center', gap: 4, marginTop: 6 }} accessibilityLabel={on ? 'Hearing sound' : 'Quiet'}>
      <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center', height: 22 }}>
        {Array.from({ length: bars }, (_, i) => (
          <View key={i} style={{ width: 4, borderRadius: 2, height: 4 + 18 * level * Math.sin((Math.PI * (i + 0.5)) / bars), backgroundColor: on ? t.gold : 'rgba(255,255,255,0.25)' }} />
        ))}
      </View>
      <Text style={{ color: t.heroMuted, fontSize: 11 }}>{on ? 'Hearing sound' : 'Quiet · hold the phone towards the speaker'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 26, paddingBottom: 26, overflow: 'hidden', borderBottomLeftRadius: 30, borderBottomRightRadius: 30, marginBottom: 16 },
  heroSmall: { paddingTop: 14, paddingBottom: 14, marginBottom: 12 },
  panels: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 12, gap: 12 },
  panel: { borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 8 },
  jump: { position: 'absolute', bottom: 6, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  done: { borderWidth: 1, borderRadius: 22, padding: 20, gap: 10, alignItems: 'center' },
  bigBtn: { width: 130, height: 130, borderRadius: 65, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 10, borderRadius: 16, padding: 14 },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 18, gap: 10 },
  tafsir: { borderRadius: 14, padding: 12, gap: 6 },
});
