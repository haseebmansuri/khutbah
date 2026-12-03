import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useSettings } from '@/lib/languages';
import { sunHours, useTheme } from '@/lib/theme';

// The sky through a day, on a reference clock where the sun rises at 7.07 and sets at 18.00.
const NIGHT = ['#03070F', '#0A1622', '#0F2520'];
const SKY: [number, string[]][] = [
  [0, NIGHT], [5.4, NIGHT], [5.9, ['#0E1630', '#3A3558', '#8C6A78']], [6.6, ['#2A3F6B', '#C98A7A', '#F0C48F']], [7.4, ['#6FA3CC', '#BFD8E6', '#F3E6CF']],
  [12, ['#5E9BD0', '#A9CDE6', '#F3EAD8']], [15.6, ['#76A2C6', '#D9CFAE', '#F1E2C2']], [17.4, ['#4A4E7A', '#D58A6A', '#F2C07E']], [18.1, ['#252447', '#8E4F6A', '#D7875E']],
  [18.8, ['#0E1430', '#2A2848', '#4A3550']], [19.5, NIGHT], [24, NIGHT],
];
const RISE = 7.07;
const SET = 18;
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const A = hex(a);
  const B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
function skyAt(h: number) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const [h0, c0] = SKY[i];
    const [h1, c1] = SKY[i + 1];
    if (h >= h0 && h <= h1) return c0.map((c, j) => mix(c, c1[j], (h - h0) / (h1 - h0 || 1)));
  }
  return NIGHT;
}
const nightness = (h: number) => (h < 5.6 || h > 19.2 ? 1 : h > 7.2 && h < 17.6 ? 0 : h <= 7.2 ? 1 - (h - 5.6) / 1.6 : (h - 17.6) / 1.6);

/** The real hour moved onto the reference clock, so the sky matches the real sunrise and Maghrib. */
export function skyHour(hour: number, rise: number, set: number) {
  if (hour >= rise && hour < set) return RISE + ((hour - rise) / (set - rise)) * (SET - RISE);
  const h = hour < rise ? hour + 24 : hour;
  return (SET + ((h - set) / (24 + rise - set)) * (24 + RISE - SET)) % 24;
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = seeded(7);
const STARS = Array.from({ length: 90 }, () => ({ x: rnd() * 100, y: rnd() * 70, r: rnd() * 1.1 + 0.35, g: rnd() > 0.5 }));

/** A full-width sky that follows the time of day, with the content laid over it. */
export function SkyHero({ now, children, top }: { now: Date; children: ReactNode; top: number }) {
  const t = useTheme();
  const { settings } = useSettings();
  const { rise, set } = sunHours(settings.place, settings.madhab, now);
  const real = skyHour(now.getHours() + now.getMinutes() / 60, rise, set);
  // A chosen Day or Night look brings its own sky, so the text on it stays readable.
  const realNight = nightness(real) > 0.5;
  const h = settings.appearance === 'day' && realNight ? 12 : settings.appearance === 'night' && !realNight ? 22 : real;
  const [a, b, c] = skyAt(h);
  const night = nightness(h);
  const isSun = h >= RISE && h < SET;
  const f = isSun ? (h - RISE) / (SET - RISE) : ((h < RISE ? h + 24 : h) - SET) / (24 + RISE - SET);
  const orb = { left: `${8 + f * 84}%` as const, top: `${40 - Math.sin(Math.PI * f) * 28}%` as const };

  return (
    <View style={[styles.hero, { paddingTop: top + 40 }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={a} />
            <Stop offset="0.46" stopColor={b} />
            <Stop offset="0.78" stopColor={c} />
            <Stop offset="1" stopColor={t.background} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sky)" />
      </Svg>

      {night > 0.05 && <Stars opacity={night} />}

      <View pointerEvents="none" style={[styles.orb, orb, { opacity: isSun ? 1 : Math.max(0.3, night) }]}>
        {isSun ? <Sun /> : <Moon />}
      </View>

      {night > 0.05 && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: night }]}>
          <Lantern left="18%" top={top - 6} delay={0} duration={5000} />
          <Lantern left="66%" top={top - 4} delay={1200} duration={6400} />
          <Lantern left="34%" top={top - 26} delay={600} duration={5700} scale={0.72} />
        </View>
      )}

      <Skyline color={t.night ? '#08100D' : '#E9DBC0'} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

