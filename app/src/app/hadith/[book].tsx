import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Card, column, Empty, ListRow } from '@/components/ui';
import { data, useData } from '@/lib/data';
import { useTheme } from '@/lib/theme';

export default function HadithBookScreen() {
  const { book } = useLocalSearchParams<{ book: string }>();
  const t = useTheme();
  const books = useData(() => data.hadithBooks(), []);
  const b = books.value?.find((x) => x.key === book);

  if (books.loading) return <ActivityIndicator color={t.accent} style={{ margin: 40 }} />;
  if (!b) return <Empty>This book isn’t available.</Empty>;
  const open = (id: number) => router.push({ pathname: '/hadith/[book]/[section]', params: { book: b.key, section: String(id) } });

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: b.title }} />
      <ScreenHero dark kicker={`${b.count.toLocaleString('en-IN')} hadith · ${b.sections.length} ${b.sections.length === 1 ? 'chapter' : 'books'}`} title={b.title} intro={`Arabic with ${b.langs.filter((l) => l !== 'ar').map((l) => ({ en: 'English', ur: 'Urdu', bn: 'Bengali' })[l] ?? l).join(', ')}.`} />
      <View style={[column, { paddingHorizontal: 18 }]}>
        <Card style={{ padding: 0 }}>
          {b.sections.map((s, i) => (
            <ListRow key={s.id} title={`${s.id}. ${s.name}`} subtitle={`${s.count} hadith · #${s.first}–${s.last}`} last={i === b.sections.length - 1} onPress={() => open(s.id)} />
          ))}
        </Card>
      </View>
    </ScrollView>
  );
}
