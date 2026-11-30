import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Star } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { ArabicText, Button, column, Empty, TranslationText } from '@/components/ui';
import { data, useData, type Hadith } from '@/lib/data';
import { useSettings } from '@/lib/languages';
import { shareText, SHARE_NOTE } from '@/lib/share';
import { radius, shadow, useTheme } from '@/lib/theme';

export default function HadithSectionScreen() {
  const { book, section } = useLocalSearchParams<{ book: string; section: string }>();
  const t = useTheme();
  const [tries, setTries] = useState(0);
  const [showStrays, setShowStrays] = useState(false);
  const books = useData(() => data.hadithBooks(), [tries]);
  const b = books.value?.find((x) => x.key === book);
  const s = b?.sections.find((x) => String(x.id) === section);
  // Only ask for a section the book has: an unknown one is a bad link, not a network problem.
  const unknown = !!books.value && !s;
  const rows = useData(() => (unknown ? Promise.resolve(null) : data.hadithSection(book, Number(section))), [book, section, tries, unknown]);

  // Upstream files hadith with no book reference ({book: 0, hadith: 0}) under section 0, so
  // Sahih Muslim's Introduction (#1–92) also held 145 hadith from all over the book. Keep the
  // section to its own numbers; the strays stay one tap away, labelled for what they are.
  const { own, strays } = useMemo(() => {
    const all = rows.value ?? [];
    if (!s) return { own: all, strays: [] as Hadith[] };
    const inRange = (h: Hadith) => h.n >= s.first && h.n <= s.last;
    return { own: all.filter(inRange), strays: all.filter((h) => !inRange(h)) };
  }, [rows.value, s]);
  const shown = showStrays ? [...own, ...strays] : own;

  const title = b?.title ?? '';
  const renderItem = useCallback(
    ({ item, index }: { item: Hadith; index: number }) => (
      <View style={{ gap: 14 }}>
        {index === own.length && <StrayHeading count={strays.length} />}
        <HadithCard h={item} bookTitle={title} />
      </View>
    ),
    [own.length, strays.length, title],
  );

  if (unknown) return <Empty>This section isn’t in {b?.title ?? 'this book'}. Go back to see its sections.</Empty>;

  const failed = books.error || rows.error;
  if (failed) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', paddingTop: 24 }}>
        <Empty>Couldn’t load these hadith. Check your internet connection and try again.</Empty>
        <Button kind="secondary" label="Try again" onPress={() => setTries((x) => x + 1)} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: s?.name ?? title }} />
      {(rows.loading || books.loading) && <ActivityIndicator color={t.accent} style={{ margin: 40 }} />}
      <FlatList
        data={shown}
        keyExtractor={(h) => String(h.n)}
        contentContainerStyle={[column, { padding: 14, gap: 14, paddingBottom: 48 }]}
        ListHeaderComponent={
          b ? (
            <View style={{ gap: 4, paddingHorizontal: 4, paddingBottom: 4 }}>
              <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.2, fontSize: 12 }}>{b.title.toUpperCase()}</Text>
              <Display style={{ color: t.text, fontSize: 28 }}>{s?.name}</Display>
            </View>
          ) : null
        }
        ListFooterComponent={
          strays.length && !showStrays ? (
            <Pressable accessibilityRole="button" onPress={() => setShowStrays(true)} style={[styles.more, { borderColor: t.border }]}>
              <Text style={{ color: t.accent, fontWeight: '700' }}>Show {strays.length} more hadith without a book reference</Text>
              <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>The source lists them here, but their numbers belong to later books.</Text>
            </Pressable>
          ) : null
        }
        renderItem={renderItem}
        initialNumToRender={6}
      />
    </View>
  );
}

function StrayHeading({ count }: { count: number }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4, paddingHorizontal: 4, paddingTop: 10 }}>
      <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.2, fontSize: 12 }}>WITHOUT A BOOK REFERENCE</Text>
      <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>{count} hadith the source files here without saying which book they belong to.</Text>
    </View>
  );
}

function HadithCard({ h, bookTitle }: { h: Hadith; bookTitle: string }) {
  const t = useTheme();
  const { language } = useSettings();
  const [showAr, setShowAr] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const lang = (language.code === 'ur' && h.ur) ? 'ur' : (language.code === 'bn' && h.bn) ? 'bn' : 'en';
  const text = h[lang] ?? h.en ?? '';
  const longAr = (h.ar?.length ?? 0) > 420;

  // "Copied" only needs to be read once.
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 3000);
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <View style={[styles.card, shadow, { backgroundColor: t.card, borderColor: t.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Star color={t.gold} size={36}>
          <Text style={{ color: t.accentDark, fontWeight: '700', fontSize: 10 }}>{h.n}</Text>
        </Star>
        <Text style={{ color: t.muted, flex: 1, fontSize: 13 }}>{bookTitle} {h.n}</Text>
        {h.grades.length > 0 && (
          <View style={[styles.grade, { backgroundColor: /sahih/i.test(h.grades[0]) ? t.accentSoft : t.goldSoft }]}>
            <Text style={{ color: /sahih/i.test(h.grades[0]) ? t.accentDark : t.gold, fontSize: 11, fontWeight: '700' }}>{h.grades[0]}</Text>
          </View>
        )}
      </View>
      {h.ar ? (
        longAr && !showAr ? (
          <Pressable onPress={() => setShowAr(true)} accessibilityRole="button">
            <ArabicText size={20} style={{ color: t.muted }}>{h.ar.slice(0, 200)}…</ArabicText>
            <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>Show full Arabic</Text>
          </Pressable>
        ) : (
          <ArabicText size={21}>{h.ar}</ArabicText>
        )
      ) : null}
      {text ? <TranslationText lang={lang} size={15}>{text}</TranslationText> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
        {note ? (
          <Text aria-live="polite" style={{ color: t.muted, fontSize: 12, flex: 1 }}>
            {note}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Share" hitSlop={8} onPress={() => shareText(`${text}\n— ${bookTitle} ${h.n}`).then((r) => setNote(SHARE_NOTE[r]))}>
          <Icon name="share" size={18} color={t.muted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 12 },
  grade: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  more: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', padding: 16, gap: 4 },
});
