import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Share, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Star } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { ArabicText, column, Empty, TranslationText } from '@/components/ui';
import { data, useData, type Hadith } from '@/lib/data';
import { useSettings } from '@/lib/languages';
import { radius, shadow, useTheme } from '@/lib/theme';

export default function HadithSectionScreen() {
  const { book, section } = useLocalSearchParams<{ book: string; section: string }>();
  const t = useTheme();
  const books = useData(() => data.hadithBooks(), []);
  const rows = useData(() => data.hadithSection(book, Number(section)), [book, section]);
  const b = books.value?.find((x) => x.key === book);
  const s = b?.sections.find((x) => x.id === Number(section));

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: s?.name ?? b?.title ?? '' }} />
      {rows.loading && <ActivityIndicator color={t.accent} style={{ margin: 40 }} />}
      {rows.error && <Empty>Couldn’t load these hadith. {rows.error}</Empty>}
      <FlatList
        data={rows.value ?? []}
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
        renderItem={({ item }) => <HadithCard h={item} bookTitle={b?.title ?? ''} />}
        initialNumToRender={6}
      />
    </View>
  );
}

function HadithCard({ h, bookTitle }: { h: Hadith; bookTitle: string }) {
  const t = useTheme();
  const { language } = useSettings();
  const [showAr, setShowAr] = useState(false);
  const lang = (language.code === 'ur' && h.ur) ? 'ur' : (language.code === 'bn' && h.bn) ? 'bn' : 'en';
  const text = h[lang] ?? h.en ?? '';
  const longAr = (h.ar?.length ?? 0) > 420;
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
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Share" hitSlop={8} onPress={() => Share.share({ message: `${text}\n— ${bookTitle} ${h.n}` }).catch(() => {})}>
          <Icon name="share" size={18} color={t.muted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 12 },
  grade: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
});
