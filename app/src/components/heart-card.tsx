import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { FAMILIES, moodBySlug, QUICK_MOODS } from '@/lib/content/heart';
import { deleteJournal, lastWeek, useHeartLog } from '@/lib/heart-log';
import { useT } from '@/lib/i18n';
import { radius, shadow, useTheme } from '@/lib/theme';
import { Sky } from './sky';
import { Icon } from './icon';
import { Display, Text } from './text';

const open = (mood?: string) => router.push(mood ? { pathname: '/heart', params: { mood } } : '/heart');

/** Home: "How is your heart today?", a few feelings, the week of check-ins and private notes. */
export function HeartCard() {
  const t = useTheme();
  const T = useT();
  const log = useHeartLog();
  const week = lastWeek(log);
  const today = week[6].entry;
  const [notes, setNotes] = useState(false);

  return (
    <Animated.View entering={FadeInDown.duration(500)} style={[styles.card, shadow]}>
      <Sky colors={today ? FAMILIES[today.family].sky : ['#10261D', '#1E4A3A', '#6E9C83']} />
      <View style={{ gap: 4 }}>
        <Text style={styles.kicker}>{T('A MOMENT FOR YOU')}</Text>
        <Display style={styles.title}>{T('How is your heart today?')}</Display>
        {today ? <Text style={styles.sub}>{T('Today you named: {m}', { m: moodBySlug(today.mood)?.label ?? '' })}</Text> : null}
      </View>
      <View style={styles.chips}>
        {QUICK_MOODS.map((slug) => (
          <Pressable key={slug} accessibilityRole="button" onPress={() => open(slug)} style={({ pressed }) => [styles.chip, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
            <Text style={styles.chipText}>{T(moodBySlug(slug)!.label)}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={() => open()} style={({ pressed }) => [styles.chip, styles.more, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
          <Text style={[styles.chipText, { color: '#10261D' }]}>{T('More feelings →')}</Text>
        </Pressable>
      </View>

      <View style={styles.week} accessible accessibilityLabel={`Your heart this week: ${week.map((d) => (d.entry ? FAMILIES[d.entry.family].name : 'no check-in')).join(', ')}`}>
        {week.map((d) => (
          <View key={d.date.toDateString()} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
            <View style={[styles.dot, d.entry ? { backgroundColor: FAMILIES[d.entry.family].sky[2], borderColor: 'transparent' } : null, d.today && styles.todayDot]} />
            <Text style={[styles.day, d.today && { color: '#F5EFE3' }]}>{d.today ? T('Today') : d.date.toLocaleDateString('en-GB', { weekday: 'narrow' })}</Text>
          </View>
        ))}
      </View>

      {log.journal.length > 0 && (
        <Pressable accessibilityRole="button" aria-expanded={notes} onPress={() => setNotes(!notes)} style={styles.notesBtn}>
          <Icon name="shield" size={14} color="#E8C97E" />
          <Text style={{ color: '#F5EFE3', fontWeight: '700', fontSize: 13, flex: 1 }}>{T('Your private notes ({n})', { n: log.journal.length })}</Text>
          <Icon name="down" size={16} color="#F5EFE3" />
        </Pressable>
      )}
      {notes &&
        log.journal.slice(0, 20).map((j) => (
          <Animated.View key={j.at} entering={FadeIn} style={[styles.note, { borderColor: t.border }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: '#F5EFE3', fontSize: 14, lineHeight: 20 }}>{j.text}</Text>
              <Text style={{ color: 'rgba(245,239,227,0.55)', fontSize: 11 }}>
                {moodBySlug(j.mood)?.label} · {new Date(j.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete this note" hitSlop={8} onPress={() => deleteJournal(j.at)}>
              <Icon name="trash" size={16} color="rgba(245,239,227,0.6)" />
            </Pressable>
          </Animated.View>
        ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: 20, gap: 16, overflow: 'hidden', backgroundColor: '#10261D' },
  kicker: { color: '#E8C97E', fontSize: 12, fontWeight: '700', letterSpacing: 1.3 },
  title: { color: '#F5EFE3', fontSize: 26, lineHeight: 33 },
  sub: { color: 'rgba(245,239,227,0.75)', fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  more: { backgroundColor: '#E8C97E', borderColor: '#E8C97E' },
  chipText: { color: '#F5EFE3', fontWeight: '700', fontSize: 14 },
  week: { flexDirection: 'row', paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  todayDot: { borderWidth: 2, borderColor: '#F5EFE3' },
  day: { color: 'rgba(245,239,227,0.55)', fontSize: 11, fontWeight: '700' },
  notesBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.2)' },
});
