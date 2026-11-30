import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack, useFocusEffect, useNavigation } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
// Span: plain text inside a paragraph, inheriting its font (the app's Text would reset it to the body font).
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text as Span, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ListenControls } from '@/components/listen-controls';
import { Pattern } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { ArabicText, Button, column, Segmented, StatusBadge, toggleState, TranslationText } from '@/components/ui';
import { StudyToggle } from '@/components/verse-study';
import { data, TAFSIR, useData } from '@/lib/data';
import { FRAME_BLOCKED, inFrame, listenToSample, listenWithMic, micSupported, phoneBrowser, SAMPLE_KHUTBAH, SPEAKER_LANGUAGES, type SpeakerLanguage, type Stop } from '@/lib/listener';
import { pickTranslation, TEXT_SIZES, useSettings, type TextSize } from '@/lib/languages';
import { END_SILENCE_MS, endSignal, MIN_KHUTBAH_MS } from '@/lib/khutbah-end';
import { phrasebookMatch } from '@/lib/phrasebook';
import { formatClock, getSaved, saveKhutbah } from '@/lib/sessions';
import { speakTranslation, stopSpeaking } from '@/lib/speech';
import { canShareText, flush, track } from '@/lib/telemetry';
import { translateLine } from '@/lib/translate';
import { detectVerses, type Piece, type Verse } from '@/lib/verse-detect';
import { warmVerses } from '@/lib/verse-match';
import { diacritize, prepareDiacritizer } from '@/lib/tashkeel';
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
  /** The heard words with harakat added on the device, word for word (only when the listener turned it on). */
  vowelled?: string[];
};
type Source = 'mic' | 'sample';
type Phase = 'idle' | 'listening' | 'paused' | 'stopped';

/** How each spoken language ends a sentence. */
const STOP: Record<string, string> = { ar: '.', ur: '۔', hi: '।', en: '.' };

