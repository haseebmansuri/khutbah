import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { Display, Text } from '@/components/text';
import { ArabicText, Button, Card, column, Empty, SectionTitle, Segmented, StatusBadge, TranslationText } from '@/components/ui';
import { VerseRow } from '@/components/verse-row';
import { StudyToggle } from '@/components/verse-study';
import { analyseKhutbah } from '@/lib/analyse';
import { JUMUAH_TOPICS } from '@/lib/content/calendar';
import { pickTranslation, useSettings } from '@/lib/languages';
import { deleteSaved, formatClock, getSaved, updateSaved, type SavedKhutbah } from '@/lib/sessions';
import { speakTranslations, stopSpeaking } from '@/lib/speech';
import { fonts, radius, useTheme } from '@/lib/theme';

type Tab = 'notes' | 'transcript' | 'verses';

/** Asks before deleting. On the web too: react-native-web's Alert shows nothing there. */
function confirmDelete(onYes: () => void) {
  const title = 'Delete these notes?';
  const message = 'The transcript, notes and your own reflection will be removed from this device. This can’t be undone.';
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onYes },
  ]);
}

type WebNavigator = Navigator & { share?: (d: { title?: string; text: string }) => Promise<void> };

export default function NotesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { language } = useSettings();
  const [k, setK] = useState<SavedKhutbah | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('notes');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState('');
  const [shareNote, setShareNote] = useState('');
  // Counts read-aloud runs, so the end of a stopped run doesn't reset a new one.
  const readRun = useRef(0);
  // The reflection typed since it was last saved (null: nothing new), and whether the khutbah was deleted.
  const unsavedNote = useRef<string | null>(null);
  const deleted = useRef(false);
  // The khutbah and language notes were last made for on this visit, and the language now.
  const asked = useRef('');
  const langNow = useRef(language.code);
  langNow.current = language.code;

  useEffect(() => {
    getSaved(id).then((x) => {
      setK(x ?? null);
      setNote(x?.note ?? '');
    });
  }, [id]);

  const analysis = k?.analysis;

  useEffect(() => {
    if (!k) return;
    const key = `${k.id}:${language.code}`;
    const stale = !analysis || analysis.lang !== language.code;
    // Notes made on the device are made again once per visit: the app may now reach the AI, or make better ones itself.
    const redo = analysis?.source === 'device' && asked.current !== key;
    if (!stale && !redo) return;
    asked.current = key;
    setBusy(true);
    analyseKhutbah(k, language.code, language.code === 'ur-Latn' ? 'Roman Urdu' : language.label)
      .then(async (a) => {
        if (a.lang !== langNow.current || deleted.current) return;
        await updateSaved(k.id, { analysis: a });
        setK((cur) => (cur ? { ...cur, analysis: a } : cur));
      })
      .finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k?.id, analysis?.lang, analysis?.source, language.code]);

  useEffect(() => () => stopSpeaking(), []);

  // Save the reflection while typing (after a short pause), when the field loses focus,
  // when the screen closes, and when the page is hidden or reloaded.
  const saveNote = useCallback(() => {
    if (unsavedNote.current === null || deleted.current) return;
    updateSaved(id, { note: unsavedNote.current });
    unsavedNote.current = null;
  }, [id]);
  useEffect(() => {
    if (unsavedNote.current === null) return;
    const timer = setTimeout(saveNote, 600);
    return () => clearTimeout(timer);
  }, [note, saveNote]);
  useEffect(() => {
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    const onHide = () => {
      if (document.visibilityState === 'hidden') saveNote();
    };
    if (web) {
      window.addEventListener('pagehide', saveNote);
      document.addEventListener('visibilitychange', onHide);
    }
    return () => {
      saveNote();
      if (web) {
        window.removeEventListener('pagehide', saveNote);
        document.removeEventListener('visibilitychange', onHide);
      }
    };
  }, [saveNote]);
  const typeNote = (s: string) => {
    unsavedNote.current = s;
    setNote(s);
  };

  // "Copied" and other share messages go away after a few seconds.
  useEffect(() => {
    if (!shareNote) return;
    const timer = setTimeout(() => setShareNote(''), 5000);
    return () => clearTimeout(timer);
  }, [shareNote]);

  if (k === undefined) return <ActivityIndicator color={t.accent} style={{ margin: 40 }} />;
  if (!k) return <Empty>This khutbah isn’t saved on this device.</Empty>;

  const verses = k.lines.flatMap((l) => l.verses ?? []).filter((v, i, all) => all.findIndex((x) => x.key === v.key) === i);
  const when = new Date(k.startedAt);
  const topic = JUMUAH_TOPICS.find((x) => analysis?.topics.includes(x.slug));

  const readAll = () => {
    const run = ++readRun.current;
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    setReading(true);
    const lines = k.lines.flatMap((l) => (Object.keys(l.tr).length ? [l.tr] : (l.verses ?? []).map((v) => v.tr)));
    speakTranslations(lines, language.code, () => {
      if (readRun.current === run) setReading(false);
    });
  };

  const share = async () => {
    if (!analysis) return setShareNote('The notes are still being made. Try again in a moment.');
    const text = [
      `${analysis.title}\n${`${k.mosque ?? ''} ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`.trim()}`,
      analysis.summary,
      analysis.lessons.length ? ['Key lessons:', ...analysis.lessons.map((l) => `• ${l}`)].join('\n') : '',
      analysis.action ? `This week: ${analysis.action}` : '',
      verses.length ? `Verses: ${verses.map((v) => v.key).join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    if (Platform.OS !== 'web') return void Share.share({ message: text }).catch(() => {});
    // Browsers without the share sheet (desktop Firefox, some in-app browsers): copy instead.
    const nav = typeof navigator !== 'undefined' ? (navigator as WebNavigator) : null;
    if (nav?.share) {
      try {
        return await nav.share({ title: analysis.title, text });
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    try {
      if (!nav?.clipboard) throw new Error('no clipboard');
      await nav.clipboard.writeText(text);
      setShareNote('Copied. Paste it into WhatsApp or any app.');
    } catch {
      setShareNote('This browser can’t share or copy the notes.');
    }
  };

  const remove = () =>
    confirmDelete(async () => {
      deleted.current = true;
      unsavedNote.current = null;
      stopSpeaking();
      await deleteSaved(k.id);
      // Opened from a link or after a reload there is no screen to go back to.
      if (router.canGoBack()) router.back();
      else router.replace('/jumuah');
    });

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Khutbah notes' }} />
      <ScreenHero dark kicker={`${when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${k.mosque ? ` · ${k.mosque}` : ''}`} title={analysis?.title ?? k.title} intro={`${formatClock(k.endedAt - k.startedAt)} · ${k.lines.length} lines · ${verses.length} verses quoted`}>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
          <Button kind="gold" icon={reading ? 'stop' : 'volume'} label={reading ? 'Stop reading' : 'Listen in my language'} onPress={readAll} />
          <Button kind="secondary" icon="share" label="Share notes" onPress={share} />
        </View>
        {shareNote ? (
          <Text accessibilityLiveRegion="polite" aria-live="polite" style={{ color: t.heroText, fontSize: 14 }}>
            {shareNote}
          </Text>
        ) : null}
      </ScreenHero>

      <View style={[column, { paddingHorizontal: 18, gap: 12 }]}>
        <Segmented<Tab> value={tab} onChange={setTab} options={[{ value: 'notes', label: 'Notes' }, { value: 'transcript', label: 'Transcript' }, { value: 'verses', label: `Verses · ${verses.length}` }]} />

        {tab === 'notes' && (
          <>
            {busy && !analysis && (
              <Card style={{ alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color={t.accent} />
                <Text style={{ color: t.muted }}>Analysing the khutbah…</Text>
              </Card>
            )}
            {analysis && (
              <>
                {!analysis.summary && !analysis.lessons.length && (
                  <Card style={{ gap: 6 }}>
                    <Text style={{ color: t.text, fontWeight: '700' }}>Too little was heard for notes</Text>
                    <Text style={{ color: t.muted, lineHeight: 20 }}>The Transcript tab shows what was heard. You can still write your own notes below.</Text>
                  </Card>
                )}

                {analysis.summary ? (
                  <>
                    <SectionTitle>Summary</SectionTitle>
                    <Card>
                      <TranslationText lang={analysis.lang} size={16}>{analysis.summary}</TranslationText>
                    </Card>
                  </>
                ) : null}

                {analysis.lessons.length > 0 && (
                  <>
                    <SectionTitle>Key lessons</SectionTitle>
                    <Card style={{ gap: 14 }}>
                      {analysis.lessons.map((l, i) => (
                        <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                          <View style={[styles.num, { backgroundColor: t.goldSoft }]}>
                            <Text style={{ color: t.gold, fontWeight: '700' }}>{i + 1}</Text>
                          </View>
                          <TranslationText lang={analysis.lang} size={15} style={{ flex: 1 }}>{l}</TranslationText>
                        </View>
                      ))}
                    </Card>
                  </>
                )}

                {analysis.action ? (
                  <>
                    <SectionTitle>Act on it this week</SectionTitle>
                    {/* aria-checked, not accessibilityState: react-native-web only passes the aria form to the DOM. */}
                    <Pressable
                      accessibilityRole="checkbox"
                      aria-checked={!!k.actionDone}
                      onPress={() => {
                        updateSaved(k.id, { actionDone: !k.actionDone });
                        setK({ ...k, actionDone: !k.actionDone });
                      }}
                      style={[styles.action, { backgroundColor: k.actionDone ? t.accentSoft : t.card, borderColor: k.actionDone ? t.accent : t.border }]}>
                      <View style={[styles.box, { borderColor: t.accent, backgroundColor: k.actionDone ? t.accent : 'transparent' }]}>
                        {k.actionDone && <Icon name="check" size={16} color={t.accentText} />}
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <TranslationText lang={analysis.lang} size={16}>{analysis.action}</TranslationText>
                        <Text style={{ color: t.muted, fontSize: 12 }}>{k.actionDone ? 'Done, alhamdulillah' : 'Tap when you have done it'}</Text>
                      </View>
                    </Pressable>
                  </>
                ) : null}

                <SectionTitle>Reflect</SectionTitle>
                <Card style={{ gap: 12 }}>
                  {analysis.questions.map((q, i) => (
                    <TranslationText key={i} lang={analysis.lang} size={15}>{`• ${q}`}</TranslationText>
                  ))}
                  <TextInput
                    value={note}
                    onChangeText={typeNote}
                    onBlur={saveNote}
                    multiline
                    placeholder="Write your own notes…"
                    placeholderTextColor={t.faint}
                    style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.background, fontFamily: fonts.body }]}
                    accessibilityLabel="Your notes"
                  />
                </Card>

                {topic && (
                  <Card onPress={() => router.push({ pathname: '/calendar/[slug]', params: { slug: topic.slug } })} style={{ gap: 4 }}>
                    <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>LEARN MORE</Text>
                    <Display style={{ color: t.text, fontSize: 20 }}>{topic.title}</Display>
                    <Text style={{ color: t.muted }}>Ayat and points on this topic →</Text>
                  </Card>
                )}
                {(analysis.summary || analysis.lessons.length > 0) && (
                  <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
                    {analysis.source === 'claude'
                      ? 'Notes written by AI from the transcript. Check anything important with your imam.'
                      : 'Quick notes made on this device from the translation and the verses quoted. With an internet connection the app writes a fuller summary.'}
                  </Text>
                )}
              </>
            )}
          </>
        )}
      </View>

      {tab === 'transcript' && (
        <View style={[column, styles.list, { borderColor: t.border, marginTop: 12 }]}>
          {k.lines.map((l, i) =>
            Object.keys(l.tr).length ? (
              <VerseRow key={i} number={i + 1} ar={l.ar} tr={l.tr} shaded={i % 2 === 1} footer={l.verses?.length ? <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>Qur’an {l.verses.map((v) => v.key).join(', ')}</Text> : undefined} />
            ) : (
              <VerseRow key={i} number={i + 1} ar={l.ar} tr={l.verses?.length ? { [language.code]: l.verses.map((v) => pickTranslation(v.tr, language.code).text).join(' '), en: l.verses.map((v) => v.tr.en).join(' ') } : undefined} shaded={i % 2 === 1} footer={l.verses?.length ? <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>Qur’an {l.verses.map((v) => v.key).join(', ')}</Text> : undefined} />
            ),
          )}
        </View>
      )}

      {tab === 'verses' && (
        <View style={[column, { paddingHorizontal: 18, gap: 12, marginTop: 12 }]}>
          {!verses.length && <Text style={{ color: t.muted }}>No Qur’an verses were recognised in this khutbah.</Text>}
          {verses.map((v) => {
            const tr = pickTranslation(v.tr, language.code);
            const [s, a] = v.key.split(':');
            return (
              <Card key={v.key} onPress={() => router.push({ pathname: '/quran/[n]', params: { n: s, ayah: a } })} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Text style={{ color: t.gold, fontWeight: '700' }}>{v.surahName} {v.key}</Text>
                  <StatusBadge status="canonical" />
                </View>
                <ArabicText size={24}>{v.ar}</ArabicText>
                <TranslationText lang={tr.fallback ? 'en' : language.code}>{tr.text}</TranslationText>
                <StudyToggle verseKey={v.key} />
                <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>Read in the surah →</Text>
              </Card>
            );
          })}
        </View>
      )}

      <Pressable onPress={remove} accessibilityRole="button" style={{ alignSelf: 'center', padding: 16, marginTop: 12, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        <Icon name="close" size={16} color={t.faint} />
        <Text style={{ color: t.faint, fontWeight: '700' }}>Delete from this device</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  action: { flexDirection: 'row', gap: 14, alignItems: 'center', borderWidth: 1, borderRadius: radius.lg, padding: 16 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 90, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, overflow: 'hidden' },
});
