import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { Card, ExternalLink, Page, PageTitle, SectionTitle } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Every source of content and code the app uses, its licence, and what is still being checked.
// Kept in step with RESEARCH.md §5 (data-source and licensing matrix). Honest by design: where the
// rights are unclear we say so here, and DECISIONS.md P-6 is the plan to fix it.

type Status = 'ok' | 'review';
type Source = { what: string; name: string; licence: string; href: string; status: Status; note?: string };

const CONTENT: Source[] = [
  { what: 'Qur’an Arabic text', name: 'Tanzil Project', licence: 'CC BY 3.0 · verbatim, with attribution', href: 'https://tanzil.net', status: 'review', note: 'Qur’an text © 2007-2021 Tanzil Project; tanzil.net has the latest version. Being checked: the app shows the Bismillah apart from verse 1, and the licence asks for the text unchanged.' },
  { what: 'Uthmani script and word by word', name: 'Quran.com (Quran Foundation)', licence: 'Quran Foundation developer terms', href: 'https://api-docs.quran.foundation/legal/developer-terms/', status: 'review', note: 'Being moved to the licensed delivery route the terms require.' },
  { what: 'Qur’an translations (English, Urdu, Hindi, Bengali, Malayalam, Tamil)', name: 'Taqi Usmani; Farooq Khan & Ahmed; Muhiuddin Khan; Abdul Hameed & Kunhi Mohammed; Jan Trust · via fawazahmed0/quran-api', licence: 'Rights held by each translator or publisher', href: 'https://github.com/fawazahmed0/quran-api', status: 'review', note: 'Some are licensed for non-commercial use only. Moving to QuranEnc.com editions, shown unmodified.' },
  { what: 'Tafsir (Al-Mukhtasar; Urdu Ibn Kathir)', name: 'Tafsir Center for Quranic Studies · via spa5k/tafsir_api', licence: 'Not stated by the mirror', href: 'https://github.com/spa5k/tafsir_api', status: 'review', note: 'Al-Mukhtasar will come directly from QuranEnc.com.' },
  { what: 'Hadith collections and gradings', name: 'fawazahmed0/hadith-api (from sunnah.com and other sites)', licence: 'Translators’ rights not stated', href: 'https://github.com/fawazahmed0/hadith-api', status: 'review', note: 'Translators to be named and permission sought, or the Sunnah.com API used.' },
  { what: 'Recitation', name: 'Mishary Alafasy · everyayah.com', licence: 'No published terms', href: 'https://everyayah.com', status: 'review' },
  { what: 'Masjid names and locations', name: 'OpenStreetMap contributors', licence: 'ODbL 1.0', href: 'https://www.openstreetmap.org/copyright', status: 'ok', note: 'Prayer and Jumu‘ah times come from each masjid.' },
  { what: 'Duas, phrasebook, calendar and lessons', name: 'Written for this app, with hadith numbers cited', licence: 'Ours', href: 'https://github.com/haseebmansuri/khutbah', status: 'ok', note: 'The khutbah phrasebook is waiting for a scholar’s review.' },
];

const CODE: Source[] = [
  { what: 'Prayer times', name: 'adhan-js (Batoul Apps)', licence: 'MIT', href: 'https://github.com/batoulapps/adhan-js', status: 'ok' },
  { what: 'Speech to text (Listen with my phone)', name: 'The browser’s own speech recognition (Google in Chrome, Apple in Safari)', licence: 'The browser maker’s terms', href: 'https://developer.mozilla.org/docs/Web/API/Web_Speech_API', status: 'ok', note: 'The microphone’s sound goes to the browser maker’s speech service; the app keeps only the text.' },
  { what: 'Translation of the imam’s own words', name: 'Gemma 4 E4B (Google, open model) on the masjid’s own computer; otherwise Google Translate’s free web service', licence: 'Apache-2.0 (Gemma); Google’s terms', href: 'https://ai.google.dev/gemma', status: 'ok', note: 'Each sentence (text only) is sent to the translator. Qur’an verses and known khutbah formulas are never machine-translated.' },
  { what: 'Harakat on the imam’s words (opt-in)', name: 'CATT diacritizer (Abjad AI)', licence: 'Apache-2.0', href: 'https://github.com/abjadai/catt', status: 'ok' },
  { what: 'Arabic and Qur’an fonts', name: 'Amiri and Amiri Quran (Khaled Hosny)', licence: 'SIL Open Font License 1.1', href: 'https://github.com/aliftype/amiri', status: 'ok' },
  { what: 'Urdu font', name: 'Noto Nastaliq Urdu (Google)', licence: 'SIL Open Font License 1.1', href: 'https://fonts.google.com/noto/specimen/Noto+Nastaliq+Urdu', status: 'ok' },
  { what: 'Text fonts', name: 'DM Sans and Marcellus', licence: 'SIL Open Font License 1.1', href: 'https://fonts.google.com', status: 'ok' },
  { what: 'QR codes', name: 'node-qrcode (Ryan Day)', licence: 'MIT', href: 'https://github.com/soldair/node-qrcode', status: 'ok' },
  { what: 'App framework', name: 'Expo and React Native', licence: 'MIT', href: 'https://github.com/expo/expo', status: 'ok' },
];

export default function Credits() {
  const t = useTheme();
  const review = CONTENT.filter((s) => s.status === 'review').length;
  return (
    <Page>
      <Stack.Screen options={{ title: 'Credits & licences' }} />
      <PageTitle title="Credits & licences" subtitle="Where every text, translation, font and library in this app comes from, and under what terms." />
      <Card style={{ gap: 6, borderColor: t.gold }}>
        <Text style={{ color: t.text, fontWeight: '700' }}>{review} sources are under licence review</Text>
        <Text style={{ color: t.muted, lineHeight: 20 }}>
          They are marked below. Before any paid or wide release they will be replaced by editions we may publish, or used with the publisher’s written permission. Qur’an verses are always shown from these established texts and translations, never machine-translated.
        </Text>
      </Card>
      <SectionTitle>Qur’an, hadith and content</SectionTitle>
      {CONTENT.map((s) => (
        <SourceCard key={s.what} s={s} />
      ))}
      <SectionTitle>Fonts and code</SectionTitle>
      {CODE.map((s) => (
        <SourceCard key={s.what} s={s} />
      ))}
    </Page>
  );
}

function SourceCard({ s }: { s: Source }) {
  const t = useTheme();
  return (
    <Card style={{ gap: 4 }}>
      <View style={styles.head}>
        <Text style={{ color: t.text, fontWeight: '700', flex: 1 }}>{s.what}</Text>
        <View style={[styles.badge, { backgroundColor: s.status === 'ok' ? t.accentSoft : t.goldSoft }]}>
          <Text style={{ color: s.status === 'ok' ? t.accentDark : t.gold, fontSize: 11, fontWeight: '700' }}>{s.status === 'ok' ? 'LICENSED' : 'UNDER REVIEW'}</Text>
        </View>
      </View>
      <ExternalLink href={s.href}>{s.name}</ExternalLink>
      <Text style={{ color: t.muted, fontSize: 13 }}>{s.licence}</Text>
      {s.note ? <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>{s.note}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
