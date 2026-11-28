import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glyph } from '@/components/glyph';
import { Icon, type IconName } from '@/components/icon';
import { KhutbahCard } from '@/components/khutbah-card';
import { Arch, Pattern } from '@/components/pattern';
import { PrayerCard } from '@/components/prayer-card';
import { Display, Text } from '@/components/text';
import { ArabicText, Button, Card, column, SectionTitle, TranslationText } from '@/components/ui';
import { api } from '@/lib/api';
import { formatHijri, HIJRI_MONTHS, fridayTopic, nextFriday, toHijri, upcomingDays } from '@/lib/content/calendar';
import { useT, useUiLocale } from '@/lib/i18n';
import { pickTranslation, useSettings } from '@/lib/languages';
import { quran, TOPICS } from '@/lib/library';
import { radius, shadow, useTheme } from '@/lib/theme';
import type { KhutbahSummary } from '@/lib/types';

const DAY = 86400000;

function jumuahLabel(T: ReturnType<typeof useT>, locale: string, now = new Date()) {
  const friday = nextFriday(now);
  const days = Math.round((friday.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
  return { when: days === 0 ? T('Today') : days === 1 ? T('Tomorrow') : T('In {n} days', { n: days }), date: friday.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) };
}

// Verses of hope and remembrance, one per day.
const DAILY = ['94:5', '2:286', '13:28', '65:3', '39:53', '2:152', '2:186', '2:153', '3:173', '14:7', '50:16', '29:69', '20:114', '9:40', '65:2', '3:139', '94:6', '2:155'];

function ayahOfTheDay() {
  const keys = DAILY.filter((k) => quran.verses[k]);
  const key = keys[Math.floor(Date.now() / DAY) % keys.length];
  return { key, v: quran.verses[key] };
}

const EXPLORE: { title: string; sub: string; icon: IconName; go: () => void }[] = [
  { title: 'Qur’an', sub: '114 surahs · 7 languages', icon: 'book', go: () => router.push('/quran') },
  { title: 'Hadith', sub: 'Bukhari, Muslim, 40 Nawawi', icon: 'library', go: () => router.push('/learn') },
  { title: 'Duas', sub: 'For every moment', icon: 'hands', go: () => router.push('/duas') },
  { title: 'Bayans', sub: 'Scholars by topic', icon: 'video', go: () => router.push('/bayans') },
  { title: '99 Names', sub: 'Asma ul-Husna', icon: 'heart', go: () => router.push({ pathname: '/learn/[slug]', params: { slug: 'names' } }) },
  { title: 'Calendar', sub: 'Islamic days & why', icon: 'calendar', go: () => router.push('/khutbah') },
  { title: 'Tasbih', sub: 'Count your dhikr', icon: 'sparkle', go: () => router.push('/tasbih') },
  { title: 'Qibla', sub: 'Direction of the Ka‘bah', icon: 'compass', go: () => router.push('/qibla') },
];

export default function Home() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { language } = useSettings();
  const T = useT();
  const [items, setItems] = useState<KhutbahSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const jumuah = jumuahLabel(T, useUiLocale());
  const topic = fridayTopic();
  const hijri = formatHijri(toHijri(new Date()));
  const upcoming = upcomingDays().slice(0, 3);
  const { key, v } = ayahOfTheDay();
  const ayahTr = pickTranslation(v.tr, language.code);

  useEffect(() => {
    api.khutbahs().then(setItems, (e: Error) => setError(e.message));
  }, []);

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <View style={[styles.hero, { backgroundColor: t.hero, paddingTop: insets.top + 22 }]}>
        <Pattern color={t.gold} opacity={0.22} size={64} />
        <View style={styles.arch}>
          <Arch color={t.gold} width={150} height={190} opacity={0.35} />
        </View>
        <View style={[column, { gap: 18, paddingHorizontal: 20 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={[styles.brand, { borderColor: t.gold }]}>
              <Icon name="mosque" size={16} color={t.gold} />
              <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 2, fontSize: 12 }}>KHUTBAH</Text>
            </View>
            <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel={`Settings. Language: ${language.label}`} style={[styles.langPill, { borderColor: 'rgba(245,239,227,0.35)' }]}>
              <Icon name="globe" size={14} color={t.heroText} />
              <Text style={{ color: t.heroText, fontWeight: '700', fontSize: 13 }}>{language.native}</Text>
            </Pressable>
          </View>
          <View style={{ gap: 4 }}>
            <ArabicText size={30} style={{ color: t.gold, textAlign: 'left', writingDirection: 'ltr' }}>السَّلَامُ عَلَيْكُمْ</ArabicText>
            <Display style={{ color: t.heroText, fontSize: 36, lineHeight: 44 }}>{T('Assalamu alaikum')}</Display>
            <Text style={{ color: t.heroMuted, fontSize: 14 }}>
              {hijri} · {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
            </Text>
          </View>

          <View style={[styles.jumuah, shadow, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: t.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }}>{T('NEXT JUMU‘AH')}</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>{jumuah.date}</Text>
            </View>
            <Display style={{ color: t.text, fontSize: 30 }}>{jumuah.when}</Display>
            <Pressable onPress={() => router.push('/khutbah')} accessibilityRole="link" style={[styles.topic, { backgroundColor: t.accentSoft }]}>
              <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700' }}>{T('A FITTING TOPIC THIS WEEK')}</Text>
              <Text style={{ color: t.accentDark, fontSize: 16, fontWeight: '700' }}>{topic.title}</Text>
            </Pressable>
            <View style={styles.ctaRow}>
              <Button label={T('Listen with my phone')} icon="mic" kind="gold" onPress={() => router.push('/listen')} style={{ flexGrow: 1 }} />
              <Button label={T('Join my mosque')} icon="scan" onPress={() => router.push('/join')} style={{ flexGrow: 1 }} />
            </View>
            <Pressable onPress={() => router.push({ pathname: '/live/[code]', params: { code: 'DEMO01' } })} accessibilityRole="button" style={{ alignSelf: 'center', padding: 6 }}>
              <Text style={{ color: t.accent, fontWeight: '700' }}>{T('See a sample khutbah →')}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={[column, { paddingHorizontal: 18, gap: 14 }]}>
        <SectionTitle>{T('Prayer times')}</SectionTitle>
        <PrayerCard />

        <SectionTitle>{T('Ayah of the day')}</SectionTitle>
        <Card>
          <ArabicText size={28}>{v.ar}</ArabicText>
          <TranslationText lang={ayahTr.fallback ? 'en' : language.code} size={16} style={{ marginTop: 6 }}>
            {ayahTr.text}
          </TranslationText>
          <View style={styles.cardFoot}>
            <Text style={{ color: t.gold, fontWeight: '700' }}>
              {v.surahName} {key}
            </Text>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Pressable onPress={() => router.push({ pathname: '/quran/[n]', params: { n: String(v.surah), ayah: String(v.ayah) } })} accessibilityRole="link">
                <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Read surah')}</Text>
              </Pressable>
              <Pressable onPress={() => Share.share({ message: `${v.ar}\n\n${ayahTr.text}\n\n(Qur’an ${key})` }).catch(() => {})} accessibilityRole="button" accessibilityLabel="Share">
                <Icon name="share" size={18} color={t.muted} />
              </Pressable>
            </View>
          </View>
        </Card>

        <SectionTitle action={T('See all')} onAction={() => router.push('/duas')}>{T('How are you feeling?')}</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 18 }}>
          {TOPICS.filter((x) => x.kind === 'feeling').map((x) => (
            <Pressable
              key={x.slug}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/library/[slug]', params: { slug: x.slug } })}
              style={({ pressed }) => [styles.mood, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.8 : 1 }]}>
              <Glyph e={x.emoji} size={44} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 13 }}>{x.title}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <SectionTitle action={T('Calendar')} onAction={() => router.push('/khutbah')}>{T('Coming up')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {upcoming.map((u, i) => (
            <Pressable key={u.day.slug} onPress={() => router.push({ pathname: '/calendar/[slug]', params: { slug: u.day.slug } })} style={[styles.upRow, i < upcoming.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
              <View style={[styles.upDate, { backgroundColor: t.goldSoft }]}>
                <Text style={{ color: t.gold, fontWeight: '700', fontSize: 18 }}>{u.date.getDate()}</Text>
                <Text style={{ color: t.gold, fontSize: 11, fontWeight: '700' }}>{u.date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{u.day.title}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{u.ongoing ? T('Now') : u.inDays === 1 ? T('Tomorrow') : T('In {n} days', { n: u.inDays })} · {u.day.day} {HIJRI_MONTHS[u.day.month - 1].name}</Text>
              </View>
              <Icon name="chevron" size={18} color={t.faint} />
            </Pressable>
          ))}
        </Card>

        <SectionTitle>{T('Explore')}</SectionTitle>
        <View style={styles.grid}>
          {EXPLORE.map((e) => (
            <Pressable key={e.title} onPress={e.go} accessibilityRole="link" style={({ pressed }) => [styles.tile, shadow, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.85 : 1 }]}>
              <View style={[styles.tileIcon, { backgroundColor: t.accentSoft }]}>
                <Icon name={e.icon} size={22} color={t.accent} />
              </View>
              <Display style={{ color: t.text, fontSize: 18 }}>{T(e.title)}</Display>
              <Text style={{ color: t.muted, fontSize: 12 }} numberOfLines={1}>{T(e.sub)}</Text>
            </Pressable>
          ))}
        </View>

        <SectionTitle action={T('All')} onAction={() => router.push('/khutbah')}>{T('Recent khutbahs')}</SectionTitle>
        {!items && !error && <ActivityIndicator style={{ margin: 24 }} color={t.accent} />}
        {error && <Text style={{ color: t.live }}>Couldn’t load khutbahs. ({error})</Text>}
        {items?.slice(0, 2).map((k) => <KhutbahCard key={k.id} k={k} />)}

        <View style={[styles.promise, { backgroundColor: t.goldSoft }]}>
          <Icon name="shield" size={20} color={t.gold} />
          <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>
            {T('Qur’an text is always the verified original. Every translation and dua shows whether a scholar has reviewed it. No account, no tracking.')}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { paddingBottom: 26, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden', marginBottom: 6 },
  arch: { position: 'absolute', right: -10, top: 30 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  langPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  jumuah: { borderRadius: radius.lg, padding: 20, gap: 8, borderWidth: StyleSheet.hairlineWidth },
  topic: { borderRadius: 14, padding: 12, gap: 2 },
  ctaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  mood: { width: 100, height: 100, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  upDate: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '30%', flexGrow: 1, minWidth: 150, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 6 },
  tileIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  promise: { flexDirection: 'row', gap: 12, alignItems: 'center', borderRadius: 16, padding: 14, marginTop: 16 },
});
