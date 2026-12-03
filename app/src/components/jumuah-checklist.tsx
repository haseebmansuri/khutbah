import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { tick } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { dayKey, deviceStore } from '@/lib/local-store';
import { radius, useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Display, Text } from './text';

// The sunnahs of Friday, ticked off through the day. A new Friday starts a fresh list.
const ITEMS: { id: string; label: string; src: string; go?: () => void }[] = [
  { id: 'ghusl', label: 'Ghusl before Jumuʿah', src: 'Bukhari 877' },
  { id: 'clothes', label: 'Wear your best clothes and perfume', src: 'Bukhari 883' },
  { id: 'early', label: 'Go early to the masjid', src: 'Bukhari 881' },
  { id: 'kahf', label: 'Read Sūrat al-Kahf', src: 'al-Ḥākim', go: () => router.push({ pathname: '/quran/[n]', params: { n: '18' } }) },
  { id: 'salawat', label: 'Send abundant salawat', src: 'Abu Dawud 1047', go: () => router.push({ pathname: '/tasbih', params: { d: 'salawat-ummi' } }) },
  { id: 'hour', label: 'Make dua in the last hour before Maghrib', src: 'Abu Dawud 1048' },
];

const store = deviceStore<{ day: string; done: string[] }>('khutbah.friday.v1', { day: '', done: [] });

export function JumuahChecklist() {
  const t = useTheme();
  const T = useT();
  const s = store.useValue();
  const today = dayKey();
  const done = s.day === today ? s.done : [];
  const all = done.length === ITEMS.length;

  const toggle = (id: string) => {
    const on = !done.includes(id);
    const next = on ? [...done, id] : done.filter((x) => x !== id);
    store.update(() => ({ day: today, done: next }));
    tick(on && next.length === ITEMS.length ? 'done' : 'select');
  };

  return (
    <Animated.View entering={FadeInDown.duration(500)} layout={LinearTransition} style={[styles.card, { backgroundColor: t.card, borderColor: t.night ? 'rgba(216,184,106,0.35)' : t.border }]}>
      <View style={{ gap: 4 }}>
        <Text style={{ color: t.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 }}>{T('JUMUʿAH')}</Text>
        <Display style={{ color: t.text, fontSize: 24 }}>{all ? T('May Allah accept it from you') : T('Your Friday, step by step')}</Display>
      </View>
      <View style={[styles.track, { backgroundColor: t.goldSoft }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: ITEMS.length, now: done.length }}>
        <Animated.View layout={LinearTransition} style={[styles.fill, { width: `${(done.length / ITEMS.length) * 100}%`, backgroundColor: t.gold }]} />
      </View>
      {ITEMS.map((it) => {
        const on = done.includes(it.id);
        return (
          <View key={it.id} style={styles.row}>
            <Pressable accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={it.label} onPress={() => toggle(it.id)} style={styles.tap}>
              <View style={[styles.box, { borderColor: on ? t.gold : t.border, backgroundColor: on ? t.gold : 'transparent' }]}>{on && <Icon name="check" size={14} color="#1C1608" strokeWidth={3} />}</View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: on ? t.muted : t.text, fontWeight: '700', fontSize: 15, textDecorationLine: on ? 'line-through' : 'none' }}>{T(it.label)}</Text>
                <Text style={{ color: t.faint, fontSize: 12 }}>{it.src}</Text>
              </View>
            </Pressable>
            {it.go && (
              <Pressable accessibilityRole="link" accessibilityLabel={`Open: ${it.label}`} hitSlop={8} onPress={it.go} style={[styles.go, { backgroundColor: t.accentSoft }]}>
                <Icon name="chevron" size={16} color={t.accent} />
              </Pressable>
            )}
          </View>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 18, gap: 10 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginBottom: 4 },
  fill: { height: 6, borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  box: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  go: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
