import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/languages';
import { formatTime, prayerTimes } from '@/lib/prayer';
import { fonts, radius, useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Text } from './text';

const W = 340;
const H = 150;
// The day's arc: a quadratic curve from Fajr (left) to Isha (right).
const P0 = { x: 18, y: 92 };
const P1 = { x: 170, y: -18 };
const P2 = { x: 322, y: 92 };
const at = (u: number) => ({
  x: (1 - u) ** 2 * P0.x + 2 * (1 - u) * u * P1.x + u ** 2 * P2.x,
  y: (1 - u) ** 2 * P0.y + 2 * (1 - u) * u * P1.y + u ** 2 * P2.y,
});
const CURVE = `M${P0.x} ${P0.y} Q${P1.x} ${P1.y} ${P2.x} ${P2.y}`;
/** Arc length up to u, measured once in small steps. */
const LENGTHS = (() => {
  const out = [0];
  let prev = at(0);
  for (let i = 1; i <= 200; i++) {
    const p = at(i / 200);
    out.push(out[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }
  return out;
})();
const TOTAL = LENGTHS[200];

/** Today's prayers along the arc of the day; the dot moves with the time. */
export function PrayerArc({ now }: { now: Date }) {
  const t = useTheme();
  const T = useT();
  const { settings } = useSettings();
  const place = settings.place;
  if (!place) {
    return (
      <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={[styles.card, { backgroundColor: t.card, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
        <Icon name="clock" size={22} color={t.gold} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{T('Prayer times and qibla')}</Text>
          <Text style={{ color: t.muted }}>{T('Choose your city to see them here.')}</Text>
        </View>
        <Icon name="chevron" size={18} color={t.faint} />
      </Pressable>
    );
  }
  const times = prayerTimes(place, settings.madhab, now);
  const start = times[0].time.getTime();
  const end = times[5].time.getTime();
  const frac = (d: Date) => Math.min(1, Math.max(0, (d.getTime() - start) / (end - start)));
  const nowU = frac(now);
  const next = times.find((p) => p.key !== 'sunrise' && p.time > now);
  const me = at(nowU);

  return (
    <Pressable onPress={() => router.push('/reminders')} accessibilityRole="button" accessibilityLabel={`${T('Prayer times')}: ${times.map((p) => `${p.name} ${formatTime(p.time, place.tz)}`).join(', ')}`} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Path d={CURVE} fill="none" stroke={t.border} strokeWidth={3} strokeLinecap="round" />
        <Path d={CURVE} fill="none" stroke={t.accent} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${TOTAL} ${TOTAL}`} strokeDashoffset={TOTAL * (1 - LENGTHS[Math.round(nowU * 200)] / TOTAL)} />
        {times.map((p, i) => {
          const pt = at(frac(p.time));
          const low = i === 1 || i === 5;
          const ly = 112 + (low ? 26 : 0);
          const lx = Math.min(322, Math.max(18, pt.x));
          const isNext = next?.key === p.key;
          return (
            <G0 key={p.key}>
              <Circle cx={pt.x} cy={pt.y} r={3.5} fill={t.card} stroke={isNext ? t.gold : t.muted} strokeWidth={1.5} />
              <Line x1={pt.x} y1={pt.y + 6} x2={pt.x} y2={ly - 11} stroke={t.border} />
              <SvgText x={lx} y={ly} fontSize={10.5} fontFamily={isNext ? fonts.bold : fonts.medium} fill={isNext ? t.gold : t.muted} textAnchor="middle">
                {T(p.name)}
              </SvgText>
              <SvgText x={lx} y={ly + 12} fontSize={9.5} fontFamily={fonts.body} fill={t.faint} textAnchor="middle">
                {formatTime(p.time, place.tz).replace(/\s?[ap]m$/i, '')}
              </SvgText>
            </G0>
          );
        })}
        <Circle cx={me.x} cy={me.y} r={7} fill={t.gold} stroke={t.card} strokeWidth={3} />
      </Svg>
    </Pressable>
  );
}

/** A fragment inside SVG (react-native-svg has no keyed fragment of its own). */
function G0({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 14 },
});
