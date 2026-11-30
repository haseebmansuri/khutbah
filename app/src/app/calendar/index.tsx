import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHero } from '@/components/hero';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card, column, ListRow, SectionTitle } from '@/components/ui';
import { HIJRI_MONTHS, MOON_NOTE, SPECIAL_DAYS, toHijri, upcomingDays, type SpecialDay } from '@/lib/content/calendar';
import { radius, useTheme } from '@/lib/theme';

// The Islamic (Hijri) calendar: a month grid with the Gregorian date of every
// day, today and Fridays marked, special days you can tap, month by month,
// with what each month means and the special days coming up.

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** n calendar days later, at midnight. Not n × 24 hours: on a daylight-saving day that would skip or repeat a date. */
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** The Gregorian dates of the Hijri month `offset` months from the current one. */
function hijriMonth(offset: number) {
  const today = midnight(new Date());
  const h = toHijri(today);
  const idx = h.y * 12 + (h.m - 1) + offset;
  const y = Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  // Start near the expected first day, then walk to the exact one.
  let probe = addDays(today, Math.round(offset * 29.53 - (h.d - 1)));
  for (let i = 0; i < 40; i++) {
    const p = toHijri(probe);
    if (p.y === y && p.m === m && p.d === 1) break;
    const ahead = p.y * 12 + p.m - 1 > y * 12 + m - 1 || (p.y === y && p.m === m && p.d > 1);
    probe = addDays(probe, ahead ? -1 : 1);
  }
  const days: { date: Date; d: number }[] = [];
  for (let d = probe; days.length < 31; d = addDays(d, 1)) {
    const p = toHijri(d);
    if (p.m !== m) break;
    days.push({ date: d, d: p.d });
  }
  return { y, m, days, today: today.getTime() };
}

/**
 * Special days that fall on a Hijri day (including multi-day periods such as the first ten of Dhul Hijjah),
 * the most specific first: 10 Dhul Hijjah is Eid al-Adha before it is one of the first ten days.
 */
const specialOn = (m: number, d: number) =>
  SPECIAL_DAYS.filter((s) => s.month === m && d >= s.day && d < s.day + (s.days ?? 1)).sort((a, b) => (a.days ?? 1) - (b.days ?? 1));