function Stars({ opacity }: { opacity: number }) {
  const twinkle = useSharedValue(1);
  useEffect(() => {
    twinkle.value = withRepeat(withTiming(0.35, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [twinkle]);
  const a = useAnimatedStyle(() => ({ opacity: twinkle.value }));
  const layer = (g: boolean) => (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      {STARS.filter((s) => s.g === g).map((s, i) => (
        <Ellipse key={i} cx={s.x} cy={s.y} rx={s.r * 0.28} ry={s.r * 0.13} fill="#FFF6DD" />
      ))}
    </Svg>
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <View style={StyleSheet.absoluteFill}>{layer(true)}</View>
      <Animated.View style={[StyleSheet.absoluteFill, a]}>{layer(false)}</Animated.View>
    </View>
  );
}

function Sun() {
  return (
    <Svg width={150} height={150} viewBox="0 0 150 150">
      <Defs>
        <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#F8D27A" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#F8D27A" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="disc" cx="40%" cy="40%" r="60%">
          <Stop offset="0" stopColor="#FFF7DA" />
          <Stop offset="0.55" stopColor="#F8D27A" />
          <Stop offset="1" stopColor="#F2B24E" />
        </RadialGradient>
      </Defs>
      <Circle cx={75} cy={75} r={75} fill="url(#glow)" />
      <Circle cx={75} cy={75} r={23} fill="url(#disc)" />
    </Svg>
  );
}

function Moon() {
  return (
    <Svg width={150} height={150} viewBox="0 0 150 150">
      <Defs>
        <RadialGradient id="mglow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#F3E9C8" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#F3E9C8" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={75} cy={75} r={60} fill="url(#mglow)" />
      {/* A crescent: the lit disc minus a shifted one. */}
      <Path d="M84 57 A19 19 0 1 0 84 93 A15 15 0 1 1 84 57 Z" fill="#F3E9C8" />
    </Svg>
  );
}

function Lantern({ left, top, delay, duration, scale = 1 }: { left: `${number}%`; top: number; delay: number; duration: number; scale?: number }) {
  const sway = useSharedValue(-3);
  const glow = useSharedValue(0.85);
  useEffect(() => {
    sway.value = withDelay(delay, withRepeat(withTiming(3, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 1400 }), withTiming(0.75, { duration: 1800 })), -1, true);
  }, [sway, glow, delay, duration]);
  const swing = useAnimatedStyle(() => ({ transform: [{ translateY: -45 }, { rotate: `${sway.value}deg` }, { translateY: 45 }, { scale }] }));
  const light = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <Animated.View style={[styles.lantern, { left, top }, swing]}>
      <Animated.View style={[styles.lanternGlow, light]}>
        <Svg width={110} height={110}>
          <Defs>
            <RadialGradient id="lg" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFD98A" stopOpacity="0.45" />
              <Stop offset="1" stopColor="#FFD98A" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={55} cy={55} r={55} fill="url(#lg)" />
        </Svg>
      </Animated.View>
      <Svg width={30} height={90} viewBox="0 0 30 90">
        <Line x1="15" y1="0" x2="15" y2="40" stroke="#C9A55A" strokeWidth="1" />
        <Path d="M9 44 L15 37 L21 44 Z" fill="#C9A55A" />
        <Rect x="8" y="44" width="14" height="3" rx="1" fill="#A8873F" />
        <Path d="M8 47 h14 l3 8 v12 l-3 8 h-14 l-3 -8 v-12 z" fill="#FFD98A" opacity={0.92} />
        <Path d="M8 47 h14 l3 8 v12 l-3 8 h-14 l-3 -8 v-12 z M15 47 v28 M5 61 h20" fill="none" stroke="#A8873F" strokeWidth="1.4" />
        <Path d="M10 75 h10 l-5 7 z" fill="#A8873F" />
      </Svg>
    </Animated.View>
  );
}

/** Domes and minarets along the bottom of the sky. */
function Skyline({ color }: { color: string }) {
  const dome = (cx: number, base: number, r: number, w: number, k: string) => (
    <G key={k}>
      <Rect x={cx - w / 2} y={base} width={w} height={92 - base} />
      <Ellipse cx={cx} cy={base} rx={r} ry={r * 0.9} />
      <Rect x={cx - 0.8} y={base - r * 0.9 - 8} width={1.6} height={9} />
      <Circle cx={cx} cy={base - r * 0.9 - 9} r={2} />
    </G>
  );
  const minaret = (x: number, top: number, k: string) => (
    <G key={k}>
      <Rect x={x - 3} y={top} width={6} height={92 - top} />
      <Rect x={x - 5} y={top + 12} width={10} height={3} />
      <Path d={`M${x - 3} ${top} Q${x} ${top - 12} ${x + 3} ${top}z`} />
    </G>
  );
  return (
    <Svg style={styles.skyline} width="100%" height={92} viewBox="0 0 390 92" preserveAspectRatio="none">
      <G fill={color} opacity={0.85}>
        <Rect x={0} y={78} width={390} height={14} />
        {dome(70, 62, 16, 46, 'a')}
        {dome(40, 72, 9, 26, 'b')}
        {dome(100, 72, 9, 26, 'c')}
        {minaret(18, 30, 'd')}
        {minaret(122, 30, 'e')}
        {dome(290, 66, 13, 40, 'f')}
        {minaret(262, 44, 'g')}
        {minaret(318, 44, 'h')}
        {dome(350, 74, 7, 24, 'i')}
        <Rect x={150} y={70} width={90} height={22} />
        <Path d="M160 70 q8 -12 16 0z M182 70 q8 -12 16 0z M204 70 q8 -12 16 0z M226 70 q6 -10 12 0z" />
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  hero: { overflow: 'hidden', minHeight: 520, justifyContent: 'flex-end' },
  orb: { position: 'absolute', width: 150, height: 150, marginLeft: -75, marginTop: -75 },
  lantern: { position: 'absolute', width: 30, height: 90 },
  lanternGlow: { position: 'absolute', left: -40, top: 6 },
  skyline: { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0.55 },
  content: { paddingHorizontal: 22, paddingBottom: 28 },
});
