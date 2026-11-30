import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { formatDate } from '@/components/khutbah-card';
import { LanguagePicker } from '@/components/language-picker';
import { ReferenceChips } from '@/components/reference-chips';
import { Button, column, Segmented, toggleState, TranslationText } from '@/components/ui';
import { VerseRow } from '@/components/verse-row';
import { api } from '@/lib/api';
import { pickTranslation, useSettings } from '@/lib/languages';
import { useAudioPlayback, useClockPlayback, type Playback } from '@/lib/playback';
import { shareText, SHARE_NOTE } from '@/lib/share';
import { useTheme } from '@/lib/theme';
import type { Khutbah } from '@/lib/types';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const RATES = [1, 1.25, 1.5, 0.75];

export default function KhutbahScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const [khutbah, setKhutbah] = useState<Khutbah | null>(null);
  const [failed, setFailed] = useState<'missing' | 'offline' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(null);
    // fetch throws a TypeError when it can't reach the server; anything else means no such khutbah.
    api.khutbah(id).then(setKhutbah, (e: unknown) => setFailed(e instanceof TypeError ? 'offline' : 'missing'));
  }, [id, attempt]);

  if (failed) return <Unavailable reason={failed} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!khutbah) return <ActivityIndicator style={{ margin: 24 }} color={t.accent} />;
  return khutbah.audioUrl ? <WithAudio khutbah={khutbah} url={khutbah.audioUrl} /> : <WithClock khutbah={khutbah} />;
}

/** An old or mistyped link, or no connection: say so plainly and offer a way on. */
function Unavailable({ reason, onRetry }: { reason: 'missing' | 'offline'; onRetry: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: 'Khutbah' }} />
      <View style={[column, styles.missing]}>
        <Icon name="info" size={28} color={t.muted} />
        <Text style={[styles.boxTitle, { color: t.text, textAlign: 'center' }]}>{reason === 'offline' ? 'Couldn’t load this khutbah' : 'This khutbah isn’t available'}</Text>
        <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>
          {reason === 'offline' ? 'Check your connection and try again.' : 'The link may be old or mistyped. The recorded khutbahs are on the Khutbah tab.'}
        </Text>
        {reason === 'offline' && <Button label="Try again" onPress={onRetry} />}
        <Button label="See recorded khutbahs" kind={reason === 'offline' ? 'secondary' : 'primary'} onPress={() => router.replace('/jumuah')} />
      </View>
    </View>
  );
}

/** Where a tap on the seek bar landed, as a share of its width; null when it has no position (a key press). */
function tapFraction(e: GestureResponderEvent, bar: View | null, width: number): number | null {
  const n = e.nativeEvent as GestureResponderEvent['nativeEvent'] & { clientX?: number };
  let x = n.locationX;
  // react-native-web hands over the browser's click, which has no locationX: measure from the bar instead.
  if (!Number.isFinite(x) && Platform.OS === 'web' && typeof n.clientX === 'number' && bar) {
    const rect = (bar as unknown as HTMLElement).getBoundingClientRect();
    x = n.clientX - rect.left;
    width = rect.width;
  }
  return Number.isFinite(x) && width > 0 ? Math.max(0, Math.min(1, x / width)) : null;
}

function WithAudio({ khutbah, url }: { khutbah: Khutbah; url: string }) {
  return <Player khutbah={khutbah} playback={useAudioPlayback(url, khutbah.duration)} />;
}

function WithClock({ khutbah }: { khutbah: Khutbah }) {
  return <Player khutbah={khutbah} playback={useClockPlayback(khutbah.duration)} />;
}

