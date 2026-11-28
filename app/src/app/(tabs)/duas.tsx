import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glyph } from '@/components/glyph';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { DUA_CATEGORIES } from '@/lib/content/duas';
import { TOPICS, type Topic } from '@/lib/library';
import { useT } from '@/lib/i18n';
import { fonts, radius, shadow, useTheme } from '@/lib/theme';

export default function Duas() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const has = (...s: string[]) => !q || s.some((x) => x.toLowerCase().includes(q));
  const feelings = TOPICS.filter((x) => x.kind === 'feeling' && has(x.title, x.intro));
  const moments = TOPICS.filter((x) => x.kind === 'moment' && has(x.title, x.intro));
  const cats = DUA_CATEGORIES.filter((c) => has(c.title, c.intro));

  return (
    <Page contentStyle={{ paddingTop: insets.top + 20 }}>
      <PageTitle title={T('Duas & comfort')} subtitle={T('Qur’an, duas and bayans for how you feel, where you are in life, and every moment of the day.')} />
      <View style={[styles.search, { backgroundColor: t.card, borderColor: t.border }]}>
        <Icon name="search" size={18} color={t.faint} />
        <TextInput value={query} onChangeText={setQuery} placeholder={T('Search: sad, exams, travel, sleep…')} placeholderTextColor={t.faint} style={[styles.input, { color: t.text, fontFamily: fonts.body }]} accessibilityLabel="Search duas" />
      </View>

      {!q && (
        <Card style={{ padding: 0, marginTop: 14 }}>
          <ListRow icon="sparkle" title={T('Tasbih counter')} subtitle={T('SubhanAllah, Alhamdulillah, Allahu Akbar and more, with a gentle buzz on each count')} onPress={() => router.push('/tasbih')} last />
        </Card>
      )}

      {feelings.length > 0 && <SectionTitle>{T('How do you feel?')}</SectionTitle>}
      <View style={styles.grid}>
        {feelings.map((x) => <TopicTile key={x.slug} topic={x} />)}
      </View>

      {moments.length > 0 && <SectionTitle>{T('Life moments')}</SectionTitle>}
      <View style={styles.grid}>
        {moments.map((x) => <TopicTile key={x.slug} topic={x} wide />)}
      </View>

      {cats.length > 0 && <SectionTitle>{T('Duas by topic')}</SectionTitle>}
      {cats.length > 0 && (
        <Card style={{ padding: 0 }}>
          {cats.map((c, i) => (
            <ListRow key={c.slug} emoji={c.icon} title={c.title} subtitle={`${c.duas.length} duas · ${c.intro}`} last={i === cats.length - 1} onPress={() => router.push({ pathname: '/duas/[slug]', params: { slug: c.slug } })} />
          ))}
        </Card>
      )}
      {!feelings.length && !moments.length && !cats.length && <Text style={{ color: t.muted, marginTop: 20 }}>Nothing matches “{query}”.</Text>}
    </Page>
  );
}

function TopicTile({ topic, wide }: { topic: Topic; wide?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/library/[slug]', params: { slug: topic.slug } })}
      style={({ pressed }) => [styles.tile, wide && styles.tileWide, shadow, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.85 : 1 }]}>
      <Glyph e={topic.emoji} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }} numberOfLines={2}>{topic.title}</Text>
        <Text style={{ color: t.muted, fontSize: 12 }} numberOfLines={wide ? 1 : 2}>{wide ? topic.intro : `${topic.ayat.length} ayat · ${topic.duas.length} duas`}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 50, marginTop: 4 },
  input: { flex: 1, fontSize: 15, paddingVertical: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 14, minHeight: 76 },
  tileWide: { minWidth: 280 },
  emoji: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
