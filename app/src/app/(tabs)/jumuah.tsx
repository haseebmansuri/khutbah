import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { KhutbahCard } from '@/components/khutbah-card';
import { Pattern } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { Button, Card, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { formatHijri, fridayTopic, HIJRI_MONTHS, JUMUAH_SUNNAHS, JUMUAH_TOPICS, MOON_NOTE, toHijri, upcomingDays, type Upcoming } from '@/lib/content/calendar';
import { useT, useUiLocale } from '@/lib/i18n';
import { useSettings } from '@/lib/languages';
import { radius, TAB_SPACE, useTheme } from '@/lib/theme';
import { formatClock, useSavedKhutbahs } from '@/lib/sessions';
import type { KhutbahSummary } from '@/lib/types';

const go = (slug: string) => router.push({ pathname: '/calendar/[slug]', params: { slug } });

/** Same words as Home: "Now" only inside a period of several days, so a one-day Eid reads "Today". */
function upcomingWhen(T: ReturnType<typeof useT>, u: Upcoming) {
  if (u.ongoing && (u.day.days ?? 1) > 1) return T('Now');
  return u.inDays === 0 ? T('Today') : u.inDays === 1 ? T('Tomorrow') : T('In {n} days', { n: u.inDays });
}

export default function KhutbahTab() {
  const t = useTheme();
  const T = useT();
  const locale = useUiLocale();
  const { settings } = useSettings();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<KhutbahSummary[] | null>(null);
  const [openMonth, setOpenMonth] = useState<number | null>(null);
  const today = toHijri(new Date());
  // The jama'at time decides when "this Friday" moves on to next week, as on Home.
  const topic = fridayTopic(new Date(), settings.jumuahTime);
  const upcoming = upcomingDays().slice(0, 6);
  const saved = useSavedKhutbahs();

  useEffect(() => {
    api.khutbahs().then(setItems, () => setItems([]));
  }, []);

  return (
    <Page contentStyle={{ paddingTop: insets.top + 20, paddingBottom: TAB_SPACE }}>
      <PageTitle kicker={T('The khutbah')} title={T('Live')} subtitle={T('Follow the khutbah in your language, live or recorded, and know what this time of the year is about.')} />

      <View style={[styles.live, { backgroundColor: t.hero }]}>
        <Pattern color={t.gold} opacity={0.2} />
        <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.2, fontSize: 12 }}>{T('LISTEN NOW')}</Text>
        <Display style={{ color: t.heroText, fontSize: 26, lineHeight: 32 }}>{T('Understand every word of the khutbah')}</Display>
        <Text style={{ color: t.heroMuted, lineHeight: 21 }}>{T('Hold your phone up in the masjid, or join your mosque’s live stream with a code.')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
          <Button label={T('Listen with my phone')} icon="mic" kind="gold" onPress={() => router.push('/listen')} style={{ flexGrow: 1 }} />
          <Button label={T('Join with code')} icon="scan" kind="secondary" onPress={() => router.push('/join')} style={{ flexGrow: 1 }} />
        </View>
        <Pressable onPress={() => router.push({ pathname: '/live/[code]', params: { code: 'DEMO01' } })} style={{ alignSelf: 'center', padding: 6 }}>
          <Text style={{ color: t.heroText, fontWeight: '700' }}>{T('See a sample khutbah →')}</Text>
        </Pressable>
      </View>

      <SectionTitle>{T('This Friday')}</SectionTitle>
      <Card onPress={() => go(topic.season?.slug ?? topic.topic?.slug ?? '')} style={{ gap: 8 }}>
        <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>{topic.season ? `SEASON: ${topic.season.title.toUpperCase()}` : T('SUGGESTED TOPIC')}</Text>
        <Display style={{ color: t.text, fontSize: 22 }}>{topic.title}</Display>
        <Text style={{ color: t.muted, lineHeight: 21 }} numberOfLines={3}>{topic.why}</Text>
        <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Ayat, hadith and points →')}</Text>
      </Card>

      <SectionTitle action={T('Search')} onAction={() => router.push('/khutbahs')}>{T('My khutbahs')}</SectionTitle>
      {saved && saved.length === 0 && (
        <Card style={{ gap: 6 }}>
          <Text style={{ color: t.text, fontWeight: '700' }}>{T('Nothing saved yet')}</Text>
          <Text style={{ color: t.muted, lineHeight: 20 }}>{T('Every khutbah you follow is saved here when you press Stop, with a summary, key lessons, the verses quoted and one thing to act on this week.')}</Text>
        </Card>
      )}
      {saved && saved.length > 0 && (
        <Card style={{ padding: 0 }}>
          {saved.slice(0, 8).map((k, i) => (
            <ListRow
              key={k.id}
              icon={k.actionDone ? 'check' : 'book'}
              title={k.analysis?.title ?? k.title}
              subtitle={`${new Date(k.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${formatClock(k.endedAt - k.startedAt)} · ${k.lines.length} lines${k.actionDone ? ' · action done' : ''}`}
              last={i === Math.min(saved.length, 8) - 1}
              onPress={() => router.push({ pathname: '/notes/[id]', params: { id: k.id } })}
            />
          ))}
        </Card>
      )}

      <SectionTitle>{T('Recorded khutbahs')}</SectionTitle>
      {!items && <ActivityIndicator color={t.accent} />}
      {items?.map((k) => <KhutbahCard key={k.id} k={k} />)}

      <SectionTitle>{T('Islamic calendar')}</SectionTitle>
      <Card style={{ gap: 6 }}>
        <Text style={{ color: t.muted, fontSize: 13 }}>{T('Today')}</Text>
        <Display style={{ color: t.text, fontSize: 24 }}>{formatHijri(today)}</Display>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 4 }}>
          <Icon name="moon" size={16} color={t.gold} />
          <Text style={{ color: t.muted, fontSize: 12, lineHeight: 18, flex: 1 }}>{MOON_NOTE}</Text>
        </View>
      </Card>
      <Card style={{ padding: 0 }}>
        {upcoming.map((u, i) => (
          <ListRow
            key={u.day.slug}
            title={u.day.title}
            subtitle={`${upcomingWhen(T, u)} · ${u.date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })} · ${u.day.day} ${HIJRI_MONTHS[u.day.month - 1].name}`}
            right={<View style={[styles.dot, { backgroundColor: u.inDays < 30 ? t.gold : t.border }]} />}
            last={i === upcoming.length - 1}
            onPress={() => go(u.day.slug)}
          />
        ))}
      </Card>

      <SectionTitle>{T('The twelve months')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        {HIJRI_MONTHS.map((m, i) => {
          const open = openMonth === m.n;
          return (
            <View key={m.n} style={i < 11 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }}>
              <Pressable onPress={() => setOpenMonth(open ? null : m.n)} accessibilityRole="button" aria-expanded={open} style={[styles.month, m.n === today.m && { backgroundColor: t.accentSoft }]}>
                <Text style={{ color: t.gold, fontWeight: '700', width: 24 }}>{m.n}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{m.name}{m.n === today.m ? ' · now' : ''}</Text>
                  <Text style={{ color: t.muted, fontSize: 12 }}>{m.meaning}{m.sacred ? ' · sacred month' : ''}</Text>
                </View>
                <Text style={{ color: t.accent, fontSize: 20, fontFamily: 'Amiri_400Regular' }}>{m.ar}</Text>
              </Pressable>
              {open && (
                <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}>
                  <Text style={{ color: t.text, lineHeight: 22 }}>{m.about}</Text>
                  <Text style={{ color: t.muted, fontWeight: '700', fontSize: 12, marginTop: 4 }}>KHUTBAH TOPICS</Text>
                  {m.topics.map((x) => <Text key={x} style={{ color: t.text }}>• {x}</Text>)}
                </View>
              )}
            </View>
          );
        })}
      </Card>

      <SectionTitle>{T('Topics for any Jumu‘ah')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        {JUMUAH_TOPICS.map((x, i) => <ListRow key={x.slug} title={x.title} subtitle={x.why} last={i === JUMUAH_TOPICS.length - 1} onPress={() => go(x.slug)} />)}
      </Card>

      <SectionTitle>{T('Sunnahs of Friday')}</SectionTitle>
      <Card style={{ gap: 14 }}>
        {JUMUAH_SUNNAHS.map((s) => (
          <View key={s.title} style={{ gap: 2 }}>
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{s.title}</Text>
            <Text style={{ color: t.muted, lineHeight: 20 }}>{s.detail}</Text>
            <Text style={{ color: t.gold, fontSize: 12, fontWeight: '700' }}>{s.source}</Text>
          </View>
        ))}
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  live: { borderRadius: radius.lg, padding: 20, gap: 8, overflow: 'hidden' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  month: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
});
