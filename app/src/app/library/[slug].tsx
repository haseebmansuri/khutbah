import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { KhutbahCard } from '@/components/khutbah-card';
import { DuaRow, PassageRows, VerseList } from '@/components/passage';
import { Text } from '@/components/text';
import { Card, column, Empty, ExternalLink, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import { BAYAN_TOPICS, topicSearchUrl } from '@/lib/content/bayans';
import { quran, topicBySlug } from '@/lib/library';
import { useTheme } from '@/lib/theme';
import type { KhutbahSummary } from '@/lib/types';

type Tab = 'ayat' | 'duas' | 'bayans';

/** Library topic → bayan search topic. */
const BAYAN_FOR: Record<string, string> = {
  sad: 'sadness', anxious: 'anxiety', angry: 'patience', grateful: 'jannah', lonely: 'sadness', lost: 'seerah', guilty: 'tawbah',
  impatient: 'patience', exams: 'youth', marriage: 'marriage', parenthood: 'parents', illness: 'patience', grief: 'death',
  work: 'rizq', travel: 'prophets', 'new-start': 'tawbah', ramadan: 'ramadan',
};

export default function TopicScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTheme();
  const topic = topicBySlug(slug);
  const [tab, setTab] = useState<Tab>('ayat');
  const [bayans, setBayans] = useState<KhutbahSummary[]>([]);

  useEffect(() => {
    if (!topic?.bayans.length) return;
    api.khutbahs().then((all) => setBayans(all.filter((k) => topic.bayans.includes(k.id))), () => {});
  }, [topic]);

  if (!topic) return <Empty>This topic doesn’t exist.</Empty>;
  const bt = BAYAN_TOPICS.find((b) => b.slug === BAYAN_FOR[topic.slug]);

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: topic.title }} />
      <ScreenHero emoji={topic.emoji} kicker={topic.kind === 'feeling' ? 'When you feel' : 'Life moment'} title={topic.title} intro={topic.intro} />

      <View style={[column, { paddingHorizontal: 18, paddingBottom: 14 }]}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'ayat', label: `Ayat · ${topic.ayat.length}` },
            { value: 'duas', label: `Duas · ${topic.duas.length}` },
            { value: 'bayans', label: 'Bayans' },
          ]}
        />
      </View>

      <View style={{ paddingHorizontal: 12 }}>
        {tab === 'ayat' && <VerseList>{topic.ayat.map((p, i) => <PassageRows key={p.keys.join()} passage={p} shaded={i % 2 === 1} />)}</VerseList>}
        {tab === 'duas' && <VerseList>{topic.duas.map((d, i) => <DuaRow key={i} dua={d} shaded={i % 2 === 1} />)}</VerseList>}
      </View>

      {tab === 'bayans' && (
        <View style={[column, { paddingHorizontal: 18, gap: 12 }]}>
          {bayans.map((k) => <KhutbahCard key={k.id} k={k} />)}
          {bt && (
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Icon name="video" size={20} color={t.gold} />
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, flex: 1 }}>Bayans on “{bt.title}”</Text>
              </View>
              <Text style={{ color: t.muted, lineHeight: 20 }}>{bt.why} Opens YouTube in a new tab.</Text>
              <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap' }}>
                <ExternalLink href={topicSearchUrl(bt, 'Urdu')}>Urdu bayans ↗</ExternalLink>
                <ExternalLink href={topicSearchUrl(bt, 'English')}>English lectures ↗</ExternalLink>
              </View>
            </Card>
          )}
          <View style={[styles.empty, { borderColor: t.border }]}>
            <Text style={{ color: t.text, fontWeight: '700' }}>More bayans from your mosques</Text>
            <Text style={{ color: t.muted, lineHeight: 20 }}>Imams tag their khutbahs and bayans by topic when they publish them, so they show up here for people who need them.</Text>
          </View>
        </View>
      )}

      <Text style={[column, styles.credit, { color: t.faint }]}>
        Qur’an: Tanzil text. Translations: {Object.entries(quran.translators).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ')}.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: 16, gap: 6 },
  credit: { fontSize: 11, lineHeight: 16, paddingHorizontal: 18, paddingTop: 20 },
});
