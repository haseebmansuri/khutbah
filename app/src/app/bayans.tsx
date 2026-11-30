import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Chip, column, ExternalLink, SectionTitle } from '@/components/ui';
import { BAYAN_TOPICS, bayanSearchUrl, SCHOLARS, topicSearchUrl } from '@/lib/content/bayans';
import { radius, shadow, useTheme } from '@/lib/theme';

/** "Mufti Ismail Menk" → "Ismail Menk": the name without titles, so given names are never cut. */
const shortName = (name: string) => name.replace(/^((Mufti|Maulana|Mawlana|Dr|Shaykh|Sheikh|Imam|Ustadh)\.?\s+)+/i, '');

export default function Bayans() {
  const t = useTheme();
  const [topicSlug, setTopicSlug] = useState<string | null>(null);
  const topic = BAYAN_TOPICS.find((b) => b.slug === topicSlug);

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <ScreenHero dark kicker="From YouTube" title="Bayans" intro="Talks from well-known scholars in Urdu, Hindi and English. Pick a topic, then a scholar. Links open YouTube in a new tab." />
      <View style={[column, { paddingHorizontal: 18, gap: 12 }]}>
        <SectionTitle>Choose a topic</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Any topic" on={!topic} onPress={() => setTopicSlug(null)} />
          {BAYAN_TOPICS.map((b) => <Chip key={b.slug} label={b.title} on={b.slug === topicSlug} onPress={() => setTopicSlug(b.slug)} />)}
        </View>
        {topic && (
          <View style={[styles.card, { backgroundColor: t.accentSoft, borderColor: t.border }]}>
            <Text style={{ color: t.accentDark, fontWeight: '700', fontSize: 16 }}>{topic.title}</Text>
            <Text style={{ color: t.muted }}>{topic.why}</Text>
            <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap' }}>
              <ExternalLink href={topicSearchUrl(topic, 'Urdu')}>All Urdu bayans ↗</ExternalLink>
              <ExternalLink href={topicSearchUrl(topic, 'English')}>All English lectures ↗</ExternalLink>
            </View>
          </View>
        )}

        <SectionTitle>Scholars</SectionTitle>
        {SCHOLARS.map((s) => (
          <View key={s.slug} style={[styles.card, shadow, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={[styles.avatar, { backgroundColor: t.goldSoft }]}>
                <Icon name="mic" size={18} color={t.gold} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{s.name}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{s.lang} · {s.region}</Text>
              </View>
            </View>
            <Text style={{ color: t.text, lineHeight: 21 }}>{s.known}</Text>
            <ExternalLink href={bayanSearchUrl(s, topic)}>{topic ? `${topic.title} by ${shortName(s.name)} ↗` : 'Watch bayans ↗'}</ExternalLink>
          </View>
        ))}
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18, marginTop: 8 }}>
          Scholars from different schools of thought are listed to help you find talks; this is not an endorsement of every view. Each link opens a YouTube search, so the videos come from YouTube, not from this app.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
