import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Star } from '@/components/pattern';
import { Text } from '@/components/text';
import { ArabicText, Chip, column, PageTitle } from '@/components/ui';
import { data, normalizeArabic, useData, type SurahInfo } from '@/lib/data';
import { useQuranProgress } from '@/lib/quran-progress';
import { useT } from '@/lib/i18n';
import { fonts, radius, useTheme } from '@/lib/theme';

const FAVOURITES: [number, string][] = [[18, 'Al-Kahf · Friday'], [36, 'Yasin'], [67, 'Al-Mulk · night'], [55, 'Ar-Rahman'], [56, 'Al-Waqi‘ah'], [1, 'Al-Fatihah']];

const openSurah = (n: number, ayah?: number) => router.push({ pathname: '/quran/[n]', params: ayah ? { n: String(n), ayah: String(ayah) } : { n: String(n) } });

export default function Quran() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const surahs = useData(() => data.surahs(), []);
  const progress = useQuranProgress();
  const [query, setQuery] = useState('');
  const q = query.trim();
  const arabic = /[؀-ۿ]/.test(q);
  const ref = q.match(/^(\d{1,3})\s*[:.]\s*(\d{1,3})$/);

  const search = useData(() => (arabic && q.length > 2 ? data.quranSearch() : Promise.resolve(null)), [arabic && q.length > 2]);
  const verseHits = useMemo(() => {
    if (!arabic || !search.value) return [];
    const needle = normalizeArabic(q);
    if (needle.length < 3) return [];
    return search.value.filter((r) => r[2].includes(needle)).slice(0, 40);
  }, [arabic, q, search.value]);

  const list = (surahs.value ?? []).filter((s) => {
    if (!q || arabic || ref) return !arabic && !ref;
    const l = q.toLowerCase();
    return String(s.n) === l || s.name.toLowerCase().includes(l) || s.meaning.toLowerCase().includes(l);
  });

  const header = (
    <View style={{ gap: 14, paddingBottom: 8 }}>
      <PageTitle title={T('The Noble Qur’an')} subtitle={T('114 surahs with Arabic, transliteration and translation in English, Hindi, Urdu, Bengali, Malayalam and Tamil. Listen ayah by ayah.')} />
      <View style={[styles.search, { backgroundColor: t.card, borderColor: t.border }]}>
        <Icon name="search" size={18} color={t.faint} />
        <TextInput value={query} onChangeText={setQuery} placeholder={T('Surah name, number, 2:255, or Arabic words')} placeholderTextColor={t.faint} style={[styles.input, { color: t.text, fontFamily: fonts.body }]} accessibilityLabel="Search the Qur’an" />
      </View>
      {!q && progress.last && (
        <Pressable onPress={() => openSurah(progress.last!.surah, progress.last!.ayah)} accessibilityRole="button" style={[styles.continue, { backgroundColor: t.hero }]}>
          <Icon name="book" size={22} color={t.gold} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.1 }}>{T('CONTINUE READING')}</Text>
            <Text style={{ color: t.heroText, fontSize: 16, fontWeight: '700' }}>
              {surahs.value?.[progress.last.surah - 1]?.name ?? `Surah ${progress.last.surah}`} · {T('ayah {n}', { n: progress.last.ayah })}
            </Text>
          </View>
          <Icon name="chevron" size={18} color={t.heroMuted} />
        </Pressable>
      )}
      {!q && progress.bookmarks.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 12, letterSpacing: 1.1 }}>{T('BOOKMARKS')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {progress.bookmarks.slice(0, 12).map((k) => {
              const [c, v] = k.split(':').map(Number);
              return <Chip key={k} label={`${surahs.value?.[c - 1]?.name ?? 'Surah'} ${k}`} onPress={() => openSurah(c, v)} />;
            })}
          </View>
        </View>
      )}
      {!q && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FAVOURITES.map(([n, label]) => <Chip key={n} label={label} onPress={() => openSurah(n)} />)}
        </View>
      )}
      {ref && (
        <Pressable onPress={() => openSurah(Number(ref[1]), Number(ref[2]))} style={[styles.hit, { backgroundColor: t.accentSoft }]}>
          <Text style={{ color: t.accentDark, fontWeight: '700' }}>Go to {ref[1]}:{ref[2]} →</Text>
        </Pressable>
      )}
      {arabic && search.loading && <ActivityIndicator color={t.accent} />}
      {arabic && verseHits.map(([c, v, text]) => (
        <Pressable key={`${c}:${v}`} onPress={() => openSurah(c, v)} style={[styles.hit, { backgroundColor: t.card, borderColor: t.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <ArabicText size={20}>{text}</ArabicText>
          <Text style={{ color: t.gold, fontWeight: '700' }}>{surahs.value?.[c - 1]?.name} {c}:{v}</Text>
        </Pressable>
      ))}
      {arabic && !search.loading && q.length > 2 && !verseHits.length && <Text style={{ color: t.muted }}>No verse contains those words.</Text>}
      {surahs.loading && <ActivityIndicator color={t.accent} style={{ margin: 24 }} />}
      {surahs.error && <Text style={{ color: t.live }}>Couldn’t load the Qur’an index. {surahs.error}</Text>}
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: t.background }}
      contentContainerStyle={[column, { padding: 18, paddingTop: insets.top + 20, paddingBottom: 48 }]}
      data={list}
      keyExtractor={(s) => String(s.n)}
      ListHeaderComponent={header}
      renderItem={({ item, index }) => <SurahRow s={item} first={index === 0} />}
      initialNumToRender={20}
    />
  );
}

function SurahRow({ s, first }: { s: SurahInfo; first: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => openSurah(s.n)} accessibilityRole="link" style={({ pressed }) => [styles.row, { backgroundColor: pressed ? t.cardAlt : t.card, borderColor: t.border, borderTopWidth: first ? StyleSheet.hairlineWidth : 0 }, first && styles.firstRow]}>
      <Star color={t.gold} size={40}>
        <Text style={{ color: t.accentDark, fontWeight: '700', fontSize: 12 }}>{s.n}</Text>
      </Star>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{s.name}</Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>
          {s.meaning} · {s.ayahs} ayat · {s.type === 'Mecca' ? 'Makki' : 'Madani'}
        </Text>
      </View>
      <ArabicText size={20} style={{ color: t.accent, lineHeight: 34 }}>{s.ar}</ArabicText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  continue: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.lg, padding: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 50 },
  input: { flex: 1, fontSize: 15, paddingVertical: 10 },
  hit: { borderRadius: 14, padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  firstRow: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, marginTop: 8 },
});
