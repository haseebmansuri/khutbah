import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import type { ViewToken } from 'react-native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { ArabicText, Button, column, Empty } from '@/components/ui';
import { VerseRow } from '@/components/verse-row';
import { StudyToggle } from '@/components/verse-study';
import { ayahAudioUrl, data, useData } from '@/lib/data';
import { pickTranslation, useSettings } from '@/lib/languages';
import { useRecitation } from '@/lib/playback';
import { setLastRead, toggleBookmark, useQuranProgress } from '@/lib/quran-progress';
import { radius, shadow, useTheme } from '@/lib/theme';

const BISMILLAH = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';

export default function SurahReader() {
  const { n: nParam, ayah: ayahParam } = useLocalSearchParams<{ n: string; ayah?: string }>();
  const n = Number(nParam);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { language } = useSettings();
  const index = useData(() => data.surahs(), []);
  const surah = useData(() => data.surah(n), [n]);
  const info = index.value?.[n - 1];
  const list = useRef<FlatList<string[]>>(null);
  const reciter = useRecitation((a) => ayahAudioUrl(n, a), info?.ayahs ?? 0);
  const { bookmarks } = useQuranProgress();
  // Remember the top visible ayah so "Continue reading" brings the reader back here.
  const surahRef = useRef(n);
  useEffect(() => {
    surahRef.current = n;
  }, [n]);
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.index != null);
    if (first?.index != null) setLastRead(surahRef.current, first.index + 1);
  }).current;

  const verses = useMemo(() => {
    const d = surah.value;
    if (!d) return [];
    return d.verses.map((row) => {
      const tr: Record<string, string> = {};
      d.fields.forEach((f, i) => f !== 'ar' && f !== 'translit' && (tr[f] = row[i]));
      return { ar: row[0], translit: row[1], tr };
    });
  }, [surah.value]);

  const target = Number(ayahParam) || 0;
  useEffect(() => {
    if (!target || !verses.length) return;
    const timer = setTimeout(() => list.current?.scrollToIndex({ index: Math.min(target, verses.length) - 1, animated: true, viewPosition: 0.1 }), 350);
    return () => clearTimeout(timer);
  }, [target, verses.length]);

  useEffect(() => {
    if (reciter.ayah) list.current?.scrollToIndex({ index: reciter.ayah - 1, animated: true, viewPosition: 0.2 });
  }, [reciter.ayah]);

  if (!n || n < 1 || n > 114) return <Empty>No such surah.</Empty>;

  const header = (
    <View>
      <ScreenHero dark kicker={info ? `Surah ${n} · ${info.ayahs} ayat · ${info.type === 'Mecca' ? 'Makki' : 'Madani'}` : `Surah ${n}`} title={info?.name ?? ''} intro={info?.meaning}>
        {info ? <ArabicText size={34} style={{ color: t.gold, textAlign: 'left', writingDirection: 'ltr' }}>{info.ar}</ArabicText> : null}
      </ScreenHero>
      {n !== 1 && n !== 9 && <ArabicText size={28} style={[column, { textAlign: 'center', color: t.accent, marginBottom: 8 }]}>{BISMILLAH}</ArabicText>}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: info?.name ?? '' }} />
      {surah.loading && <ActivityIndicator color={t.accent} style={{ margin: 40 }} />}
      {surah.error && <Empty>Couldn’t load this surah. {surah.error}</Empty>}
      <FlatList
        ref={list}
        data={surah.value ? surah.value.verses : []}
        keyExtractor={(_, i) => String(i)}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 140 }}
        initialNumToRender={Math.max(12, target + 4)}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        onScrollToIndexFailed={(e) => setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: false }), 300)}
        renderItem={({ index: i }) => {
          const v = verses[i];
          const key = `${n}:${i + 1}`;
          const playingThis = reciter.ayah === i + 1;
          return (
            <View style={[column, { paddingHorizontal: 12 }]}>
              <View style={[styles.cardRow, { borderColor: t.border }, i === 0 && styles.first, i === verses.length - 1 && styles.last]}>
                <VerseRow
                  number={i + 1}
                  ar={v.ar}
                  translit={v.translit}
                  tr={v.tr}
                  active={playingThis || target === i + 1}
                  shaded={i % 2 === 1}
                  shareText={`${v.ar}\n\n${pickTranslation(v.tr, language.code).text}\n— Qur’an ${info?.name ?? ''} ${key}`}
                  footer={<Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{key}</Text>}
                  actions={
                    <>
                      <Pressable accessibilityRole="button" accessibilityLabel={bookmarks.includes(key) ? `Remove bookmark ${key}` : `Bookmark ${key}`} hitSlop={8} onPress={() => toggleBookmark(key)} style={{ padding: 4 }}>
                        <Icon name={bookmarks.includes(key) ? 'bookmarked' : 'bookmark'} size={18} color={t.gold} />
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={playingThis && reciter.playing ? 'Pause' : `Play ayah ${i + 1}`} hitSlop={8} onPress={() => (playingThis ? reciter.toggle() : reciter.play(i + 1))} style={{ padding: 4 }}>
                        <Icon name={playingThis && reciter.playing ? 'pause' : 'play'} size={18} color={t.accent} />
                      </Pressable>
                    </>
                  }
                />
                <View style={{ paddingHorizontal: 16, paddingBottom: 12, backgroundColor: i % 2 === 1 ? t.cardAlt : t.card }}>
                  <StudyToggle verseKey={key} />
                </View>
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          surah.value ? (
            <View style={column}>
            <View style={styles.nav}>
              {n > 1 ? <Button kind="secondary" icon="back" label={index.value?.[n - 2]?.name ?? 'Previous'} onPress={() => router.replace({ pathname: '/quran/[n]', params: { n: String(n - 1) } })} style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
              {n < 114 ? <Button kind="secondary" label={`${index.value?.[n]?.name ?? 'Next'} →`} onPress={() => router.replace({ pathname: '/quran/[n]', params: { n: String(n + 1) } })} style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
            </View>
            <Text style={{ color: t.faint, fontSize: 11, lineHeight: 16, paddingHorizontal: 18 }}>Arabic: Tanzil (Simple). Translations: Mufti Taqi Usmani (English, Urdu), Farooq Khan & Ahmed (Hindi), Muhiuddin Khan (Bengali), Abdul Hameed Madani (Malayalam), Jan Trust (Tamil). Via fawazahmed0/quran-api.</Text>
            </View>
          ) : null
        }
      />

      {surah.value && (
        <View style={[styles.playerWrap, { bottom: insets.bottom + 14 }]} pointerEvents="box-none">
        <View style={[styles.player, shadow, { backgroundColor: t.hero }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={reciter.playing ? 'Pause recitation' : 'Play recitation'} onPress={reciter.toggle} style={[styles.playBtn, { backgroundColor: t.gold }]}>
            <Icon name={reciter.playing ? 'pause' : 'play'} size={22} color="#1C1608" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.heroText, fontWeight: '700' }} numberOfLines={1}>
              {reciter.ayah ? `Ayah ${reciter.ayah} of ${info?.ayahs ?? ''}` : 'Listen to this surah'}
            </Text>
            <Text style={{ color: t.heroMuted, fontSize: 12 }} numberOfLines={1}>
              {reciter.failed ? 'Recitation needs internet access to everyayah.com' : 'Mishary Rashid Alafasy'}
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

const styles = StyleSheet.create({
  cardRow: { borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  first: { borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  nav: { flexDirection: 'row', gap: 12, padding: 18 },
  playerWrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center' },
  player: { width: '100%', maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 10, paddingRight: 14 },
  playBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stopBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
