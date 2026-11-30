import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { PassageRows, VerseList } from '@/components/passage';
import { Text } from '@/components/text';
import { column, SectionTitle } from '@/components/ui';
import { HIJRI_MONTHS, JUMUAH_TOPICS, MOON_NOTE, SPECIAL_DAYS, upcomingDays, type Upcoming } from '@/lib/content/calendar';
import { useT } from '@/lib/i18n';
import { radius, useTheme } from '@/lib/theme';
import { NotFound } from '../+not-found';

/**
 * Same rule as Home: "Now" only inside a period of several days, so a one-day
 * Eid reads "Today", and tomorrow is never "In 1 days". English like the rest of this page.
 */
function whenLabel(u: Upcoming) {
  if (u.ongoing && (u.day.days ?? 1) > 1) return 'Now';
  return u.inDays === 0 ? 'Today' : u.inDays === 1 ? 'Tomorrow' : `In ${u.inDays} days`;
}

function Bullets({ items, icon = 'check' }: { items: string[]; icon?: 'check' | 'mic' }) {
  const t = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: t.card, borderColor: t.border }]}>
      {items.map((p) => (
        <View key={p} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <View style={{ paddingTop: 2 }}>
            <Icon name={icon} size={16} color={t.gold} />
          </View>
          <Text style={{ color: t.text, fontSize: 15, lineHeight: 22, flex: 1 }}>{p}</Text>
        </View>
      ))}
    </View>
  );
}

export default function CalendarDayScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTheme();
  const T = useT();
  const day = SPECIAL_DAYS.find((d) => d.slug === slug);
  const topic = JUMUAH_TOPICS.find((d) => d.slug === slug);

  if (topic) {
    return (
      <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
        <Stack.Screen options={{ title: topic.title }} />
        <ScreenHero kicker="Jumu‘ah topic" title={topic.title} intro={topic.why} />
        <View style={[column, { paddingHorizontal: 16, gap: 10 }]}>
          <SectionTitle>What to cover</SectionTitle>
          <Bullets items={topic.points} icon="mic" />
          <SectionTitle>Ayat for this khutbah</SectionTitle>
        </View>
        <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
          <VerseList>{topic.ayat.map((keys, i) => <PassageRows key={keys.join()} passage={{ keys }} shaded={i % 2 === 1} />)}</VerseList>
        </View>
      </ScrollView>
    );
  }
  if (!day) return <NotFound title={T('This day isn’t in the calendar')} to={{ label: T('Open the calendar'), href: '/calendar' }} />;

  const next = upcomingDays().find((u) => u.day.slug === day.slug);
  const month = HIJRI_MONTHS[day.month - 1];
  const when = `${day.day}${day.days ? `–${day.day + day.days - 1}` : ''} ${month.name}`;

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: day.title }} />
      <ScreenHero dark kicker={when} title={day.title} intro={next ? `${whenLabel(next)} · around ${next.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}` : undefined} />
      <View style={[column, { paddingHorizontal: 16, gap: 10 }]}>
        <SectionTitle>Why it matters</SectionTitle>
        <Text style={{ color: t.text, fontSize: 16, lineHeight: 25 }}>{day.why}</Text>
        {day.note ? (
          <View style={[styles.note, { backgroundColor: t.goldSoft }]}>
            <Icon name="alert" size={16} color={t.gold} />
            <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>{day.note}</Text>
          </View>
        ) : null}
        <SectionTitle>What to do</SectionTitle>
        <Bullets items={day.practices} />
        <SectionTitle>Khutbah topics</SectionTitle>
        <Bullets items={day.topics} icon="mic" />
        {day.hadith.length > 0 && <SectionTitle>From the hadith</SectionTitle>}
        {day.hadith.map((h) => (
          <View key={h.source} style={[styles.box, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={{ color: t.text, fontSize: 15, lineHeight: 23, fontStyle: 'italic' }}>“{h.text}”</Text>
            <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{h.source}</Text>
          </View>
        ))}
        <SectionTitle>From the Qur’an</SectionTitle>
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
        <VerseList>{day.ayat.map((keys, i) => <PassageRows key={keys.join()} passage={{ keys }} shaded={i % 2 === 1} />)}</VerseList>
      </View>
      <View style={[column, styles.note, { backgroundColor: t.accentSoft, margin: 16, width: undefined }]}>
        <Icon name="moon" size={16} color={t.accent} />
        <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>{MOON_NOTE}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 14, padding: 12 },
});
