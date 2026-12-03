import { router, Stack, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ViewToken } from 'react-native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { ReaderOptions } from '@/components/reader-options';
import { Text } from '@/components/text';
import { ArabicText, Button, column, Empty } from '@/components/ui';
import { VerseRow } from '@/components/verse-row';
import { StudyToggle } from '@/components/verse-study';
import { ayahAudioUrl, data, useData } from '@/lib/data';
import { pickTranslation, useSettings } from '@/lib/languages';
import { useRecitation } from '@/lib/playback';
import { setLastRead, toggleBookmark, useBookmarks } from '@/lib/quran-progress';
import { radius, shadow, useTheme } from '@/lib/theme';

const BISMILLAH = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
/** How many ayat each "Show earlier ayat" tap adds above the first one shown. */
const EARLIER_STEP = 20;
/** Rows rendered straight away; the rest follow as the reader scrolls. */
const FIRST_ROWS = 4;
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

type Ayah = { n: number; ar: string; translit: string; tr: Record<string, string> };
const keyOf = (v: Ayah) => String(v.n);

export default function SurahReader() {
  const { n: nParam, ayah: ayahParam } = useLocalSearchParams<{ n: string; ayah?: string }>();
  const n = Number(nParam);
  const valid = Number.isInteger(n) && n >= 1 && n <= 114;
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [tries, setTries] = useState(0);
  const index = useData(() => data.surahs(), [tries]);
  const surah = useData(() => (valid ? data.surah(n) : Promise.resolve(null)), [n, tries]);
  const info = valid ? index.value?.[n - 1] : undefined;
  const name = info?.name ?? '';
  const list = useRef<FlatList<Ayah>>(null);
  const { settings } = useSettings();
  const [options, setOptions] = useState(false);
  const reciter = useRecitation((a) => ayahAudioUrl(n, a), info?.ayahs ?? 0, settings.repeat);
  const bookmarks = useBookmarks();

  // Remember the top visible ayah so "Continue reading" brings the reader back here.
  const surahRef = useRef(n);
  useEffect(() => {
    surahRef.current = n;
  }, [n]);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken<Ayah>[] }) => {
    const first = viewableItems.find((v) => v.item);
    if (first) setLastRead(surahRef.current, first.item.n);
  }, []);

  const verses = useMemo<Ayah[]>(() => {
    const d = surah.value;
    if (!d) return [];
    return d.verses.map((row, i) => {
      const tr: Record<string, string> = {};
      d.fields.forEach((f, j) => f !== 'ar' && f !== 'translit' && (tr[f] = row[j]));
      return { n: i + 1, ar: row[0], translit: row[1], tr };
    });
  }, [surah.value]);

  // A link to an ayah opens the list at that ayah, and earlier ones come back a step at a time
  // above it. Rendering all 254 verses before Ayat al-Kursi froze phones for seconds, and
  // scrolling to a row that far down landed it under the header.
  const asked = Number(ayahParam) || 0;
  const count = verses.length || info?.ayahs || 0; // the index knows the count before the surah arrives
  const target = Number.isInteger(asked) && asked >= 1 && asked <= count ? asked : 0;
  const link = `${n}:${asked}`;
  // count: ayat shown above the linked one. kept: rows the list keeps mounted from the top.
  const [earlier, setEarlier] = useState({ link, count: 0, kept: FIRST_ROWS });
  const revealed = earlier.link === link ? earlier : { count: 0, kept: FIRST_ROWS };
  const firstAyah = target ? Math.max(1, target - revealed.count) : 1;
  const shown = useMemo(() => verses.slice(firstAyah - 1), [verses, firstAyah]);

  // Scrolls to a row, retrying a few times while rows are still being measured.
  const scrollGoal = useRef({ index: 0, viewPosition: 0, tries: 0 });
  const scrollToRow = useCallback((index: number, viewPosition: number, animated: boolean) => {
    scrollGoal.current = { index, viewPosition, tries: 0 };
    list.current?.scrollToIndex({ index, viewPosition, animated });
  }, []);
  const onScrollToIndexFailed = useCallback(() => {
    const g = scrollGoal.current;
    if (++g.tries > 5) return;
    setTimeout(() => list.current?.scrollToIndex({ index: g.index, viewPosition: g.viewPosition, animated: false }), 200);
  }, []);

  // "Show earlier ayat" adds them above and keeps them mounted, so their real heights are known
  // and the reader's place holds: the ayah just above the old first one moves to the top.
  const keepPlace = useRef(0);
  const showEarlier = useCallback(() => {
    const from = Math.max(1, firstAyah - EARLIER_STEP);
    keepPlace.current = firstAyah - 1;
    setEarlier({ link, count: target - from, kept: target - from + FIRST_ROWS });
  }, [firstAyah, link, target]);
  useEffect(() => {
    const a = keepPlace.current;
    if (!a || a < firstAyah) return;
    keepPlace.current = 0;
    const timer = setTimeout(() => scrollToRow(a - firstAyah, 0, false), 100);
    return () => clearTimeout(timer);
  }, [firstAyah, scrollToRow]);

  // Follow the recitation. An ayah above the first one shown starts the list at that ayah.
  const followed = useRef(0);
  useEffect(() => {
    const a = reciter.ayah;
    if (!a) {
      followed.current = 0;
      return;
    }
    if (a < firstAyah) {
      setEarlier({ link, count: target - a, kept: FIRST_ROWS });
      return;
    }
    if (followed.current === a) return;
    followed.current = a;
    scrollToRow(a - firstAyah, 0.2, true);
  }, [reciter.ayah, firstAyah, link, target, scrollToRow]);

  // Rows call the latest player through a ref, so the row callbacks never change and memoised rows stay put.
  const reciterRef = useRef(reciter);
  useEffect(() => {
    reciterRef.current = reciter;
  });
  const playAyah = useCallback((a: number) => {
    const r = reciterRef.current;
    if (r.ayah === a) r.toggle();
    else r.play(a);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Ayah }) => (
      <AyahItem
        v={item}
        surah={n}
        surahName={name}
        first={item.n === firstAyah}
        last={item.n === verses.length}
        active={item.n === target || item.n === reciter.ayah}
        playing={item.n === reciter.ayah && reciter.playing}
        bookmarked={bookmarks.includes(`${n}:${item.n}`)}
        onPlay={playAyah}
      />
    ),
    [n, name, firstAyah, verses.length, target, reciter.ayah, reciter.playing, bookmarks, playAyah],
  );

  const header = useMemo(
    () =>
      firstAyah > 1 ? (
        <View style={[column, styles.earlier]}>
          <Button kind="secondary" label={firstAyah === 2 ? '↑ Show ayah 1' : `↑ Show ayat ${Math.max(1, firstAyah - EARLIER_STEP)}–${firstAyah - 1}`} onPress={showEarlier} />
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.replace({ pathname: '/quran/[n]', params: { n: String(n) } })} style={{ alignSelf: 'center', padding: 6 }}>
            <Text style={{ color: t.accent, fontWeight: '700', fontSize: 14 }}>Read {name || `surah ${n}`} from the start</Text>
          </Pressable>
        </View>
      ) : (
        <View>
          <ScreenHero dark kicker={info ? `Surah ${n} · ${info.ayahs} ayat · ${info.type === 'Mecca' ? 'Makki' : 'Madani'}` : `Surah ${n}`} title={name} intro={info?.meaning}>
            {info ? <ArabicText size={34} style={{ color: t.gold, textAlign: 'left', writingDirection: 'ltr' }}>{info.ar}</ArabicText> : null}
          </ScreenHero>
          {n !== 1 && n !== 9 && <ArabicText size={28} style={[column, { textAlign: 'center', color: t.accent, marginBottom: 8 }]}>{BISMILLAH}</ArabicText>}
        </View>
      ),
    [firstAyah, showEarlier, n, name, info, t],
  );

  const loaded = !!surah.value;
  const prevName = index.value?.[n - 2]?.name;
  const nextName = index.value?.[n]?.name;
  const footer = useMemo(
    () =>
      loaded ? (
        <View style={column}>
          <View style={styles.nav}>
            {n > 1 ? <Button kind="secondary" icon="back" label={prevName ?? 'Previous'} onPress={() => router.replace({ pathname: '/quran/[n]', params: { n: String(n - 1) } })} style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
            {n < 114 ? <Button kind="secondary" label={`${nextName ?? 'Next'} →`} onPress={() => router.replace({ pathname: '/quran/[n]', params: { n: String(n + 1) } })} style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
          </View>
          <Text style={{ color: t.faint, fontSize: 11, lineHeight: 16, paddingHorizontal: 18 }}>Arabic: Tanzil (Simple). Translations: Mufti Taqi Usmani (English, Urdu), Farooq Khan & Ahmed (Hindi), Muhiuddin Khan (Bengali), Abdul Hameed Madani (Malayalam), Jan Trust (Tamil). Via fawazahmed0/quran-api.</Text>
        </View>
      ) : null,
    [loaded, n, prevName, nextName, t],
  );

  if (!valid) return <Empty>No such surah. The Qur’an has 114 surahs.</Empty>;

  if (surah.error) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', paddingTop: 24 }}>
        <Stack.Screen options={{ title: name }} />
        <Empty>Couldn’t load this surah. Check your internet connection and try again.</Empty>
        <Button kind="secondary" label="Try again" onPress={() => setTries((x) => x + 1)} />
      </View>
    );
  }

  const aa = () => (
    <Pressable accessibilityRole="button" accessibilityLabel="Reading options" onPress={() => setOptions(true)} hitSlop={8} style={[styles.aa, { borderColor: t.border, backgroundColor: t.card }]}>
      <Text style={{ color: t.accent, fontWeight: '700', fontSize: 15 }}>Aa</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: name, headerRight: aa }} />
      <ReaderOptions visible={options} onClose={() => setOptions(false)} />
      {surah.loading && <ActivityIndicator color={t.accent} style={{ margin: 40 }} />}
      <FlatList
        ref={list}
        data={shown}
        keyExtractor={keyOf}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        initialNumToRender={revealed.kept}
        windowSize={11}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABILITY}
        onScrollToIndexFailed={onScrollToIndexFailed}
        renderItem={renderItem}
        ListFooterComponent={footer}
      />

      {loaded && (
        <View style={[styles.playerWrap, { bottom: insets.bottom + 14 }]} pointerEvents="box-none">
          <View style={[styles.player, shadow, { backgroundColor: t.hero }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={reciter.playing ? 'Pause recitation' : 'Play recitation'} onPress={() => (reciter.ayah === null ? reciter.play(firstAyah) : reciter.toggle())} style={[styles.playBtn, { backgroundColor: t.gold }]}>
              <Icon name={reciter.playing ? 'pause' : 'play'} size={22} color="#1C1608" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.heroText, fontWeight: '700' }} numberOfLines={1}>
                {reciter.ayah ? `Ayah ${reciter.ayah} of ${info?.ayahs ?? ''}` : firstAyah > 1 ? `Listen from ayah ${firstAyah}` : 'Listen to this surah'}
              </Text>
              <Text style={{ color: t.heroMuted, fontSize: 12 }} numberOfLines={1}>
                {reciter.failed ? 'Recitation needs internet access to everyayah.com' : `Mishary Rashid Alafasy${settings.repeat > 1 ? ` · each ayah ${settings.repeat}×` : ''}`}
              </Text>
            </View>
            {reciter.ayah !== null && (
              <Pressable accessibilityRole="button" accessibilityLabel="Stop recitation" onPress={reciter.stop} style={[styles.stopBtn, { borderColor: t.heroMuted }]}>
                <Icon name="stop" size={16} color={t.heroText} />
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

type AyahProps = { v: Ayah; surah: number; surahName: string; first: boolean; last: boolean; active: boolean; playing: boolean; bookmarked: boolean; onPlay: (ayah: number) => void };

/**
 * One ayah card. Memoised with plain props: the screen re-renders on every recitation tick
 * and bookmark, and only the rows whose own state changed should redraw.
 */
const AyahItem = memo(function AyahItem({ v, surah, surahName, first, last, active, playing, bookmarked, onPlay }: AyahProps) {
  const t = useTheme();
  const { language, settings } = useSettings();
  const key = `${surah}:${v.n}`;
  const shaded = v.n % 2 === 0;
  return (
    <View style={[column, { paddingHorizontal: 12 }]}>
      <View style={[styles.cardRow, { borderColor: t.border }, first && styles.first, last && styles.last]}>
        <VerseRow
          number={v.n}
          ar={v.ar}
          translit={v.translit}
          tr={v.tr}
          active={active}
          shaded={shaded}
          hideTranslation={!settings.showTranslation}
          memorise={settings.memorise && settings.showArabic}
          shareText={`${v.ar}\n\n${pickTranslation(v.tr, language.code).text}\n— Qur’an ${surahName} ${key}`}
          footer={<Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{key}</Text>}
          actions={
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={bookmarked ? `Remove bookmark ${key}` : `Bookmark ${key}`} hitSlop={8} onPress={() => toggleBookmark(key)} style={{ padding: 4 }}>
                <Icon name={bookmarked ? 'bookmarked' : 'bookmark'} size={18} color={t.gold} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : `Play ayah ${v.n}`} hitSlop={8} onPress={() => onPlay(v.n)} style={{ padding: 4 }}>
                <Icon name={playing ? 'pause' : 'play'} size={18} color={t.accent} />
              </Pressable>
            </>
          }
        />
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, backgroundColor: shaded ? t.cardAlt : t.card }}>
          <StudyToggle verseKey={key} />
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  earlier: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 10, gap: 6 },
  cardRow: { borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  first: { borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  nav: { flexDirection: 'row', gap: 12, padding: 18 },
  playerWrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center' },
  player: { width: '100%', maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 10, paddingRight: 14 },
  playBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  aa: { minWidth: 44, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, marginRight: 8 },
  stopBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
