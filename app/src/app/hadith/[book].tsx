import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Button, Card, column, Empty, ListRow } from '@/components/ui';
import { data, useData, type HadithSection } from '@/lib/data';
import { useTheme } from '@/lib/theme';

/**
 * "148 hadith · #1–92" can't be right: upstream files hadith that have no book reference
 * under section 0, so its count is inflated. Show just the range when the count can't fit in it.
 */
const sectionNote = (s: HadithSection) => (s.count > s.last - s.first + 1 ? `Hadith #${s.first}–${s.last}` : `${s.count} hadith · #${s.first}–${s.last}`);

export default function HadithBookScreen() {
  const { book } = useLocalSearchParams<{ book: string }>();
  const t = useTheme();
  const [tries, setTries] = useState(0);
  const books = useData(() => data.hadithBooks(), [tries]);
  const b = books.value?.find((x) => x.key === book);

  if (books.loading) return <ActivityIndicator color={t.accent} style={{ margin: 40 }} />;
  if (books.error) {
    return (
      <View style={{ alignItems: 'center', paddingTop: 24 }}>
        <Empty>Couldn’t load this book. Check your internet connection and try again.</Empty>
        <Button kind="secondary" label="Try again" onPress={() => setTries((x) => x + 1)} />
      </View>
    );
  }
  if (!b) return <Empty>There’s no hadith book here. Open Learn to see the books we have.</Empty>;
  const open = (id: number) => router.push({ pathname: '/hadith/[book]/[section]', params: { book: b.key, section: String(id) } });

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: b.title }} />
      <ScreenHero dark kicker={`${b.count.toLocaleString('en-IN')} hadith · ${b.sections.length} ${b.sections.length === 1 ? 'chapter' : 'books'}`} title={b.title} intro={`Arabic with ${b.langs.filter((l) => l !== 'ar').map((l) => ({ en: 'English', ur: 'Urdu', bn: 'Bengali' })[l] ?? l).join(', ')}.`} />
      <View style={[column, { paddingHorizontal: 18 }]}>
        <Card style={{ padding: 0 }}>
          {b.sections.map((s, i) => (
            <ListRow key={s.id} title={`${s.id}. ${s.name}`} subtitle={sectionNote(s)} last={i === b.sections.length - 1} onPress={() => open(s.id)} />
          ))}
        </Card>
      </View>
    </ScrollView>
  );
}