/** One listening session's diagnostics (lib/telemetry.ts). */
const newStats = () => ({
  started: 0,
  reported: false,
  firstWordMs: 0,
  words: 0,
  sentences: 0,
  reconnects: 0,
  speechErrors: {} as Record<string, number>,
  verses: new Set<string>(),
  phrasebook: 0,
  model: 0,
  arabicOnly: 0,
  translateMs: [] as number[],
});
type ListenView = 'both' | 'spoken' | 'translation';
const endsSentence = (s: string) => /[.!?؟۔।"”’)\]﴾﴿:;,،…]$/.test(s.trim());

export default function Listen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { language, settings, update: updateSettings } = useSettings();
  const view = settings.listenView ?? 'both';
  const harakatRef = useRef(settings.harakat);
  harakatRef.current = !!settings.harakat;
  const setView = (v: ListenView) => updateSettings({ listenView: v });
  const [shareNote, setShareNote] = useState<string | null>(null);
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
  // Diagnostics for this session (sent once when it ends; see lib/telemetry.ts).
  const stats = useRef(newStats());
  /** Set while the screen itself stops the recogniser (Pause, Stop), so that isn't reported as an error. */
  const halting = useRef(false);
  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;
  const partialRef = useRef(partial);
  partialRef.current = partial;
  /** Sentences whose text is final (a verse snapped to the verified text): a late machine translation is not applied. */
  const lockedIds = useRef(new Set<number>());
  /** The saved khutbah: its id, 'saving' while it is written, or 'deleted' once removed from the notes page. */
  const saved = useRef<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const navigation = useNavigation();
  const listening = phase === 'listening';
  const active = phase === 'listening' || phase === 'paused';
  const wide = width >= 900;
  const spoken = source === 'sample' ? 'ar' : speaker;
  const spokenShort = SPEAKER_LANGUAGES.find((l) => l.code === spoken)?.label ?? 'Arabic';

  // Index the Qur'an while the listener is still on the start screen, so the first sentence isn't kept waiting.
  useEffect(() => warmVerses(), []);
  // Harakat for the imam's own words: fetch the model (about 22 MB, once) while still on the start screen.
  useEffect(() => {
    if (settings.harakat) void prepareDiacritizer();
  }, [settings.harakat]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      // The closing words were heard and the imam has gone quiet: the khutbah is over.
      if (closingAt.current && Date.now() - lastWordAt.current > END_SILENCE_MS) autoStop.current();
    }, 500);
    activateKeepAwakeAsync('listen').catch(() => {});
    // The browser drops the screen lock when the listener switches apps; take it again on return.
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const onVisible = () => {
      if (document.visibilityState === 'visible') activateKeepAwakeAsync('listen').catch(() => {});
    };
    if (web) document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      if (web) document.removeEventListener('visibilitychange', onVisible);
      deactivateKeepAwake('listen').catch(() => {});
    };
  }, [active]);

  // The screen closes (browser back, a link, the header arrow): stop, and keep what was heard.
  useEffect(
    () => () => {
      leave.current();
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
    if (patch.locked) lockedIds.current.add(id);
    setSentences((ss) => ss.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    if (patch.tr || patch.shown?.length) speak(patch);
  };

  /** A machine translation arrived; it never replaces a verified verse translation. */
  const translated = (id: number, patch: Partial<Sentence>) => {
    // Decided here, not inside the state update: React runs that later, so it can't tell us whether to read aloud.
    if (lockedIds.current.has(id)) return;
    setSentences((ss) => ss.map((s) => (s.id === id && !s.locked ? { ...s, ...patch } : s)));
    if (patch.tr) speak(patch);
  };

  /**
   * Harakat on the imam's own words, made on the device. Verified text (Qur'an pieces, khutbah formulas
   * said word for word) keeps priority: the vowelled words are only used where the paragraph shows his words.
   */
  const addHarakat = async (id: number, ar: string) => {
    if (!harakatRef.current) return;
    const out = await diacritize(ar, { minProb: 0.9 });
    const heard = ar.split(/\s+/).filter(Boolean);
    const words = out?.split(/\s+/).filter(Boolean);
    // Word for word, or not at all: a different word count means the two can't be lined up safely.
    if (!words || words.length !== heard.length) return;
    setSentences((ss) => ss.map((s) => (s.id === id ? { ...s, vowelled: words } : s)));
  };

  const onFinal = async (ar: string, known?: Record<string, string>) => {
    if (!ar) return;
    const id = nextId.current++;
    sampleLine.current += 1;
    const from: SpeakerLanguage = known ? 'ar' : speakerRef.current;
    const fromLabel = SPEAKER_LANGUAGES.find((l) => l.code === from)?.label ?? 'Arabic';
    setSentences((ss) => [...ss, { id, ar, lang: from, status: 'working' }]);
    if (from === 'ar') void addHarakat(id, ar);
    const context = history.current.slice();
    history.current.push(ar);
    lastWordAt.current = Date.now();
    const finalAt = Date.now();
    stats.current.sentences += 1;
    stats.current.words += ar.split(/\s+/).filter(Boolean).length;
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
      if (d.kind !== 'none') d.verses.forEach((v) => (mine.verseKeys.add(v.key), stats.current.verses.add(v.key)));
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
    if (known) {
      // The sample's lines come with their translations; a formula among them still gets its verified vowels.
      const formula = phrasebookMatch(ar);
      if (formula?.ar) update(id, { pieces: [{ text: formula.ar }] });
      return translated(id, { tr: known, status: 'done' });
    }
    // Known khutbah formulas are translated on the device, instantly and offline.
    // Said word for word, the Arabic is shown fully vowelled (zabar, zer, pesh…) from the phrasebook.
    const formula = phrasebookMatch(ar);
    if (formula) {
      stats.current.phrasebook += 1;
      return translated(id, { tr: formula.tr, ...(formula.ar ? { pieces: [{ text: formula.ar }] } : {}), status: 'done' });
    }
    const lang = langRef.current;
    if (lang.code === 'ur-Latn') {
      // Roman Urdu is read aloud from the Urdu-script version by an Urdu voice, so fetch both.
      const [roman, urdu] = await Promise.all([translateLine(ar, 'Roman Urdu (Urdu in Latin letters)', context, 'Arabic', 'ur-Latn'), translateLine(ar, 'Urdu', context, 'Arabic', 'ur')]);
      countTranslation(!!roman, finalAt);
      return translated(id, roman ? { tr: { 'ur-Latn': roman, ...(urdu ? { ur: urdu } : {}) }, status: 'done' } : { status: 'arabic-only' });
    }
    const text = await translateLine(ar, lang.label, context, 'Arabic', lang.code);
    countTranslation(!!text, finalAt);
    translated(id, text ? { tr: { [lang.code]: text }, status: 'done' } : { status: 'arabic-only' });
  };

  const countTranslation = (ok: boolean, since: number) => {
    if (ok) {
      stats.current.model += 1;
      stats.current.translateMs.push(Date.now() - since);
    } else stats.current.arabicOnly += 1;
  };

  /** Sends this session's diagnostics once, when it ends (and its text only with the listener's opt-in). */
  const reportEnd = (endedBy: 'user' | 'auto' | 'error' | 'sample-end') => {
    const s = stats.current;
    if (!s.started || s.reported) return;
    s.reported = true;
    const durationMs = Date.now() - s.started - clock.current.pausedTotal;
    const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    track('listen.end', {
      endedBy,
      source,
      engine: source === 'mic' ? 'web-speech' : 'sample',
      speaker: spoken,
      lang: langRef.current.code,
      durationMs,
      words: s.words,
      sentences: s.sentences,
      wordsPerMin: durationMs > 0 ? Math.round((s.words / durationMs) * 60000) : 0,
      firstWordMs: s.firstWordMs || null,
      reconnects: s.reconnects,
      speechErrors: s.speechErrors,
      verses: [...s.verses],
      phrasebook: s.phrasebook,
      modelTranslated: s.model,
      arabicOnly: s.arabicOnly,
      avgTranslateMs: avg(s.translateMs),
      endingDetected: !!closingAt.current || endedBy === 'auto',
      // Which browser, to tie missed words to a platform (stalls are in speechErrors.stall).
      phone: phoneBrowser(),
      browser: browserVersion(),
    });
    if (canShareText()) {
      const code = langRef.current.code;
      track('listen.text', { lang: code, sentences: sentencesRef.current.slice(0, 400).map((x) => ({ ar: x.ar, tr: x.tr?.[code] ?? null, verses: x.verses?.map((v) => v.key) })) });
    }
    void flush();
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
    // A sample stopped by Pause or Stop never calls ended(), so clear the flag for this new run.
    halting.current = false;
    setError(null);
    setReconnecting(false);
    setPhase('listening');
    const handlers = {
      partial: (text: string) => {
        if (text) {
          lastWordAt.current = Date.now();
          if (!stats.current.firstWordMs) stats.current.firstWordMs = Date.now() - stats.current.started;
        }
        setPartial(text);
      },
      final: (ar: string, known?: Record<string, string>) => void onFinal(ar, known),
      error: (m: string) => {
        setError(m);
        track('listen.error', { message: m.slice(0, 200) });
      },
      // Phones get no loudness meter: a second microphone stream can silence the recogniser there.
      level: phoneBrowser() ? undefined : setLevel,
      status: (s: 'listening' | 'reconnecting') => {
        if (s === 'reconnecting') stats.current.reconnects += 1;
        setReconnecting(s === 'reconnecting');
      },
      issue: (code: string) => {
        stats.current.speechErrors[code] = (stats.current.speechErrors[code] ?? 0) + 1;
      },
      ended: () => {
        stopRef.current = null;
        setPartial('');
        setLevel(0);
        setReconnecting(false);
        // Ended by itself (an error, or the sample played to the end), not by Pause or Stop.
        if (halting.current) halting.current = false;
        else reportEnd(source === 'sample' && sampleLine.current >= SAMPLE_KHUTBAH.length ? 'sample-end' : 'error');
        // A sample that plays to the end finishes like a real khutbah.
        setPhase((p) => {
          if (p !== 'listening') return p;
          // The sample played to the end, or listening failed after words were heard (another app took the
          // microphone): finish like a khutbah, so what was heard is shown and saved, not thrown away.
          if ((source === 'sample' && sampleLine.current >= SAMPLE_KHUTBAH.length) || sentencesRef.current.length || partialRef.current) {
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
    saved.current = null;
    lockedIds.current = new Set();
    setDeleted(false);
    history.current = [];
    previous.current = null;
    recent.current = [];
    sampleLine.current = 0;
    closingAt.current = null;
    lastMinute.current = [];
    setEnding(false);
    setEndedByItself(false);
    clock.current = { started: Date.now(), pausedTotal: 0, pausedAt: 0, ended: 0 };
    stats.current = { ...newStats(), started: Date.now() };
    track('listen.start', { source, speaker: spoken, lang: langRef.current.code, engine: source === 'mic' ? 'web-speech' : 'sample' });
    run();
  };

  const halt = () => {
    if (stopRef.current) halting.current = true;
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

  const stop = (by: 'user' | 'auto' = 'user') => {
    // The words on screen are part of the khutbah: the microphone hands them over itself; the sample doesn't.
    const unfinished = source === 'sample' ? partialRef.current : '';
    halt();
    if (unfinished) void onFinal(unfinished);
    stopSpeaking();
    if (phase === 'paused') clock.current.pausedTotal += Date.now() - clock.current.pausedAt;
    clock.current.ended = Date.now();
    reportEnd(by);
    closingAt.current = null;
    setEnding(false);
    setPhase('stopped');
  };
  // The khutbah ended (closing words, then silence; or the iqamah): stop and show the notes.
  autoStop.current = () => {
    if (phase !== 'listening') return;
    setEndedByItself(true);
    stop('auto');
  };

  /** Saves the khutbah once. The start time leaves out pauses, so every screen shows the same length. */
  const saveNow = (lines: Sentence[]) => {
    if (saved.current || !lines.length) return;
    saved.current = 'saving';
    const ended = clock.current.ended || Date.now();
    const listened = ended - clock.current.started - clock.current.pausedTotal;
    void saveKhutbah({
      title: source === 'sample' ? 'Sample khutbah' : 'Khutbah I listened to',
      source: source === 'sample' ? 'sample' : 'phone',
      startedAt: ended - listened,
      endedAt: ended,
      // A verse spread over several sentences is saved once.
      lines: dedupeVerses(lines).map((s) => ({ ar: s.ar, tr: s.tr ?? {}, verses: s.verses })),
    }).then((id) => {
      saved.current = id;
      setSavedId(id);
    });
  };

  // Save once the khutbah stops and its last sentences are translated.
  useEffect(() => {
    if (phase !== 'stopped' || sentences.some((s) => s.status === 'working')) return;
    saveNow(sentences);
  }, [phase, sentences]);

  // Leaving the screen (back button, swipe, a link) while listening keeps what was heard: stop and save it.
  // Kept in a ref so the listener, added once, always runs this render's version.
  const leave = useRef(() => {});
  leave.current = () => {
    const unfinished = partialRef.current;
    const lines = unfinished ? [...sentencesRef.current, { id: -1, ar: unfinished, lang: speakerRef.current, status: 'arabic-only' as const }] : sentencesRef.current;
    if (stopRef.current || phase === 'paused') {
      halt();
      stopSpeaking();
      if (phase === 'paused') clock.current.pausedTotal += Date.now() - clock.current.pausedAt;
      clock.current.ended = Date.now();
      reportEnd('user');
    }
    saveNow(lines);
  };
  useEffect(() => navigation.addListener('beforeRemove', () => leave.current()), [navigation]);

  // Closing or reloading the tab while listening: the browser asks first.
  useEffect(() => {
    if (!active || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const ask = (e: BeforeUnloadEvent) => {
      if (!sentencesRef.current.length && !partialRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [active]);

  // The khutbah was deleted on its notes page: say so here instead of linking to it.
  useFocusEffect(
    useCallback(() => {
      const id = saved.current;
      if (!id || id === 'saving' || id === 'deleted') return;
      getSaved(id).then((k) => {
        if (k || saved.current !== id) return;
        saved.current = 'deleted';
        setSavedId(null);
        setDeleted(true);
      });
    }, []),
  );

  const elapsedMs = (phase === 'stopped' ? clock.current.ended : phase === 'paused' ? clock.current.pausedAt : now) - clock.current.started - clock.current.pausedTotal;

  // ---- the two paragraphs -----------------------------------------------------
  const stopMark = STOP[spoken] ?? '.';
  const waiting = listening && !partial;
  // Recited Qur'an is shown in the verified text and mushaf font, in the verse colour; the imam's own
  // words as heard. A sentence ends with "." unless it ends inside or at the end of a verse.
  const quranStyle = { fontFamily: fonts.quran, color: t.quran };
  const spokenNodes = sentences.map((s) => {
    const parts = shownPieces(s);
    if (parts) {
      const endsInQuran = !!parts[parts.length - 1].quran;
      return (
        <Span key={s.id}>
          {parts.map((p, k) => (
            <Span key={k} style={p.quran ? quranStyle : undefined}>
              {(k ? ' ' : '') + p.text}
            </Span>
          ))}
          {endsInQuran ? ' ' : `${stopMark} `}
        </Span>
      );
    }
    const text = s.vowelled?.join(' ') ?? s.ar;
    return <Span key={s.id}>{(endsSentence(text) ? text : text + stopMark) + ' '}</Span>;
  });
  const sourceParagraph = (
    <SpokenText lang={spoken} size={24}>
      {spokenNodes}
      {partial ? <Span style={{ color: t.muted }}>{partial}</Span> : null}
      {waiting ? <Span style={{ color: t.faint }}>…</Span> : null}
    </SpokenText>
  );

  // The translation: the imam's sentences, and each verse once in its verified translation with its reference.
  const versesShown = new Set<string>();
  const translationNodes = sentences.flatMap((s): ReactNode[] => {
    if (s.tr) {
      const text = pickTranslation(s.tr, language.code).text.trim();
      return text ? [<Span key={s.id}>{(endsSentence(text) ? text : `${text}.`) + ' '}</Span>] : [];
    }
    // No translator for a sentence quoting a verse: at least the verse's verified translation is shown.
    const list = (s.shown?.length ? s.shown : s.status === 'arabic-only' ? (s.verses ?? []) : []).filter((v) => !versesShown.has(v.key));
    list.forEach((v) => versesShown.add(v.key));
    return list.map((v) => (
      <Span key={`${s.id}-${v.key}`}>
        <Span style={{ color: t.quran }}>{pickTranslation(v.tr, language.code).text.trim()}</Span>
        <Span style={{ color: t.faint, fontSize: 13 }}>{` (${v.key}) `}</Span>
      </Span>
    ));
  });
  const translating = sentences.some((s) => s.status === 'working') || (listening && !!partial);
  const noTranslator = sentences.some((s) => s.status === 'arabic-only');
  const translationParagraph =
    translationNodes.length || translating ? (
      <TranslationText lang={language.code} size={17}>
        {translationNodes}
        {translating ? <Span style={{ color: t.faint }}>…</Span> : null}
      </TranslationText>
    ) : (
      <Text style={{ color: t.faint, lineHeight: 22 }}>{active ? 'The translation appears here as the imam speaks.' : 'No translation.'}</Text>
    );
  const harakatNote =
    settings.harakat && spoken === 'ar' ? (
      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Harakat on the imam’s own words are added automatically and can be wrong. Qur’an verses and known formulas use the verified text.</Text>
    ) : null;
  const translatorNote = noTranslator ? <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Only Qur’an verses are translated here: other sentences need the app’s translation service.</Text> : null;

  // The khutbah as plain text: both paragraphs, the verses quoted and a link, ready for WhatsApp.
  const khutbahText = () => {
    const date = new Date(clock.current.started || Date.now()).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const said = sentences
      .map((x) => {
        const parts = shownPieces(x);
        const ar = parts ? parts.map((p) => p.text).join(' ') : (x.vowelled?.join(' ') ?? x.ar);
        return endsSentence(ar) || parts?.at(-1)?.quran ? ar : ar + stopMark;
      })
      .join(' ');
    const seen = new Set<string>();
    const meaning = sentences
      .flatMap((x) => {
        if (x.tr) {
          const text = pickTranslation(x.tr, language.code).text.trim();
          return text ? [endsSentence(text) ? text : `${text}.`] : [];
        }
        return (x.verses ?? []).filter((v) => !seen.has(v.key) && seen.add(v.key)).map((v) => `${pickTranslation(v.tr, language.code).text.trim()} (${v.key})`);
      })
      .join(' ');
    const refs = uniqueVerses(sentences).map((v) => `${v.surahName} ${v.key}`).join(', ');
    const link = Platform.OS === 'web' && typeof location !== 'undefined' ? `${location.origin}${location.pathname.replace(/\/listen\/?$/, '/')}` : '';
    return [`Khutbah · ${date}`, said, meaning && `${language.label}: ${meaning}`, refs && `Qur’an quoted: ${refs}`, link && `Follow a khutbah in your language: ${link}`].filter(Boolean).join('\n\n');
  };
  const shareKhutbah = async (copyOnly: boolean) => {
    const text = khutbahText();
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: { title?: string; text: string }) => Promise<void> }) : null;
    try {
      if (!copyOnly && Platform.OS !== 'web') return void (await Share.share({ message: text }));
      if (!copyOnly && nav?.share) return void (await nav.share({ title: 'Khutbah', text }));
      if (!nav?.clipboard) throw new Error('no clipboard');
      await nav.clipboard.writeText(text);
      setShareNote('Copied. Paste it into WhatsApp or any app.');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setShareNote('This browser couldn’t share or copy. Select the text below and copy it.');
    }
  };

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
              {readAloud ? (source === 'mic' ? ' · reading aloud: use earphones' : ' · reading aloud') : ''}
            </Text>
            {source === 'mic' && listening && (phoneBrowser() || Platform.OS !== 'web' ? <HearingWords on={now - lastWordAt.current < 2500} /> : <LevelMeter level={level} />)}
            <ReadingTools view={view} onView={setView} spokenName={spokenShort} size={settings.textSize} onSize={(textSize) => updateSettings({ textSize })} />
          </View>
        </View>
        {error && (
          <View style={[styles.note, { backgroundColor: t.goldSoft, marginHorizontal: 14, marginBottom: 10 }]}>
            <Icon name="alert" size={18} color={t.gold} />
            <Text style={{ color: t.text, lineHeight: 20, flex: 1 }}>{error}</Text>
          </View>
        )}
        <View style={[styles.panels, { flexDirection: wide ? 'row-reverse' : 'column', maxWidth: wide ? 1240 : 820 }]}>
          {view !== 'translation' && (
            <Panel label={spokenLabel} live note={harakatNote}>
              {sentences.length || partial ? sourceParagraph : <Text style={{ color: t.muted, lineHeight: 22 }}>{phase === 'paused' ? 'Paused.' : 'Waiting for the imam to begin…'}</Text>}
            </Panel>
          )}
          {view !== 'spoken' && (
            <Panel label={translationLabel} live note={translatorNote}>
              {translationParagraph}
            </Panel>
          )}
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
          onStop={() => stop('user')}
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
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{deleted ? 'Deleted from this device' : savedId ? 'Khutbah saved' : 'Saving…'} · {formatClock(elapsedMs)}</Text>
              {endedByItself && <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>The khutbah ended, so listening stopped by itself.</Text>}
              {error && <Text style={{ color: t.gold, textAlign: 'center', lineHeight: 20 }}>Listening stopped: {error} What was heard before that is saved.</Text>}
              {!deleted && <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>Your notes have a summary, key lessons, the verses quoted and one thing to act on this week.</Text>}
              {savedId && <Button label="See notes & lessons" icon="book" onPress={() => router.push({ pathname: '/notes/[id]', params: { id: savedId } })} />}
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                <Button label="Share" icon="share" kind="secondary" onPress={() => void shareKhutbah(false)} />
                {Platform.OS === 'web' && <Button label="Copy text" icon="copy" kind="secondary" onPress={() => void shareKhutbah(true)} />}
              </View>
              {shareNote && <Text style={{ color: t.muted, textAlign: 'center', fontSize: 13 }}>{shareNote}</Text>}
            </View>
            <Panel label={spokenLabel} note={harakatNote}>
              {sourceParagraph}
            </Panel>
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
                ? 'Sit near a loudspeaker and hold your phone towards it, without covering the microphone. The khutbah appears as one paragraph as the imam speaks, with your translation as a second paragraph. Verses, tafseer and notes come when you tap Stop.'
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
            <View style={{ width: '100%', maxWidth: 420, gap: 6 }}>
              <Text style={{ color: t.heroMuted, fontSize: 12, textAlign: 'center' }}>Show</Text>
              <Segmented<ListenView>
                value={view}
                onChange={setView}
                options={[
                  { value: 'both', label: 'Both' },
                  { value: 'spoken', label: spokenShort },
                  { value: 'translation', label: 'Translation' },
                ]}
              />
            </View>
            {spoken === 'ar' && (
              <View style={{ width: '100%', maxWidth: 420, gap: 6 }}>
                <Text style={{ color: t.heroMuted, fontSize: 12, textAlign: 'center' }}>Harakat on the imam’s own words</Text>
                <Segmented<'off' | 'on'>
                  value={settings.harakat ? 'on' : 'off'}
                  onChange={(v) => updateSettings({ harakat: v === 'on' })}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'on', label: 'Automatic' },
                  ]}
                />
                {settings.harakat && <Text style={{ color: t.heroMuted, fontSize: 11, textAlign: 'center', lineHeight: 16 }}>Added on this phone (a 22 MB download, once). They can be wrong; Qur’an and known formulas always use the verified text.</Text>}
              </View>
            )}
            {source === 'mic' && oldAndroidChrome() && (
              <Text style={{ color: t.gold, fontSize: 12, textAlign: 'center', lineHeight: 18, maxWidth: 420 }}>
                Update Chrome and the “Speech Recognition & Synthesis from Google” app in the Play Store: older versions stop listening after every sentence.
              </Text>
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
                {source === 'mic' && error !== FRAME_BLOCKED && micSupported() && (
                  <Pressable onPress={start} accessibilityRole="button">
                    <Text style={{ color: t.accent, fontWeight: '700' }}>Try again →</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {phase === 'stopped' && !error && <Text style={{ color: t.muted, textAlign: 'center', paddingTop: 12, lineHeight: 21 }}>Nothing was heard yet, so nothing was saved.</Text>}
          <Text style={{ color: t.muted, textAlign: 'center', padding: 20, lineHeight: 21 }}>The khutbah will appear here as one Arabic paragraph, with your translation as a second paragraph.</Text>

          <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 8 }}>
            Automatic captions and translations can contain mistakes. Qur’an verses are always shown from the verified text. Khutbahs are saved only on this device.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * The Arabic paragraph's pieces for a sentence holding Qur'an or a formula, with harakat added to the
 * imam's own words around a verse when the listener asked for it. Null for a sentence of his own words.
 * piecesFor() keeps his words only before and after the verse, so they map to the first and last heard words.
 */
function shownPieces(s: Sentence): Piece[] | null {
  if (!s.pieces?.length) return null;
  const v = s.vowelled;
  // A formula said word for word is already fully vowelled from the phrasebook.
  if (!v || !s.pieces.some((p) => p.quran)) return s.pieces;
  const last = s.pieces.length - 1;
  return s.pieces.map((p, k) => {
    if (p.quran || (k !== 0 && k !== last)) return p;
    const n = p.text.split(/\s+/).filter(Boolean).length;
    return { ...p, text: (k === 0 ? v.slice(0, n) : v.slice(v.length - n)).join(' ') };
  });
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

/** Phones have no loudness meter (it could silence the recogniser): this lights up while words arrive. */
function HearingWords({ on }: { on: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }} accessibilityLabel={on ? 'Hearing words' : 'Waiting for words'}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: on ? t.gold : 'rgba(255,255,255,0.25)' }} />
      <Text style={{ color: t.heroMuted, fontSize: 11 }}>{on ? 'Hearing words' : 'Waiting for words · hold the phone towards the speaker'}</Text>
    </View>
  );
}

/** While listening: which paragraphs to show, and the text size, without leaving the screen. */
function ReadingTools({ view, onView, spokenName, size, onSize }: { view: ListenView; onView: (v: ListenView) => void; spokenName: string; size: TextSize; onSize: (s: TextSize) => void }) {
  const t = useTheme();
  const i = TEXT_SIZES.indexOf(size);
  const views: { v: ListenView; label: string }[] = [
    { v: 'both', label: 'Both' },
    { v: 'spoken', label: spokenName },
    { v: 'translation', label: 'Translation' },
  ];
  const chip = (on: boolean) => [styles.tool, { borderColor: on ? t.gold : 'rgba(242,234,218,0.25)', backgroundColor: on ? 'rgba(217,184,106,0.22)' : 'transparent' }];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 }}>
      {views.map((x) => (
        <Pressable key={x.v} onPress={() => onView(x.v)} accessibilityRole="button" {...toggleState(view === x.v)} accessibilityLabel={`Show ${x.label === 'Both' ? 'both paragraphs' : x.label}`} style={chip(view === x.v)}>
          <Text style={{ color: view === x.v ? t.gold : t.heroText, fontSize: 12, fontWeight: '700' }}>{x.label}</Text>
        </Pressable>
      ))}
      <Pressable onPress={() => i > 0 && onSize(TEXT_SIZES[i - 1])} disabled={i <= 0} accessibilityRole="button" accessibilityLabel="Smaller text" style={[chip(false), i <= 0 && { opacity: 0.4 }]}>
        <Text style={{ color: t.heroText, fontSize: 12, fontWeight: '700' }}>A−</Text>
      </Pressable>
      <Pressable onPress={() => i < TEXT_SIZES.length - 1 && onSize(TEXT_SIZES[i + 1])} disabled={i >= TEXT_SIZES.length - 1} accessibilityRole="button" accessibilityLabel="Bigger text" style={[chip(false), i >= TEXT_SIZES.length - 1 && { opacity: 0.4 }]}>
        <Text style={{ color: t.heroText, fontSize: 15, fontWeight: '700' }}>A+</Text>
      </Pressable>
    </View>
  );
}

/** Chrome on Android before 157 ended speech recognition after every sentence (fixed in Chromium change 8523315). */
function oldAndroidChrome() {
  if (!phoneBrowser()) return false;
  const m = /Android.*Chrome\/(\d+)/.exec(navigator.userAgent ?? '');
  return !!m && Number(m[1]) < 157;
}

/** "Chrome 158 / Android 14" from the browser, for diagnostics. */
function browserVersion() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return Platform.OS;
  const ua = navigator.userAgent ?? '';
  const b = /(Edg|SamsungBrowser|CriOS|FxiOS|Firefox|Chrome|Version)\/(\d+)/.exec(ua);
  const os = /Android \d+/.exec(ua)?.[0] ?? /(?:iPhone|iPad); CPU (?:iPhone )?OS \d+/.exec(ua)?.[0] ?? /Windows|Mac OS X|Linux/.exec(ua)?.[0] ?? '';
  return `${b ? `${b[1] === 'Version' ? 'Safari' : b[1]} ${b[2]}` : 'other'}${os ? ` / ${os}` : ''}`;
}

const styles = StyleSheet.create({
  tool: { minHeight: 36, minWidth: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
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
