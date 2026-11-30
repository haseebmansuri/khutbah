import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Display, Text } from '@/components/text';
import { ArabicText, Chip, column, Page } from '@/components/ui';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

type Dhikr = { slug: string; ar: string; name: string; meaning: string; target: number };

// After every salah: 33 + 33 + 34 (Sahih Muslim 597). The rest are common daily adhkar.
const DHIKR: Dhikr[] = [
  { slug: 'subhanallah', ar: 'سُبْحَانَ اللَّهِ', name: 'SubhanAllah', meaning: 'Glory be to Allah', target: 33 },
  { slug: 'alhamdulillah', ar: 'الْحَمْدُ لِلَّهِ', name: 'Alhamdulillah', meaning: 'All praise is for Allah', target: 33 },
  { slug: 'allahuakbar', ar: 'اللَّهُ أَكْبَرُ', name: 'Allahu Akbar', meaning: 'Allah is the Greatest', target: 34 },
  { slug: 'astaghfirullah', ar: 'أَسْتَغْفِرُ اللَّهَ', name: 'Astaghfirullah', meaning: 'I seek Allah’s forgiveness', target: 100 },
  { slug: 'tahlil', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ', name: 'La ilaha illallah', meaning: 'There is no god but Allah', target: 100 },
  { slug: 'salawat', ar: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ', name: 'Salawat', meaning: 'O Allah, send blessings on Muhammad ﷺ', target: 100 },
];

const KEY = 'khutbah.tasbih.v1';
type Saved = { slug: string; count: number; total: number };

function tick(strong = false) {
  if (Platform.OS === 'web') {
    try {
      navigator.vibrate?.(strong ? 60 : 8);
    } catch {
      /* no vibration on this device */
    }
    return;
  }
  (strong ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync()).catch(() => {});
}

export default function Tasbih() {
  const t = useTheme();
  const T = useT();
  const [slug, setSlug] = useState(DHIKR[0].slug);
  const [count, setCount] = useState(0);
  const [total, setTotal] = useState(0);
  const d = DHIKR.find((x) => x.slug === slug) ?? DHIKR[0];

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const s = JSON.parse(raw) as Saved;
        setSlug(s.slug);
        setCount(s.count);
        setTotal(s.total);
      })
      .catch(() => {});
  }, []);

  const save = (next: Saved) => AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});

  const press = () => {
    const c = count + 1;
    const done = c % d.target === 0;
    tick(done);
    setCount(c);
    setTotal(total + 1);
    save({ slug, count: c, total: total + 1 });
  };
  const choose = (s: string) => {
    setSlug(s);
    setCount(0);
    save({ slug: s, count: 0, total });
  };
  const reset = () => {
    setCount(0);
    save({ slug, count: 0, total });
  };

  const inRound = count % d.target;
  const rounds = Math.floor(count / d.target);
  // A finished round stays on "33 of 33" (not 0) until the next tap, on screen and for screen readers alike.
  const shown = count > 0 && inRound === 0 ? d.target : inRound;
  const progress = shown / d.target;
  const R = 120;
  const C = 2 * Math.PI * R;

  return (
    <Page contentStyle={{ paddingTop: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DHIKR.map((x) => <Chip key={x.slug} label={`${x.name} · ${x.target}`} on={x.slug === slug} onPress={() => choose(x.slug)} />)}
      </View>

      <View style={[column, { alignItems: 'center', gap: 6, marginTop: 22 }]}>
        <ArabicText size={34} style={{ textAlign: 'center', color: t.accent }}>{d.ar}</ArabicText>
        <Text style={{ color: t.muted, fontSize: 15 }}>{d.meaning}</Text>
      </View>

      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={`Count ${d.name}. ${shown} of ${d.target}`}
        style={({ pressed }) => [styles.ring, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
        <Svg width={280} height={280} viewBox="0 0 280 280" style={StyleSheet.absoluteFill}>
          <Circle cx={140} cy={140} r={R} stroke={t.border} strokeWidth={12} fill={t.card} />
          <Circle cx={140} cy={140} r={R} stroke={t.gold} strokeWidth={12} fill="none" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={C * (1 - progress)} rotation={-90} origin="140,140" />
        </Svg>
        <Display style={{ color: t.text, fontSize: 72, lineHeight: 84 }}>{shown}</Display>
        <Text style={{ color: t.muted, fontWeight: '700' }}>{T('of {n}', { n: d.target })}</Text>
        <Text style={{ color: t.faint, fontSize: 12, marginTop: 6 }}>{T('Tap anywhere on the circle')}</Text>
      </Pressable>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
        <Stat label={T('Rounds')} value={rounds} />
        <Stat label={T('This dhikr')} value={count} />
        <Stat label={T('All time')} value={total} />
      </View>

      <Pressable onPress={reset} accessibilityRole="button" style={[styles.reset, { borderColor: t.border }]}>
        <Icon name="reset" size={16} color={t.muted} />
        <Text style={{ color: t.muted, fontWeight: '700' }}>{T('Start again')}</Text>
      </Pressable>
      <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', marginTop: 16, lineHeight: 18 }}>
        After every salah: SubhanAllah 33, Alhamdulillah 33, Allahu Akbar 34 (Sahih Muslim 597). The phone buzzes softly on each count and strongly at the end of a round.
      </Text>
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <Display style={{ color: t.accent, fontSize: 24 }}>{value}</Display>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { width: 280, height: 280, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginVertical: 22 },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, marginTop: 20 },
});
