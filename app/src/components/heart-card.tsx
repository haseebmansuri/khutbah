import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FAMILIES, moodBySlug, QUICK_MOODS } from '@/lib/content/heart';
import { lastWeek, useHeartLog } from '@/lib/heart-log';
import { useT } from '@/lib/i18n';
import { radius, useTheme } from '@/lib/theme';
import { Display, Text } from './text';

const open = (mood?: string) => router.push(mood ? { pathname: '/heart', params: { mood } } : '/heart');

/** Today: "How is your heart today?" with a few feelings; the rest are one tap away. */
export function HeartCard() {
  const t = useTheme();
  const T = useT();
  const log = useHeartLog();
  const today = lastWeek(log)[6].entry;

  return (
    <Animated.View entering={FadeInDown.duration(500)} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
      <View style={{ gap: 4 }}>
        <Text style={{ color: t.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 }}>{T('A MOMENT FOR YOU')}</Text>
        <Display style={{ color: t.text, fontSize: 24, lineHeight: 31 }}>{T('How is your heart today?')}</Display>
        {today ? <Text style={{ color: t.muted, fontSize: 13 }}>{T('Today you named: {m}', { m: moodBySlug(today.mood)?.label ?? '' })}</Text> : null}
      </View>
      <View style={styles.chips}>
        {QUICK_MOODS.map((slug) => {
          const m = moodBySlug(slug)!;
          return (
            <Pressable key={slug} accessibilityRole="button" accessibilityLabel={T(m.label)} onPress={() => open(slug)} style={({ pressed }) => [styles.chip, { borderColor: t.border, backgroundColor: t.cardAlt, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
              <View style={[styles.dot, { backgroundColor: FAMILIES[m.family].sky[2] }]} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 14 }}>{T(m.label)}</Text>
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" accessibilityLabel={T('More feelings →')} onPress={() => open()} style={({ pressed }) => [styles.chip, styles.more, { borderColor: t.faint, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 14 }}>{T('More feelings →')}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 18, gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  more: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
