import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Dots, LanguageTabs, LiveFooter, LiveHeader, LiveLine, LiveNote, type LineTranslation, type ListenView } from '@/components/live-session';
import { useT } from '@/lib/i18n';
import { FollowScroll, LiveArabic, LiveTranslation, Panel, translationPending } from '@/components/live-text';
import { Text } from '@/components/text';
import { Button, column } from '@/components/ui';
import { StudyToggle } from '@/components/verse-study';
import { pickTranslation, useSettings } from '@/lib/languages';
import { quran } from '@/lib/library';
import { formatClock, saveKhutbah } from '@/lib/sessions';
import { speakTranslation, stopSpeaking } from '@/lib/speech';
import { useLiveCaptions } from '@/lib/use-live-captions';
import { useTheme } from '@/lib/theme';
import type { Segment } from '@/lib/types';

const STATUS_TEXT = { connecting: 'Connecting…', waiting: 'Waiting', live: 'LIVE', ended: 'Ended', reconnecting: 'Reconnecting…', error: 'Unavailable' };

export default function Live() {
  useEffect(() => {
    activateKeepAwakeAsync('live').catch(() => {});
    return () => {
      deactivateKeepAwake('live').catch(() => {});
    };
  }, []);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { language, settings, update: updateSettings } = useSettings();
  const view: ListenView = settings.listenView ?? 'both';
  const setView = (v: ListenView) => updateSettings({ listenView: v });
  const { code } = useLocalSearchParams<{ code: string }>();
  // DEMO01 replays a recorded sample; say so plainly so nobody thinks it is hearing them.
  const isDemo = String(code).toUpperCase() === 'DEMO01';
  const T = useT();
  const live = useLiveCaptions(code);
  const { width } = useWindowDimensions();
  const [readAloud, setReadAloud] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const started = useRef(Date.now());
  const wentLive = useRef(false);
  const pausedFor = useRef({ total: 0, since: 0 });
  const [now, setNow] = useState(Date.now());
  const spoken = useRef(new Set<number>());

  // The clock starts when the khutbah does for this listener, not while waiting for the next one.
  useEffect(() => {
    if (live.status !== 'live' || wentLive.current) return;
    wentLive.current = true;
    started.current = Date.now();
    setNow(started.current);
  }, [live.status]);

  const ticking = live.status === 'live' || live.status === 'reconnecting';
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [ticking]);

  // Read each new sentence aloud in the listener's language, once its translation is there
  // (a mosque broadcast sends the Arabic first and the translation a moment later).
  useEffect(() => {
    live.finals.forEach((s) => {
      if (spoken.current.has(s.id)) return;
      if (!s.recited && !s.tr[language.code] && !s.done) return;
      spoken.current.add(s.id);
      if (!readAloud || live.paused) return;
      if (s.recited) s.verses?.forEach((v) => speakTranslation(v.tr, language.code));
      else if (Object.keys(s.tr).length) speakTranslation(s.tr, language.code);
    });
  }, [live.finals, readAloud, live.paused, language.code]);

  useEffect(() => () => stopSpeaking(), []);

  // Stop and the automatic save at the end can both ask to save: the khutbah is saved once.
  const saving = useRef<Promise<string | null> | null>(null);
  const save = (finals: Segment[]): Promise<string | null> => {
    if (saving.current) return saving.current;
    if (savedId || !finals.length) return Promise.resolve(savedId);
    saving.current = saveOnce(finals).catch((e) => {
      saving.current = null;
      throw e;
    });
    return saving.current;
  };
  const saveOnce = async (finals: Segment[]) => {
    const end = Date.now();
    // The saved length leaves out pauses, like the clock on screen.
    const pauses = pausedFor.current.total + (live.paused ? end - pausedFor.current.since : 0);
    const id = await saveKhutbah({
      title: live.session?.title ?? 'Khutbah',
      mosque: live.session?.mosque,
      source: 'live',
      startedAt: started.current + pauses,
      endedAt: end,
      lines: finals.map((s) => ({
        ar: s.ar,
        tr: s.tr,
        refs: s.refs?.map((r) => r.label) ?? s.verses?.map((v) => `${v.surahName ? `${v.surahName} ` : ''}${v.key}`),
        verses: [...new Set([...(s.refs?.flatMap((r) => (r.key ? [r.key] : [])) ?? []), ...(s.verses?.map((v) => v.key) ?? [])])]
          .filter((key) => quran.verses[key])
          .map((key) => {
            const v = quran.verses[key];
            return { key, surahName: v.surahName, ar: v.ar, tr: v.tr };
          }),
      })),
    });
    setSavedId(id);
    return id;
  };

  // A khutbah that ends while you follow it is saved automatically. One opened after it ended
  // (from the library or an old link) is only saved when you ask.
  const followedLive = useRef(false);
  if (live.status === 'live') followedLive.current = true;
  useEffect(() => {
    if (live.status === 'ended' && followedLive.current && live.finals.length && !savedId) save(live.finals).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.status]);

  const stop = async () => {
    stopSpeaking();
    live.stop();
    const id = await save(live.finals);
    if (id) router.replace({ pathname: '/notes/[id]', params: { id } });
    else router.back();
  };

  const togglePause = () => {
    if (live.paused) {
      pausedFor.current.total += Date.now() - pausedFor.current.since;
      live.resume();
    } else {
      pausedFor.current.since = Date.now();
      stopSpeaking();
      live.pause();
    }
  };

  const elapsed = formatClock(now - started.current - pausedFor.current.total - (live.paused ? now - pausedFor.current.since : 0));

  const ended = live.status === 'ended';
  const waiting = live.status === 'waiting';
  const wide = width >= 900;
  const arabicLabel = T('Khutbah · Arabic');
  const translationLabel = `${T('Translation')} · ${language.label}`;
  // Verses quoted, each once, for after the khutbah (broadcast sentences carry them; the sample carries references).
  const verseKeys = [...new Set(live.finals.flatMap((s) => [...(s.verses?.map((v) => v.key) ?? []), ...(s.refs?.flatMap((r) => (r.key ? [r.key] : [])) ?? [])]))];

  const tag = live.paused
    ? { label: T('PAUSED'), tone: 'quiet' as const }
    : live.status === 'live'
      ? live.session?.onHold
        ? { label: T('ON HOLD'), tone: 'warn' as const }
        : { label: isDemo ? T('SAMPLE') : 'LIVE', tone: 'live' as const }
      : { label: T(STATUS_TEXT[live.status]).toUpperCase(), tone: live.status === 'reconnecting' ? ('warn' as const) : ('quiet' as const) };

  // The khutbah sentence by sentence: the Arabic (verses in the verified text), the translation beneath.
  // Each recited verse's verified translation is shown once; a sentence still being translated shows dots.
  const seen = new Set<string>();
  const lines = live.finals.map((s) => {
    const own = s.recited ? null : pickTranslation(s.tr, language.code);
    const ownText = own?.text.trim() ?? '';
    let translations: LineTranslation[] = [];
    if (ownText) translations = [{ key: 'tr', text: ownText }];
    else if (s.recited || s.done) {
      const verses = (s.verses ?? []).filter((v) => !seen.has(v.key));
      verses.forEach((v) => seen.add(v.key));
      translations = verses.map((v) => ({ key: v.key, text: pickTranslation(v.tr, language.code).text.trim(), quran: true, ref: v.key }));
    }
    const hasQuran = !!s.pieces?.some((p) => p.quran);
    return (
      <LiveLine
        key={s.id}
        spoken={view === 'translation' ? null : s.pieces?.length ? s.pieces.map((p) => ({ text: p.text, quran: !!p.quran })) : [{ text: s.ar }]}
        spokenLang="ar"
        verseRefs={hasQuran ? (s.verses?.map((v) => `${v.surahName ? `${v.surahName} ` : ''}${v.key}`) ?? s.refs?.map((r) => r.label)) : undefined}
        translations={view === 'spoken' ? null : translations}
        lang={own?.fallback && ownText ? 'en' : language.code}
        pending={translationPending(s, language.code)}
        stop="."
      />
    );
  });
  const following = live.status === 'live' && !live.paused;

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: live.session?.mosque ?? 'Live', headerShown: false }} />
      <LiveHeader title={live.session?.mosque ?? live.session?.title ?? T('Live khutbah')} subtitle={live.session?.mosque ? live.session?.title : T('Khutbah · Arabic')} tag={tag} top={insets.top}>
        <LanguageTabs available={live.session?.languages} />
      </LiveHeader>
      {isDemo && !ended && (
        <LiveNote>{T('This is a recorded sample khutbah. It plays the same words every time and does not use your microphone. To follow a real khutbah, join your masjid’s code or use Listen with my phone.')}</LiveNote>
      )}

      {live.error ? (
        <View style={{ gap: 4 }}>
          <LiveNote tone="warn">{live.error}</LiveNote>
          <View style={{ alignItems: 'center', paddingTop: 8 }}>
            <Button label={T('Enter another code')} icon="scan" kind="secondary" onPress={() => router.replace('/join')} />
          </View>
        </View>
      ) : waiting ? (
        <View style={[styles.done, { backgroundColor: t.card, borderColor: t.border }]}>
          <Icon name="info" size={22} color={t.muted} />
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>{T(isDemo ? 'The sample has just finished' : 'This khutbah has ended')}</Text>
          <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>{T(isDemo ? 'It starts again here in a few seconds.' : 'The next one will show here when it starts.')}</Text>
        </View>
      ) : ended ? (
        <ScrollView contentContainerStyle={[column, { paddingHorizontal: 14, paddingBottom: 32 + insets.bottom, gap: 14 }]}>
          <View style={[styles.done, { backgroundColor: t.card, borderColor: t.gold, margin: 0 }]}>
            <Icon name="check" size={22} color={t.ok} />
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>Khutbah ended{savedId ? ' and saved' : ''}</Text>
            <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>
              {savedId || followedLive.current ? 'Your notes have the full transcript, the verses quoted, key lessons and one thing to act on this week.' : 'The transcript is below. Save it to keep it on this device with notes and lessons.'}
            </Text>
            {savedId ? (
              <Button label="See notes & lessons" icon="book" onPress={() => router.replace({ pathname: '/notes/[id]', params: { id: savedId } })} />
            ) : !followedLive.current && live.finals.length ? (
              <Button label="Save to my khutbahs" icon="bookmark" onPress={() => void save(live.finals).catch(() => {})} />
            ) : null}
          </View>
          <Panel label={arabicLabel}>
            <LiveArabic finals={live.finals} />
          </Panel>
          <Panel label={translationLabel}>
            <LiveTranslation finals={live.finals} lang={language.code} live empty="No translation." />
          </Panel>
          {verseKeys.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 17 }}>Qur’an in this khutbah · {verseKeys.length}</Text>
              {verseKeys.map((key) => (
                <StudyToggle key={key} verseKey={key} label={`${T('Words & tafseer')} · ${key}`} />
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <>
          {live.session?.onHold && !live.paused && <LiveNote tone="warn">The mosque has paused the broadcast. It continues here when they resume.</LiveNote>}
          {live.paused && <LiveNote>Paused. New words are held and appear when you press play.</LiveNote>}
          <View style={[styles.stream, { maxWidth: wide ? 900 : 720 }]}>
            <FollowScroll>
              <View style={styles.lines}>
                {lines}
                {live.partial ? (
                  view === 'translation' ? (
                    <Dots end={language.code === 'ur'} />
                  ) : (
                    <LiveLine spoken={[{ text: live.partial }]} spokenLang="ar" partial translations={null} lang={language.code} />
                  )
                ) : null}
                {!live.finals.length && !live.partial && (
                  <Text style={{ color: t.muted, lineHeight: 22, textAlign: 'center', paddingVertical: 28 }}>{T(live.status === 'connecting' ? 'Connecting…' : 'Waiting for the imam to begin…')}</Text>
                )}
                {following && !live.partial && live.finals.length > 0 && <Dots end />}
              </View>
            </FollowScroll>
          </View>
        </>
      )}

      {!ended && !waiting && !live.error && (
        <LiveFooter
          paused={live.paused}
          onPause={togglePause}
          status={`${T(live.paused ? 'Paused' : isDemo ? 'Playing sample' : 'Following live')} · ${elapsed}`}
          indicator={
            live.status === 'reconnecting' ? (
              <Text style={{ color: t.gold, fontSize: 11.5 }}>{T('Reconnecting…')}</Text>
            ) : live.status === 'connecting' ? (
              <Text style={{ color: t.muted, fontSize: 11.5 }}>{T('Connecting…')}</Text>
            ) : (
              <Text numberOfLines={1} style={{ color: t.muted, fontSize: 11.5 }}>{T('Screen stays on')}</Text>
            )
          }
          active={following && !live.session?.onHold}
          activeLabel={T(isDemo ? 'Playing sample' : 'Following live')}
          hint={live.status === 'reconnecting' ? T('Reconnecting…') : live.status === 'connecting' ? T('Connecting…') : undefined}
          view={view}
          onView={setView}
          spokenName={T('Arabic')}
          readAloud={readAloud}
          onToggleRead={() => {
            if (readAloud) stopSpeaking();
            else {
              const last = live.finals.at(-1);
              if (last) speakTranslation(last.tr, language.code);
            }
            setReadAloud(!readAloud);
          }}
          onStop={stop}
          bottom={insets.bottom}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  done: { margin: 16, borderWidth: 1, borderRadius: 22, padding: 20, gap: 10, alignItems: 'center' },
  stream: { flex: 1, width: '100%', alignSelf: 'center' },
  lines: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 24, gap: 6 },
});
