import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { DuaRow, VerseList } from '@/components/passage';
import { Text } from '@/components/text';
import { column } from '@/components/ui';
import { DUA_CATEGORIES } from '@/lib/content/duas';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { NotFound } from '../+not-found';

export default function DuaCategoryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTheme();
  const T = useT();
  const cat = DUA_CATEGORIES.find((c) => c.slug === slug);
  if (!cat) return <NotFound title={T('This category doesn’t exist')} to={{ label: T('See all duas'), href: '/duas' }} />;
  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: cat.title }} />
      <ScreenHero emoji={cat.icon} kicker={cat.duas.length === 1 ? '1 dua' : `${cat.duas.length} duas`} title={cat.title} intro={cat.intro} />
      <View style={{ paddingHorizontal: 12 }}>
        <VerseList>
          {cat.duas.map((d, i) => (
            <DuaRow key={i} dua={d} shaded={i % 2 === 1} />
          ))}
        </VerseList>
      </View>
      <Text style={[column, { color: t.faint, fontSize: 12, lineHeight: 18, padding: 18 }]}>
        Qur’anic duas are shown from the verified text. Duas from hadith are typed with their source and are marked “Not yet reviewed” until a scholar checks them.
      </Text>
    </ScrollView>
  );
}