export default function CalendarScreen() {
  const t = useTheme();
  const [offset, setOffset] = useState(0);
  const month = useMemo(() => hijriMonth(offset), [offset]);
  const info = HIJRI_MONTHS[month.m - 1];
  const upcoming = useMemo(() => upcomingDays().slice(0, 6), []);
  const first = month.days[0]?.date ?? new Date();
  const last = month.days.at(-1)?.date ?? first;
  const short = (d: Date, year: boolean) => d.toLocaleDateString('en-GB', year ? { month: 'short', year: 'numeric' } : { month: 'short' });
  const span =
    first.getMonth() === last.getMonth()
      ? first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
      : `${short(first, first.getFullYear() !== last.getFullYear())} – ${short(last, true)}`;
  const lead = first.getDay();
  const cells: ({ date: Date; d: number } | null)[] = [...Array(lead).fill(null), ...month.days];
  while (cells.length % 7) cells.push(null);
  const inMonth = SPECIAL_DAYS.filter((s) => s.month === month.m).sort((a, b) => a.day - b.day);
  const open = (s: SpecialDay) => router.push({ pathname: '/calendar/[slug]', params: { slug: s.slug } });

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Islamic calendar' }} />
      <ScreenHero dark kicker="ISLAMIC CALENDAR" title={`${info.name} ${month.y} AH`} intro={`${info.meaning}${info.sacred ? ' · a sacred month' : ''} · ${span}`} />
      <View style={[column, { paddingHorizontal: 12, gap: 12 }]}>
        <View style={styles.nav}>
          <Pressable onPress={() => setOffset(offset - 1)} accessibilityRole="button" accessibilityLabel="Previous month" style={[styles.navBtn, { borderColor: t.border, backgroundColor: t.card }]}>
            <Text style={{ color: t.accent, fontWeight: '700', fontSize: 18 }}>‹</Text>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{info.name}</Text>
            <Text style={{ color: t.accent, fontSize: 20, fontFamily: 'Amiri_400Regular' }}>{info.ar}</Text>
          </View>
          <Pressable onPress={() => setOffset(offset + 1)} accessibilityRole="button" accessibilityLabel="Next month" style={[styles.navBtn, { borderColor: t.border, backgroundColor: t.card }]}>
            <Text style={{ color: t.accent, fontWeight: '700', fontSize: 18 }}>›</Text>
          </Pressable>
        </View>
        {offset !== 0 && (
          <Pressable onPress={() => setOffset(0)} accessibilityRole="button" style={{ alignSelf: 'center' }}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>Back to this month</Text>
          </Pressable>
        )}

        <View style={[styles.grid, { backgroundColor: t.card, borderColor: t.border }]}>
          {WEEKDAYS.map((w) => (
            <View key={w} style={styles.cell}>
              <Text style={{ color: w === 'Fri' ? t.gold : t.muted, fontSize: 12, fontWeight: '700' }}>{w}</Text>
            </View>
          ))}
          {cells.map((c, i) => {
            if (!c) return <View key={`e${i}`} style={styles.cell} />;
            const isToday = c.date.getTime() === month.today;
            const isFriday = c.date.getDay() === 5;
            const special = specialOn(month.m, c.d);
            const label = `${c.d} ${info.name}, ${c.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${special.length ? `: ${special.map((s) => s.title).join(', ')}` : ''}`;
            return (
              <Pressable
                key={c.d}
                onPress={special.length ? () => open(special[0]) : undefined}
                disabled={!special.length}
                accessibilityRole={special.length ? 'button' : undefined}
                accessibilityLabel={label}
                style={[styles.cell, styles.day, isFriday && { backgroundColor: t.accentSoft }, isToday && { backgroundColor: t.accent }, special.length > 0 && !isToday && { borderColor: t.gold, borderWidth: 1.5 }]}>
                <Text style={{ color: isToday ? t.accentText : t.text, fontWeight: '700', fontSize: 16 }}>{c.d}</Text>
                <Text style={{ color: isToday ? t.accentText : t.muted, fontSize: 10 }}>{c.date.getDate() === 1 || c.d === 1 ? c.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : c.date.getDate()}</Text>
                {special.length > 0 && <View style={[styles.dot, { backgroundColor: isToday ? t.accentText : t.gold }]} />}
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Legend color={t.accent} label="Today" filled />
          <Legend color={t.accentSoft} label="Friday" filled />
          <Legend color={t.gold} label="Special day (tap it)" />
        </View>

        {inMonth.length > 0 && (
          <>
            <SectionTitle>{`In ${info.name}`}</SectionTitle>
            <Card style={{ padding: 0 }}>
              {inMonth.map((s, i) => (
                <ListRow key={s.slug} icon="calendar" title={s.title} subtitle={`${s.day}${s.days ? `–${s.day + s.days - 1}` : ''} ${info.name}`} last={i === inMonth.length - 1} onPress={() => open(s)} />
              ))}
            </Card>
          </>
        )}

        <SectionTitle>{`About ${info.name}`}</SectionTitle>
        <Card style={{ gap: 8 }}>
          <Text style={{ color: t.text, lineHeight: 22 }}>{info.about}</Text>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 12, marginTop: 4 }}>KHUTBAH TOPICS</Text>
          {info.topics.map((x) => (
            <Text key={x} style={{ color: t.text }}>
              • {x}
            </Text>
          ))}
        </Card>

        <SectionTitle>Coming up</SectionTitle>
        <Card style={{ padding: 0 }}>
          {upcoming.map((u, i) => (
            <ListRow
              key={u.day.slug}
              title={u.day.title}
              subtitle={`${u.ongoing ? 'Now' : u.inDays === 0 ? 'Today' : `In ${u.inDays} days`} · ${u.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${u.day.day} ${HIJRI_MONTHS[u.day.month - 1].name}`}
              last={i === upcoming.length - 1}
              onPress={() => open(u.day)}
            />
          ))}
        </Card>

        <View style={[styles.note, { backgroundColor: t.goldSoft }]}>
          <Icon name="moon" size={16} color={t.gold} />
          <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>{MOON_NOTE}</Text>
        </View>
        <Pressable onPress={() => router.push('/jumuah')} accessibilityRole="link" style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>All twelve months and Jumu‘ah topics →</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function Legend({ color, label, filled }: { color: string; label: string; filled?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: filled ? color : 'transparent', borderColor: color, borderWidth: filled ? 0 : 1.5 }} />
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  navBtn: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: radius.lg, borderWidth: 1, padding: 6 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, minHeight: 34 },
  day: { minHeight: 54, borderRadius: 12, borderWidth: 1.5, borderColor: 'transparent', gap: 1 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 14, padding: 12 },
});
