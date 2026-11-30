import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Star } from '@/components/pattern';
import { Text } from '@/components/text';
import { ArabicText, Button, Chip, column, PageTitle } from '@/components/ui';
import { data, normalizeArabic, useData, type SurahInfo } from '@/lib/data';
import { useQuranProgress } from '@/lib/quran-progress';
import { useT } from '@/lib/i18n';
import { fonts, radius, useTheme } from '@/lib/theme';

const FAVOURITES: [number, string][] = [[18, 'Al-Kahf · Friday'], [36, 'Yasin'], [67, 'Al-Mulk · night'], [55, 'Ar-Rahman'], [56, 'Al-Waqi‘ah'], [1, 'Al-Fatihah']];

const openSurah = (n: number, ayah?: number) => router.push({ pathname: '/quran/[n]', params: ayah ? { n: String(n), ayah: String(ayah) } : { n: String(n) } });

// ---- Surah search -----------------------------------------------------------
// The index spells names one way (Al-Faatiha, Yaseen, Ar-Rahmaan); people type them many
// ways (Fatihah, Yasin, Rehman). Both sides are folded to roughly how the name sounds.

/** "Al-", "Ar-", "Ash-", "Aal-i-" and the like at the start of a name. */
const ARTICLE = /^(?:aa?l-[ie]-|al-|el-|a[dnrstz]-|a[dst]h-)/;

function fold(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/ee/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/o/g, 'u')
    .replace(/e/g, 'a')
    .replace(/q/g, 'k')
    .replace(/th/g, 's')
    .replace(/dh/g, 'z')
    .replace(/au/g, 'aw')
    .replace(/ay/g, 'ai')
    .replace(/iy/g, 'i')
    .replace(/([^aiu])y/g, '$1i')
    .replace(/(.)\1+/g, '$1')
    .replace(/([aiu])[ht]$/, '$1');
}

/** Other names people use for a surah. */
const ALIASES: Record<number, string[]> = {
  1: ['alhamd', 'hamd'],
  17: ['bani israil'],
  18: ['kahaf'],
  40: ['mumin'],
  41: ['hamim sajdah'],
  62: ['juma', 'jummah'],
  67: ['tabarak'],
  76: ['dahr'],
  78: ['amma'],
  93: ['duha'],
  94: ['inshirah', 'alam nashrah'],
  99: ['zilzal'],
  108: ['kosar'],
  111: ['lahab', 'tabbat'],
};

/** Verses people look up by name. */
const NAMED_VERSES = [{ keys: ['ayatulkursi', 'ayatalkursi', 'kursi'].map(fold), surah: 2, ayah: 255, name: 'Ayat al-Kursi' }];

type Searchable = SurahInfo & { keys: string[] };

function searchable(s: SurahInfo): Searchable {
  const name = s.name.toLowerCase();
  return { ...s, keys: [fold(name), fold(name.replace(ARTICLE, '')), ...(ALIASES[s.n] ?? []).map(fold)] };
}

/** What the reader typed, as folded keys: with and without "Al-", and without a leading "Surah". */
function queryKeys(q: string) {
  const plain = q.toLowerCase().replace(/^(?:surah?|surat|soorah?)\s+/, '').replace(/\s+/g, '-');
  const keys = new Set([fold(plain), fold(plain.replace(ARTICLE, ''))]);
  const joined = fold(plain);
  if (joined.startsWith('al') && joined.length >= 5) keys.add(joined.slice(2)); // "alkahf"
  return [...keys].filter(Boolean);
}

/** Lower is a better match; null is no match. */
function score(s: Searchable, keys: string[], meaning: string) {
  let best: number | null = null;
  for (const k of keys) {
    for (const c of s.keys) {
      const m = c === k ? 0 : c.startsWith(k) ? 1 : c.includes(k) ? 2 : null;
      if (m !== null && (best === null || m < best)) best = m;
    }
  }
  if (best === null && meaning.length > 1 && s.meaning.toLowerCase().replace(/^the /, '').includes(meaning)) best = 3;
  return best;
}

function findSurahs(all: Searchable[], q: string) {
  const num = q.match(/^(?:surah?\s*)?(\d{1,3})\s*[:.]?\s*$/i);
  if (num) return all.filter((s) => s.n === Number(num[1]));
  const keys = queryKeys(q);
  const meaning = q.toLowerCase().replace(/^the /, '');
  return all
    .map((s) => ({ s, rank: score(s, keys, meaning) }))
    .filter((x) => x.rank !== null)
    .sort((a, b) => a.rank! - b.rank! || a.s.n - b.s.n)
    .map((x) => x.s);
}

// -----------------------------------------------------------------------------

