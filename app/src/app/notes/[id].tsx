import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';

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
import { speakLine, speakTranslation, stopSpeaking } from '@/lib/speech';
import { fonts, radius, useTheme } from '@/lib/theme';

type Tab = 'notes' | 'transcript' | 'verses';

export default function NotesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { language } = useSettings();
  const [k, setK] = useState<SavedKhutbah | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('notes');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    getSaved(id).then((x) => {
      setK(x ?? null);
      setNote(x?.note ?? '');
    });
  }, [id]);

  const analysis = k?.analysis;
  const needsAnalysis = !!k && (!analysis || analysis.lang !== language.code);

  useEffect(() => {
    if (!k || !needsAnalysis || busy) return;
    setBusy(true);
    analyseKhutbah(k, language.code, language.code === 'ur-Latn' ? 'Roman Urdu' : language.label)
      .then(async (a) => {
        await updateSaved(k.id, { analysis: a });
        setK((cur) => (cur ? { ...cur, analysis: a } : cur));
      })
      .finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k?.id, needsAnalysis]);

  useEffect(() => () => stopSpeaking(), []);

  if (k === undefined) return <ActivityIndicator color={t.accent} style={{ margin: 40 }} />;
  if (!k) return <Empty>This khutbah isn’t saved on this device.</Empty>;

  const verses = k.lines.flatMap((l) => l.verses ?? []).filter((v, i, all) => all.findIndex((x) => x.key === v.key) === i);
  const when = new Date(k.startedAt);
  const topic = JUMUAH_TOPICS.find((x) => analysis?.topics.includes(x.slug));

  const readAll = () => {
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    setReading(true);
    k.lines.forEach((l) => {
      if (Object.keys(l.tr).length) speakTranslation(l.tr, language.code);
      else (l.verses ?? []).forEach((v) => speakTranslation(v.tr, language.code));
    });
  };

  const share = () => {
    if (!analysis) return;
    const text = [
      analysis.title,
      `${k.mosque ?? ''} ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`.trim(),
      '',
      analysis.summary,
      '',
      'Key lessons:',
      ...analysis.lessons.map((l) => `• ${l}`),
      '',
      `This week: ${analysis.action}`,
      verses.length ? `\nVerses: ${verses.map((v) => v.key).join(', ')}` : '',
    ].join('\n');
    Share.share({ message: text }).catch(() => {});
  };

  const remove = async () => {
    await deleteSaved(k.id);
    router.back();
  };

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Khutbah notes' }} />
      <ScreenHero dark kicker={`${when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${k.mosque ? ` · ${k.mosque}` : ''}`} title={analysis?.title ?? k.title} intro={`${formatClock(k.endedAt - k.startedAt)} · ${k.lines.length} lines · ${verses.length} verses quoted`}>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
          <Button kind="gold" icon={reading ? 'stop' : 'volume'} label={reading ? 'Stop reading' : 'Listen in my language'} onPress={readAll} />
          <Button kind="secondary" icon="share" label="Share notes" onPress={share} />
        </View>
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
                <SectionTitle>Summary</SectionTitle>
                <Card>
                  <TranslationText lang={analysis.lang} size={16}>{analysis.summary}</TranslationText>
                </Card>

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

                <SectionTitle>Act on it this week</SectionTitle>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!k.actionDone }}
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

                <SectionTitle>Reflect</SectionTitle>
                <Card style={{ gap: 12 }}>
                  {analysis.questions.map((q, i) => (
                    <TranslationText key={i} lang={analysis.lang} size={15}>{`• ${q}`}</TranslationText>
                  ))}
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    onBlur={() => updateSaved(k.id, { note })}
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
                <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
                  {analysis.source === 'claude'
                    ? 'Notes written by AI from the transcript. Check anything important with your imam.'
                    : 'Quick notes made on this device from the translation and the verses quoted. With an internet connection the app writes a fuller summary.'}
                </Text>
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
