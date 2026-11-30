import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { Button, Card, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { SCHOLARS } from '@/lib/content/bayans';
import { KNOWLEDGE } from '@/lib/content/knowledge';
import { data, useData } from '@/lib/data';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

const BOOK_ICON: Record<string, string> = { bukhari: '📗', muslim: '📘', nawawi: '📜', qudsi: '✨', dehlawi: '🕌' };
const BOOK_NOTE: Record<string, string> = {
  bukhari: 'The most authentic collection, compiled by Imam al-Bukhari',
  muslim: 'The second most authentic collection, by Imam Muslim',
  nawawi: 'The 42 foundational hadith every Muslim should know',
  qudsi: 'Forty sayings in which the Prophet ﷺ relates from Allah',
  dehlawi: 'Forty short hadith chosen by the great scholar of Delhi',
};

export default function Learn() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const [tries, setTries] = useState(0);
  const books = useData(() => data.hadithBooks(), [tries]);
  const order = ['nawawi', 'qudsi', 'dehlawi', 'bukhari', 'muslim'];
  const sorted = [...(books.value ?? [])].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

  return (
    <Page contentStyle={{ paddingTop: insets.top + 20 }}>
      <PageTitle title={T('Learn')} subtitle={T('Hadith books, the basics of the deen, the 99 Names, the prophets, and bayans from trusted scholars.')} />

      <SectionTitle>{T('Hadith books')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        {books.loading && <ActivityIndicator color={t.accent} style={{ margin: 24 }} />}
        {books.error && (
          <View style={{ padding: 16, gap: 10, alignItems: 'flex-start' }}>
            <Text style={{ color: t.muted }}>{T('Couldn’t load the hadith books. Check your internet connection and try again.')}</Text>
            <Button kind="secondary" label={T('Try again')} onPress={() => setTries((x) => x + 1)} />
          </View>
        )}
        {sorted.map((b, i) => (
          <ListRow
            key={b.key}
            emoji={BOOK_ICON[b.key] ?? '📖'}
            title={b.title}
            subtitle={`${b.count.toLocaleString('en-IN')} hadith · ${BOOK_NOTE[b.key] ?? ''}`}
            last={i === sorted.length - 1}
            onPress={() => router.push({ pathname: '/hadith/[book]', params: { book: b.key } })}
          />
        ))}
      </Card>

      <SectionTitle>{T('Know your deen')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        {KNOWLEDGE.map((k, i) => (
          <ListRow key={k.slug} emoji={k.icon} title={k.title} subtitle={k.intro} last={i === KNOWLEDGE.length - 1} onPress={() => router.push({ pathname: '/learn/[slug]', params: { slug: k.slug } })} />
        ))}
      </Card>

      <SectionTitle action={T('All scholars')} onAction={() => router.push('/bayans')}>{T('Bayans')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        <ListRow icon="video" title={T('Bayans by topic and scholar')} subtitle={SCHOLARS.slice(0, 5).map((s) => s.name.replace(/^(Maulana|Mufti|Dr|Muhammad) /, '')).join(', ') + ' and more'} onPress={() => router.push('/bayans')} last />
      </Card>

      <View style={{ height: 8 }} />
      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
        Hadith text and translations via github.com/fawazahmed0/hadith-api, with gradings where the source gives them. For rulings, ask a scholar you trust.
      </Text>
    </Page>
  );
}