function Player({ khutbah, playback: pb }: { khutbah: Khutbah; playback: Playback }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { language, settings, update } = useSettings();
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<Record<number, number>>({});
  const listTop = useRef(0);
  const [follow, setFollow] = useState(true);
  const [repeat, setRepeat] = useState(false);
  const [showSummary, setShowSummary] = useState(true);
  const [trackWidth, setTrackWidth] = useState(1);
  const bar = useRef<View>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!shareNote) return;
    const timer = setTimeout(() => setShareNote(null), 3000);
    return () => clearTimeout(timer);
  }, [shareNote]);

  const segs = khutbah.segments;
  const activeIdx = segs.findIndex((s) => pb.currentTime >= s.start && pb.currentTime < s.end);
  const active = segs[activeIdx];

  // Keep the spoken line in view while playing, like synced lyrics.
  useEffect(() => {
    if (!active || !follow || !pb.playing) return;
    const y = offsets.current[active.id];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, listTop.current + y - 160), animated: true });
  }, [active?.id, follow, pb.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Repeat the current line until switched off (for memorising or re-listening).
  const repeatLine = useRef<number | null>(null);
  useEffect(() => {
    repeatLine.current = repeat && active ? active.id : null;
  }, [repeat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const line = segs.find((s) => s.id === repeatLine.current);
    if (repeat && line && pb.currentTime >= line.end - 0.15) pb.seekTo(line.start);
  }, [pb.currentTime, repeat]); // eslint-disable-line react-hooks/exhaustive-deps

  const jumpTo = (seconds: number) => {
    pb.seekTo(seconds);
    pb.play();
    setFollow(true);
  };
  const step = (dir: 1 | -1) => {
    const idx = activeIdx === -1 ? (dir === 1 ? 0 : segs.length - 1) : Math.max(0, Math.min(segs.length - 1, activeIdx + dir));
    jumpTo(segs[idx].start);
  };

  const summary = pickTranslation(khutbah.summary, language.code);
  const lessons = khutbah.lessons?.[language.code] ?? khutbah.lessons?.en;
  const progress = Math.min(1, pb.currentTime / (pb.duration || 1));

  // Scrolling by hand stops the auto-follow. Phones report a drag; react-native-web never
  // calls onScrollBeginDrag, so the browser's own finger and wheel events stand in for it.
  const stopFollow = () => setFollow(false);
  const handScroll = Platform.OS === 'web' ? ({ onTouchMove: stopFollow, onWheel: stopFollow } as object) : { onScrollBeginDrag: stopFollow };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: khutbah.title }} />
      <ScrollView ref={scroll} {...handScroll} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={[column, styles.head]}>
          <Text style={[styles.title, { color: t.text }]}>{khutbah.title}</Text>
          <Text style={{ color: t.muted }}>
            {khutbah.speaker} · {khutbah.mosque} · {formatDate(khutbah.date)}
          </Text>
          {khutbah.note && (
            <View style={[styles.note, { backgroundColor: t.goldSoft }]}>
              <Icon name="alert" size={16} color={t.gold} />
              <Text style={{ color: t.text, fontSize: 13, flex: 1, lineHeight: 18 }}>{khutbah.note}</Text>
            </View>
          )}
        </View>
        <View style={column}>
          <LanguagePicker available={khutbah.languages} />
        </View>
        <View style={[column, { paddingHorizontal: 16, paddingBottom: 12 }]}>
          <Segmented<'lines' | 'full'>
            value={settings.view}
            onChange={(v) => update({ view: v })}
            options={[
              { value: 'lines', label: 'Line by line' },
              { value: 'full', label: 'Full translation' },
            ]}
          />
        </View>

        {summary.text ? (
          <View style={[column, { paddingHorizontal: 16, paddingBottom: 12 }]}>
            <View style={[styles.summary, { backgroundColor: t.card, borderColor: t.border }]}>
              <Pressable onPress={() => setShowSummary((v) => !v)} style={styles.summaryHead} accessibilityRole="button">
                <Text style={[styles.boxTitle, { color: t.text }]}>Summary & key lessons</Text>
                <Text style={{ color: t.accent, fontWeight: '700' }}>{showSummary ? 'Hide' : 'Show'}</Text>
              </Pressable>
              {showSummary && (
                <>
                  <TranslationText lang={summary.fallback ? 'en' : language.code} size={15}>
                    {summary.text}
                  </TranslationText>
                  {lessons?.map((l) => (
                    <View key={l} style={{ flexDirection: 'row', gap: 8 }}>
                      <Text style={{ color: t.accent, fontWeight: '800' }}>•</Text>
                      <TranslationText lang="en" size={15} style={{ flex: 1 }}>
                        {l}
                      </TranslationText>
                    </View>
                  ))}
                  {summary.fallback && <Text style={{ color: t.faint, fontSize: 12 }}>Summary not yet in {language.label}, showing English.</Text>}
                </>
              )}
            </View>
          </View>
        ) : null}

        <View style={[column, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border }]} onLayout={(e) => (listTop.current = e.nativeEvent.layout.y)}>
          {settings.view === 'lines' ? (
            segs.map((s, i) => (
              <View key={s.id} onLayout={(e) => (offsets.current[s.id] = e.nativeEvent.layout.y)}>
                <VerseRow
                  number={i + 1}
                  ar={s.ar}
                  tr={s.tr}
                  active={s.id === active?.id}
                  shaded={i % 2 === 1}
                  onPress={() => jumpTo(s.start)}
                  shareText={`${s.ar}\n\n${pickTranslation(s.tr, language.code).text}\n— ${khutbah.title}, ${khutbah.mosque}`}
                  footer={
                    <>
                      <Text style={{ color: t.faint, fontSize: 12, fontVariant: ['tabular-nums'] }}>{clock(s.start)}</Text>
                      <ReferenceChips refs={s.refs} />
                    </>
                  }
                />
              </View>
            ))
          ) : (
            <FullTranslation khutbah={khutbah} activeId={active?.id} onPick={jumpTo} />
          )}
        </View>
        <Text style={[column, styles.disclaimer, { color: t.faint }]}>Automatic transcript and translation. Tap any line to listen from there.</Text>
      </ScrollView>

      <View style={[styles.player, { backgroundColor: t.accent, paddingBottom: insets.bottom + 14 }]}>
        <View style={[column, { gap: 8 }]}>
          <View style={[styles.handle, { backgroundColor: 'rgba(255,255,255,0.5)' }]} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.playerTitle, { color: t.accentText }]} numberOfLines={1}>
                {active ? `Line ${activeIdx + 1} of ${segs.length}` : khutbah.title}
              </Text>
              <Text style={{ color: t.accentText, opacity: 0.8, fontSize: 13 }} numberOfLines={1}>
                {khutbah.speaker}
              </Text>
            </View>
            {!follow && (
              <Pressable onPress={() => setFollow(true)} style={[styles.pill, { borderColor: t.accentText }]} accessibilityRole="button">
                <Text style={{ color: t.accentText, fontWeight: '700', fontSize: 12 }}>Follow</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => pb.setRate(RATES[(RATES.indexOf(pb.rate) + 1) % RATES.length])}
              accessibilityRole="button"
              accessibilityLabel={`Playback speed ${pb.rate}x`}
              style={[styles.pill, { borderColor: t.accentText }]}>
              <Text style={{ color: t.accentText, fontWeight: '800', fontSize: 12 }}>{pb.rate}x</Text>
            </Pressable>
          </View>

          <Pressable
            ref={bar}
            onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width || 1)}
            onPress={(e) => {
              const f = tapFraction(e, bar.current, trackWidth);
              if (f !== null) pb.seekTo(f * pb.duration);
            }}
            accessibilityRole="adjustable"
            accessibilityLabel="Seek"
            style={styles.trackHit}>
            {/* The bar itself takes the tap, so the position is measured from its left edge, not the thumb's. */}
            <View style={[styles.track, styles.passThrough, { backgroundColor: 'rgba(255,255,255,0.3)' }]}>
              <View style={[styles.trackFill, { width: `${progress * 100}%`, backgroundColor: t.accentText }]} />
            </View>
            <View style={[styles.thumb, styles.passThrough, { left: `${progress * 100}%`, backgroundColor: t.accentText }]} />
          </Pressable>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[styles.time, { color: t.accentText }]}>{clock(pb.currentTime)}</Text>
            <Text style={[styles.time, { color: t.accentText }]}>{clock(pb.duration)}</Text>
          </View>

          <View style={styles.controls}>
            <Pressable onPress={() => setRepeat((v) => !v)} accessibilityRole="button" accessibilityLabel="Repeat line" {...toggleState(repeat)} style={[styles.ctrl, repeat && { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
              <Icon name="repeat" size={20} color={t.accentText} />
            </Pressable>
            <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Previous line" style={styles.ctrl}>
              <Icon name="prev" size={24} color={t.accentText} />
            </Pressable>
            <Pressable
              onPress={() => (pb.playing ? pb.pause() : (setFollow(true), pb.play()))}
              accessibilityRole="button"
              accessibilityLabel={pb.playing ? 'Pause' : 'Play'}
              style={[styles.playBtn, { backgroundColor: t.accentText }]}>
              <Icon name={pb.playing ? 'pause' : 'play'} size={26} color={t.accent} />
            </Pressable>
            <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Next line" style={styles.ctrl}>
              <Icon name="next" size={24} color={t.accentText} />
            </Pressable>
            <Pressable onPress={() => { pb.pause(); pb.seekTo(0); }} accessibilityRole="button" accessibilityLabel="Stop" style={styles.ctrl}>
              <Icon name="stop" size={20} color={t.accentText} />
            </Pressable>
            <Pressable
              onPress={() => shareText(`${khutbah.title} · ${khutbah.mosque}\n\n${summary.text}`).then((r) => setShareNote(SHARE_NOTE[r]))}
              accessibilityRole="button"
              accessibilityLabel="Share this khutbah"
              style={styles.ctrl}>
              <Icon name="share" size={20} color={t.accentText} />
            </Pressable>
          </View>
          {shareNote ? (
            <Text aria-live="polite" style={{ color: t.accentText, fontSize: 13, textAlign: 'center' }}>
              {shareNote}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** The whole translation as running text; the line being spoken is highlighted. */
function FullTranslation({ khutbah, activeId, onPick }: { khutbah: Khutbah; activeId?: number; onPick: (s: number) => void }) {
  const t = useTheme();
  const { language } = useSettings();
  const anyFallback = khutbah.segments.some((s) => pickTranslation(s.tr, language.code).fallback);
  const lang = anyFallback ? 'en' : language.code;
  return (
    <View style={{ padding: 16, gap: 10, backgroundColor: t.card }}>
      <TranslationText lang={lang} size={18}>
        {khutbah.segments.map((s) => (
          <Text
            key={s.id}
            onPress={() => onPick(s.start)}
            style={s.id === activeId ? { backgroundColor: t.accentSoft, color: t.accentDark } : undefined}>
            {pickTranslation(s.tr, lang).text}{' '}
          </Text>
        ))}
      </TranslationText>
      {anyFallback && <Text style={{ color: t.faint, fontSize: 12 }}>Not yet in {language.label}, showing English.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 16, gap: 6 },
  title: { fontSize: 24, fontWeight: '800' },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 12, padding: 10, marginTop: 6 },
  summary: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  summaryHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boxTitle: { fontSize: 16, fontWeight: '800' },
  disclaimer: { fontSize: 12, textAlign: 'center', padding: 16 },
  player: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  playerTitle: { fontSize: 16, fontWeight: '800' },
  pill: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  trackHit: { height: 22, justifyContent: 'center' },
  passThrough: { pointerEvents: 'none' },
  missing: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: 4 },
  thumb: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, top: 4 },
  time: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  ctrl: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
});