export default function Quran() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const [tries, setTries] = useState(0);
  const surahs = useData(() => data.surahs(), [tries]);
  const progress = useQuranProgress();
  const [query, setQuery] = useState('');
  const q = query.trim();
  const arabic = /[؀-ۿ]/.test(q);
  const ref = q.match(/^(\d{1,3})\s*[:.]\s*(\d{1,3})$/);

  const all = useMemo(() => (surahs.value ?? []).map(searchable), [surahs.value]);

  // A typed reference: go there only if that ayah exists, otherwise say why not.
  const refSurah = ref ? all[Number(ref[1]) - 1] : undefined;
  const refAyah = ref ? Number(ref[2]) : 0;
  const goTo = refSurah && refAyah >= 1 && refAyah <= refSurah.ayahs ? { surah: refSurah.n, ayah: refAyah } : null;
  const refProblem = !ref || goTo || !all.length ? null : refSurah ? T('{name} has {n} ayat.', { name: refSurah.name, n: refSurah.ayahs }) : T('There are 114 surahs.');

  const folded = fold(q);
  const named = !arabic && !ref && folded.length >= 4 ? NAMED_VERSES.filter((v) => v.keys.some((k) => k.startsWith(folded) || folded.includes(k))) : [];

  const search = useData(() => (arabic && q.length > 2 ? data.quranSearch() : Promise.resolve(null)), [arabic && q.length > 2]);
  const verseHits = useMemo(() => {
    if (!arabic || !search.value) return [];
    const needle = normalizeArabic(q);
    if (needle.length < 3) return [];
    return search.value.filter((r) => r[2].includes(needle)).slice(0, 40);
  }, [arabic, q, search.value]);

  const list = useMemo(() => (!q ? all : arabic || ref ? [] : findSurahs(all, q)), [all, q, arabic, ref]);
  const noMatch = !!q && !arabic && !ref && !!all.length && !list.length && !named.length;

  const renderItem = useCallback(({ item, index }: { item: SurahInfo; index: number }) => <SurahRow s={item} first={index === 0} />, []);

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
      {goTo && (
        <Pressable onPress={() => openSurah(goTo.surah, goTo.ayah)} accessibilityRole="link" style={[styles.hit, { backgroundColor: t.accentSoft }]}>
          <Text style={{ color: t.accentDark, fontWeight: '700' }}>{T('Go to {ref} →', { ref: `${goTo.surah}:${goTo.ayah}` })}</Text>
          <Text style={{ color: t.accentDark, fontSize: 13 }}>{refSurah?.name}</Text>
        </Pressable>
      )}
      {refProblem && <Text style={{ color: t.muted }}>{refProblem}</Text>}
      {named.map((v) => (
        <Pressable key={v.name} onPress={() => openSurah(v.surah, v.ayah)} accessibilityRole="link" style={[styles.hit, { backgroundColor: t.accentSoft }]}>
          <Text style={{ color: t.accentDark, fontWeight: '700' }}>{T('Ayat al-Kursi')} →</Text>
          <Text style={{ color: t.accentDark, fontSize: 13 }}>{all[v.surah - 1]?.name} {v.surah}:{v.ayah}</Text>
        </Pressable>
      ))}
      {arabic && search.loading && <ActivityIndicator color={t.accent} />}
      {arabic && verseHits.map(([c, v, text]) => (
        <Pressable key={`${c}:${v}`} onPress={() => openSurah(c, v)} style={[styles.hit, { backgroundColor: t.card, borderColor: t.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <ArabicText size={20}>{text}</ArabicText>
          <Text style={{ color: t.gold, fontWeight: '700' }}>{surahs.value?.[c - 1]?.name} {c}:{v}</Text>
        </Pressable>
      ))}
      {arabic && !search.loading && q.length > 2 && !verseHits.length && <Text style={{ color: t.muted }}>{search.error ? T('Couldn’t search the Arabic text. Check your internet connection and try again.') : T('No verse contains those words.')}</Text>}
      {noMatch && <Text style={{ color: t.muted }}>{T('No surah matches. Try its number, like 36, or a reference, like 2:255.')}</Text>}
      {surahs.loading && <ActivityIndicator color={t.accent} style={{ margin: 24 }} />}
      {surahs.error && (
        <View style={{ gap: 10, alignItems: 'flex-start' }}>
          <Text style={{ color: t.muted }}>{T('Couldn’t load the list of surahs. Check your internet connection and try again.')}</Text>
          <Button kind="secondary" label={T('Try again')} onPress={() => setTries((x) => x + 1)} />
        </View>
      )}
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: t.background }}
      contentContainerStyle={[column, { padding: 18, paddingTop: insets.top + 20, paddingBottom: 48 }]}
      data={list}
      keyExtractor={(s) => String(s.n)}
      ListHeaderComponent={header}
      renderItem={renderItem}
      initialNumToRender={20}
      keyboardShouldPersistTaps="handled"
    />
  );
}

/** Memoised so a new reading place (saved while the reader scrolls) doesn't redraw all 114 rows. */
const SurahRow = memo(function SurahRow({ s, first }: { s: SurahInfo; first: boolean }) {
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
});

const styles = StyleSheet.create({
  continue: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.lg, padding: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 50 },
  input: { flex: 1, fontSize: 15, paddingVertical: 10 },
  hit: { borderRadius: 14, padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  firstRow: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, marginTop: 8 },
});
