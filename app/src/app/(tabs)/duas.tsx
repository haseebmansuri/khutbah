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

/**
 * Everyday words for each topic and dua category in Hindi, Urdu and Roman Urdu.
 * The titles are English only, and the search box suggests these words in the
 * app language (udaas, imtehaan, safar, neend), so they have to find something.
 */
const WORDS: Record<string, string> = {
  // Feelings
  sad: 'उदास ग़म दुख اداس غم دکھ udaas gham dukh',
  anxious: 'परेशान फ़िक्र चिंता घबराहट پریشان فکر گھبراہٹ pareshan fikr chinta ghabrahat tension worry',
  angry: 'ग़ुस्सा غصہ ghussa gussa',
  grateful: 'शुक्र शुक्रगुज़ार شکر شکرگزار shukr shukar shukarguzar',
  lonely: 'अकेला अकेलापन तन्हा اکیلا اکیلاپن تنہا akela akelapan tanha',
  lost: 'भटका रास्ता हिदायत بھٹکا راستہ ہدایت bhatka raasta hidayat',
  guilty: 'गुनाह शर्मिंदा तौबा گناہ شرمندہ توبہ gunah sharminda tauba tawbah',
  impatient: 'इंतज़ार सब्र انتظار صبر intezaar intezar sabr',
  // Life moments
  exams: 'इम्तिहान परीक्षा पढ़ाई امتحان پڑھائی imtehaan imtihan padhai exam',
  marriage: 'शादी निकाह شادی نکاح shaadi nikah',
  parenthood: 'बच्चा औलाद माँ बाप بچہ اولاد والدین bachcha bacha aulaad walidain',
  illness: 'बीमारी बीमार शिफ़ा بیماری بیمار شفا beemari bimari beemar shifa',
  grief: 'ग़म मौत इंतक़ाल غم موت انتقال gham maut intiqaal',
  work: 'काम नौकरी रोज़ी रिज़्क़ کام نوکری روزی رزق kaam naukri rozi rizq job',
  travel: 'सफ़र यात्रा سفر safar',
  'new-start': 'नई शुरुआत نئی شروعات آغاز nayi shuruaat shuru',
  ramadan: 'रमज़ान रोज़ा رمضان روزہ ramzan roza',
  // Dua categories
  'morning-evening': 'सुबह शाम صبح شام subah shaam',
  sleep: 'नींद सोना सोने نیند سونا سونے neend sona sone',
  food: 'खाना पीना کھانا پینا khana peena',
  'home-mosque': 'घर मस्जिद گھر مسجد ghar masjid',
  hardship: 'मुसीबत परेशानी तकलीफ़ डर مصیبت پریشانی تکلیف ڈر musibat pareshani takleef darr',
  forgiveness: 'माफ़ी तौबा इस्तिग़फ़ार معافی توبہ استغفار maafi tauba istighfar',
  family: 'परिवार माँ बाप वालिदैन बच्चे خاندان والدین بچے parivaar khandaan walidain bachche',
  knowledge: 'इल्म पढ़ाई हिदायत علم پڑھائی ہدایت ilm padhai hidayat',
  health: 'बीमारी शिफ़ा सेहत بیماری شفا صحت beemari bimari shifa sehat',
  loss: 'ग़म नुक़सान मौत غم نقصان موت gham nuqsaan nuksan maut',
  rizq: 'रिज़्क़ रोज़ी नौकरी कारोबार رزق روزی نوکری کاروبار rizq rozi naukri karobar',
  rabbana: 'रब्बना क़ुरआन ربنا قرآن rabbana quran',
  salawat: 'दुरूद सलवात درود صلوات durood darood salawat',
};

/**
 * Folds spellings that people type differently: Hindi with or without the nukta
 * (two spellings of safar; NFD splits the one-character nukta letters), Arabic or
 * Urdu letters for ye, kaf and he, vowel marks, and doubled Roman vowels (udaas, udas).
 */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\u093C/g, '')
    .replace(/\u064A/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/\u0647/g, '\u06C1')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/([aeiou])\1+/g, '$1');

export default function Duas() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const q = fold(query.trim());
  const has = (slug: string, ...s: string[]) => !q || [...s, WORDS[slug] ?? ''].some((x) => fold(x).includes(q));
  const feelings = TOPICS.filter((x) => x.kind === 'feeling' && has(x.slug, x.title, x.intro));
  const moments = TOPICS.filter((x) => x.kind === 'moment' && has(x.slug, x.title, x.intro));
  const cats = DUA_CATEGORIES.filter((c) => has(c.slug, c.title, c.intro));

  return (
    <Page contentStyle={{ paddingTop: insets.top + 20 }}>
      <PageTitle title={T('Duas & comfort')} subtitle={T('Qur’an, duas and bayans for how you feel, where you are in life, and every moment of the day.')} />
      <View style={[styles.search, { backgroundColor: t.card, borderColor: t.border }]}>
        <Icon name="search" size={18} color={t.faint} />
        <TextInput value={query} onChangeText={setQuery} placeholder={T('Search: sad, exams, travel, sleep…')} placeholderTextColor={t.faint} style={[styles.input, { color: t.text, fontFamily: fonts.body }]} accessibilityLabel="Search duas" />
      </View>

      {!q && (
        <Card style={{ padding: 0, marginTop: 14 }}>
          <ListRow icon="sparkle" title={T('Tasbih counter')} subtitle={T('Dhikr for after salah, morning, evening, Jumuʿah and hard times, with any count you choose')} onPress={() => router.push('/tasbih')} last />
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
            <ListRow key={c.slug} emoji={c.icon} title={c.title} subtitle={`${duaCount(c.duas.length)} · ${c.intro}`} last={i === cats.length - 1} onPress={() => router.push({ pathname: '/duas/[slug]', params: { slug: c.slug } })} />
          ))}
        </Card>
      )}
      {!feelings.length && !moments.length && !cats.length && <Text style={{ color: t.muted, marginTop: 20 }}>{T('Nothing matches “{q}”.', { q: query.trim() })}</Text>}
    </Page>
  );
}

const duaCount = (n: number) => (n === 1 ? '1 dua' : `${n} duas`);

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
        <Text style={{ color: t.muted, fontSize: 12 }} numberOfLines={wide ? 1 : 2}>{wide ? topic.intro : `${topic.ayat.length === 1 ? '1 ayah' : `${topic.ayat.length} ayat`} · ${duaCount(topic.duas.length)}`}</Text>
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
