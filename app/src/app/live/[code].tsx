import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { LanguagePicker } from '@/components/language-picker';
import { ListenControls } from '@/components/listen-controls';
import { useT } from '@/lib/i18n';
import { ReferenceChips } from '@/components/reference-chips';
import { Text } from '@/components/text';
import { ArabicText, Button, column } from '@/components/ui';
import { VerseRow } from '@/components/verse-row';
import { StudyToggle } from '@/components/verse-study';
import { pickTranslation, useSettings } from '@/lib/languages';
import { quran } from '@/lib/library';
import { formatClock, saveKhutbah } from '@/lib/sessions';
import { speakLine, speakTranslation, stopSpeaking } from '@/lib/speech';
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
  const { language } = useSettings();
  const { code } = useLocalSearchParams<{ code: string }>();
  // DEMO01 replays a recorded sample; say so plainly so nobody thinks it is hearing them.
  const isDemo = String(code).toUpperCase() === 'DEMO01';
  const T = useT();
  const live = useLiveCaptions(code);
  const scroll = useRef<ScrollView>(null);
  const atBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const [focus, setFocus] = useState(false);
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

  // Read each new line aloud in the listener's language.
  useEffect(() => {
    live.finals.forEach((s) => {
      if (spoken.current.has(s.id)) return;
      spoken.current.add(s.id);
      if (readAloud && !live.paused) speakTranslation(s.tr, language.code);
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
        refs: s.refs?.map((r) => r.label),
        verses: s.refs
          ?.filter((r) => r.key && quran.verses[r.key])
          .map((r) => {
            const v = quran.verses[r.key!];
            return { key: r.key!, surahName: v.surahName, ar: v.ar, tr: v.tr };
          }),
      })),
    });
    setSavedId(id);
    return id;
  };

  // A khutbah that ends on its own is saved automatically.
  useEffect(() => {
    if (live.status === 'ended' && live.finals.length && !savedId) save(live.finals).catch(() => {});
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

  const jumpToLive = () => {
    atBottom.current = true;
    setShowJump(false);
    scroll.current?.scrollToEnd({ animated: true });
  };

  const isLive = live.status === 'live' && !live.paused;
  const statusPill = (
    <View style={[styles.pill, { backgroundColor: isLive ? t.live : t.border }]}>
      {isLive && <View style={styles.dot} />}
      <Text style={[styles.pillText, { color: isLive ? '#fff' : t.text }]}>{live.paused ? T('PAUSED') : isDemo && live.status === 'live' ? T('SAMPLE') : STATUS_TEXT[live.status]}</Text>
    </View>
  );
  const ended = live.status === 'ended';
  const waiting = live.status === 'waiting';

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen
        options={{
          title: live.session?.mosque ?? 'Live',
          headerShown: !focus,
          headerRight: () => (
            <Pressable onPress={() => setFocus(true)} accessibilityRole="button" accessibilityLabel="Focus mode" style={styles.headerBtn}>
              <Icon name="focus" size={20} color={t.accent} />
              <Text style={{ color: t.accent, fontWeight: '700' }}>Focus</Text>
            </Pressable>
          ),
        }}
      />

      {focus ? (
        <View style={[styles.focusBar, { paddingTop: insets.top + 8, backgroundColor: t.card, borderBottomColor: t.border }]}>
          {statusPill}
          <Text style={{ color: t.muted, flex: 1, fontSize: 13 }} numberOfLines={1}>Focus mode · screen stays on</Text>
          <Pressable onPress={() => setFocus(false)} accessibilityRole="button" accessibilityLabel="Exit focus mode" style={styles.headerBtn}>
            <Icon name="close" size={20} color={t.muted} />
          </Pressable>
        </View>
      ) : (
        <View style={column}>
          <View style={styles.statusRow}>
            {statusPill}
            <Text style={{ color: t.muted, flex: 1 }} numberOfLines={1}>{live.session?.title}</Text>
          </View>
          <LanguagePicker available={live.session?.languages} />
          {isDemo && (
            <View style={[styles.demoNote, { backgroundColor: t.goldSoft }]}>
              <Icon name="info" size={18} color={t.gold} />
              <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>
                {T('This is a recorded sample khutbah. It plays the same words every time and does not use your microphone. To follow a real khutbah, join your masjid’s code or use Listen with my phone.')}
              </Text>
            </View>
          )}
        </View>
      )}

      {live.error ? (
        <Text style={{ color: t.live, margin: 16 }}>{live.error}</Text>
      ) : (
        <ScrollView
          ref={scroll}
          contentContainerStyle={[column, { paddingBottom: 24 }]}
          scrollEventThrottle={100}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            const bottom = contentSize.height - contentOffset.y - layoutMeasurement.height < 120;
            atBottom.current = bottom;
            setShowJump(!bottom);
          }}
          onContentSizeChange={() => atBottom.current && scroll.current?.scrollToEnd({ animated: true })}>
          {live.finals.length === 0 && !live.partial && !ended && !waiting && <Text style={{ color: t.muted, textAlign: 'center', padding: 32 }}>Waiting for the imam to begin…</Text>}
          {waiting && (
            <View style={[styles.done, { backgroundColor: t.card, borderColor: t.border }]}>
              <Icon name="info" size={22} color={t.muted} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>{T(isDemo ? 'The sample has just finished' : 'This khutbah has ended')}</Text>
              <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>{T(isDemo ? 'It starts again here in a few seconds.' : 'The next one will show here when it starts.')}</Text>
            </View>
          )}
          {live.finals.map((s, i) => (
            <View key={s.id}>
              <VerseRow number={i + 1} ar={s.ar} tr={s.tr} shaded={i % 2 === 1} active={i === live.finals.length - 1 && !live.partial} footer={s.refs?.length ? <ReferenceChips refs={s.refs} /> : undefined} />
              {s.refs?.some((r) => r.key) && (
                <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8, backgroundColor: i % 2 === 1 ? t.cardAlt : t.card }}>
                  {s.refs.filter((r) => r.key).map((r) => (
                    <StudyToggle key={r.key} verseKey={r.key!} label={`${T('Words & tafseer')} · ${r.key}`} />
                  ))}
                </View>
              )}
            </View>
          ))}
          {live.partial ? (
            <View style={[styles.partial, { borderColor: t.accent, backgroundColor: t.accentSoft }]}>
              <ArabicText style={{ color: t.muted }}>{live.partial}</ArabicText>
              <Text style={{ color: t.accent, fontSize: 13, fontWeight: '700' }}>{T(isDemo ? 'Sample playing…' : 'Imam is speaking…')}</Text>
            </View>
          ) : null}
          {live.paused && <Text style={{ color: t.muted, textAlign: 'center', margin: 16 }}>Paused. New lines are held and appear when you press play.</Text>}
          {ended && (
            <View style={[styles.done, { backgroundColor: t.card, borderColor: t.gold }]}>
              <Icon name="check" size={22} color={t.ok} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>Khutbah ended{savedId ? ' and saved' : ''}</Text>
              <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>Your notes have the full transcript, the verses quoted, key lessons and one thing to act on this week.</Text>
              {savedId && <Button label="See notes & lessons" icon="book" onPress={() => router.replace({ pathname: '/notes/[id]', params: { id: savedId } })} />}
            </View>
          )}
        </ScrollView>
      )}

      {showJump && !ended && (
        <Pressable onPress={jumpToLive} accessibilityRole="button" style={[styles.jump, { backgroundColor: t.accent, bottom: 150 + insets.bottom }]}>
          <Icon name="down" size={16} color={t.accentText} />
          <Text style={{ color: t.accentText, fontWeight: '700' }}>Jump to live</Text>
        </Pressable>
      )}
      {!ended && !waiting && !live.error && (
        <ListenControls
          mode={isDemo ? 'play' : 'listen'}
          elapsed={elapsed}
          paused={live.paused}
          readAloud={readAloud}
          onToggleRead={() => {
            if (readAloud) stopSpeaking();
            else {
              const last = live.finals.at(-1);
              if (last) speakTranslation(last.tr, language.code);
            }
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

const styles = StyleSheet.create({
  demoNote: { flexDirection: 'row', gap: 10, borderRadius: 14, padding: 12, marginHorizontal: 16, marginBottom: 10 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  pillText: { fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  headerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 },
  focusBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  partial: { margin: 12, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 16, padding: 16, gap: 6 },
  jump: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  done: { margin: 16, borderWidth: 1, borderRadius: 22, padding: 20, gap: 10, alignItems: 'center' },
});
