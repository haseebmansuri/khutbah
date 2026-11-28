import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { PassageRows, VerseList } from '@/components/passage';
import { Display, Text } from '@/components/text';
import { ArabicText, column, Empty, SectionTitle } from '@/components/ui';
import { knowledgeBySlug } from '@/lib/content/knowledge';
import { radius, shadow, useTheme } from '@/lib/theme';

export default function KnowledgeScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTheme();
  const k = knowledgeBySlug(slug);
  if (!k) return <Empty>This page doesn’t exist.</Empty>;
  const grid = k.slug === 'names';

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: k.title }} />
      <ScreenHero emoji={k.icon} title={k.title} intro={k.intro} />
      <View style={[column, { paddingHorizontal: 16, gap: 12 }]}>
        <View style={grid ? styles.grid : { gap: 12 }}>
          {k.items.map((it, i) =>
            grid ? (
              <View key={it.title} style={[styles.name, shadow, { backgroundColor: t.card, borderColor: t.border }]}>
                <Text style={{ color: t.faint, fontSize: 11, fontWeight: '700' }}>{i + 1}</Text>
                <ArabicText size={26} style={{ textAlign: 'center', color: t.accent }}>{it.ar}</ArabicText>
                <Text style={{ color: t.text, fontWeight: '700', textAlign: 'center' }}>{it.title.replace(/^\d+\. /, '')}</Text>
                <Text style={{ color: t.muted, fontSize: 12, textAlign: 'center' }}>{it.detail}</Text>
              </View>
            ) : (
              <View key={it.title} style={[styles.item, shadow, { backgroundColor: t.card, borderColor: t.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={[styles.step, { backgroundColor: t.goldSoft }]}>
                    <Text style={{ color: t.gold, fontWeight: '700' }}>{i + 1}</Text>
                  </View>
                  <Display style={{ color: t.text, fontSize: 20, flex: 1 }}>{it.title}</Display>
                  {it.ar && k.slug === 'prophets' ? <ArabicText size={22} style={{ color: t.accent }}>{it.ar}</ArabicText> : null}
                </View>
                {it.ar && k.slug !== 'prophets' ? <ArabicText size={24}>{it.ar}</ArabicText> : null}
                <Text style={{ color: t.text, fontSize: 15, lineHeight: 23 }}>{it.detail}</Text>
                {it.source ? <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{it.source}</Text> : null}
              </View>
            ),
          )}
        </View>
      </View>
      {k.ayat?.length ? (
        <>
          <View style={[column, { paddingHorizontal: 16 }]}>
            <SectionTitle>From the Qur’an</SectionTitle>
          </View>
          <View style={{ paddingHorizontal: 12, paddingTop: 12 }}>
            <VerseList>{k.ayat.map((keys, i) => <PassageRows key={keys.join()} passage={{ keys }} shaded={i % 2 === 1} />)}</VerseList>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  name: { flexBasis: '30%', flexGrow: 1, minWidth: 140, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 2, alignItems: 'center' },
  item: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 10 },
  step: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
