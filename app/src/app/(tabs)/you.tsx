import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Line, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Icon, type IconName } from '@/components/icon';
import { Display, Text } from '@/components/text';
import { column, Segmented } from '@/components/ui';
import { FAMILIES, moodBySlug } from '@/lib/content/heart';
import { deleteJournal, lastWeek, useHeartLog } from '@/lib/heart-log';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/languages';
import { useQuranProgress } from '@/lib/quran-progress';
import { useSavedKhutbahs, type SavedKhutbah } from '@/lib/sessions';
import { radius, TAB_SPACE, useTheme } from '@/lib/theme';

const MORE: { title: string; sub: string; icon: IconName; href: string }[] = [
  { title: 'Duas & comfort', sub: 'For how you feel and every moment', icon: 'hands', href: '/duas' },
  { title: 'Learn', sub: 'Hadith, the 99 Names, the basics', icon: 'learn', href: '/learn' },
  { title: 'Islamic calendar', sub: 'Special days and why they matter', icon: 'calendar', href: '/calendar' },
  { title: 'Qibla', sub: 'Direction of the Kaʿbah', icon: 'compass', href: '/qibla' },
  { title: 'Masjids', sub: 'Jumuʿah times and live khutbahs', icon: 'mosque', href: '/masjids' },
  { title: 'Khutbah library', sub: 'Search what was said', icon: 'search', href: '/khutbahs' },
  { title: 'Bayans', sub: 'Scholars by topic', icon: 'video', href: '/bayans' },
  { title: 'Reminders', sub: 'Prayer times, Jumuʿah, Al-Kahf', icon: 'bell', href: '/reminders' },
  { title: 'For masjids', sub: 'Live translation, TV screen, QR poster', icon: 'mosque', href: '/mosque' },
  { title: 'Settings', sub: 'Language, text size, prayer times', icon: 'settings', href: '/settings' },
  { title: 'Credits & licences', sub: 'Where the texts come from', icon: 'info', href: '/credits' },
];

export default function You() {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const { settings, update, language } = useSettings();
  const saved = useSavedKhutbahs() ?? [];
  const progress = useQuranProgress();
  const notes = saved.filter((k) => k.note?.trim());

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={[column, { paddingTop: insets.top + 20, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }]}>
      <Animated.View entering={FadeIn.duration(500)} style={{ gap: 2, paddingHorizontal: 4 }}>
        <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.6 }}>{T('YOUR JOURNEY')}</Text>
        <Display style={{ color: t.text, fontSize: 38, lineHeight: 46 }}>{T('Your sky')}</Display>
      </Animated.View>

      <Constellation items={saved} />

      <View style={styles.stats}>
        <Stat value={saved.length} label={T('khutbahs heard')} />
        <Stat value={notes.length} label={T('notes saved')} />
        <Stat value={progress.bookmarks.length} label={T('ayat saved')} />
      </View>

      <HeartWeek />

      {notes.length > 0 && (
        <View style={{ gap: 10 }}>
          <Display style={{ color: t.text, fontSize: 22, marginTop: 8, paddingHorizontal: 4 }}>{T('Notes')}</Display>
          {notes.slice(0, 6).map((k) => (
            <Pressable key={k.id} accessibilityRole="link" onPress={() => router.push({ pathname: '/notes/[id]', params: { id: k.id } })} style={[styles.card, { backgroundColor: t.card, borderColor: t.border, gap: 6 }]}>
              <Text style={{ color: t.text, fontSize: 15, lineHeight: 22, fontWeight: '700' }} numberOfLines={3}>{k.note}</Text>
              <Text style={{ color: t.muted, fontSize: 12 }}>
                {new Date(k.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {k.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <Display style={{ color: t.text, fontSize: 22, marginTop: 8, paddingHorizontal: 4 }}>{T('Settings')}</Display>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, padding: 0 }]}>
        <View style={[styles.setRow, { borderBottomColor: t.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{T('Theme')}</Text>
          <View style={{ width: 200 }}>
            <Segmented
              value={settings.appearance}
              onChange={(v) => update({ appearance: v })}
              options={[
                { value: 'auto', label: T('Auto') },
                { value: 'day', label: T('Day') },
                { value: 'night', label: T('Night') },
              ]}
            />
          </View>
        </View>
        <Pressable accessibilityRole="link" onPress={() => router.push('/settings')} style={styles.setRow}>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{T('Khutbah language')}</Text>
          <Text style={{ color: t.muted }}>{language.label}</Text>
          <Icon name="chevron" size={16} color={t.faint} />
        </Pressable>
      </View>
      <Text style={{ color: t.faint, fontSize: 12, paddingHorizontal: 4 }}>{T('Auto follows the sky: night from Maghrib until sunrise.')}</Text>

      <Display style={{ color: t.text, fontSize: 22, marginTop: 8, paddingHorizontal: 4 }}>{T('More')}</Display>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, padding: 0 }]}>
        {MORE.map((m, i) => (
          <Pressable key={m.href} accessibilityRole="link" onPress={() => router.push(m.href as never)} style={({ pressed }) => [styles.moreRow, { backgroundColor: pressed ? t.cardAlt : 'transparent', borderBottomColor: t.border, borderBottomWidth: i < MORE.length - 1 ? StyleSheet.hairlineWidth : 0 }]}>
            <View style={[styles.moreIcon, { backgroundColor: t.goldSoft }]}>
              <Icon name={m.icon} size={19} color={t.gold} strokeWidth={1.8} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{T(m.title)}</Text>
              <Text style={{ color: t.muted, fontSize: 12 }}>{T(m.sub)}</Text>
            </View>
            <Icon name="chevron" size={16} color={t.faint} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const t = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.card, borderColor: t.border }]}>
      <Display style={{ color: t.text, fontSize: 28, lineHeight: 32, fontVariant: ['tabular-nums'] }}>{value}</Display>
      <Text style={{ color: t.muted, fontSize: 12, lineHeight: 17 }}>{label}</Text>
    </View>
  );
}

/** Each khutbah heard is a star; stars join into the reader's own constellation. */
function Constellation({ items }: { items: SavedKhutbah[] }) {
  const T = useT();
  const W = 340;
  const H = 230;
  const list = [...items].sort((a, b) => a.startedAt - b.startedAt).slice(-16);
  const pts = list.map((k, i) => {
    const x = 24 + (list.length === 1 ? 0.5 : i / (list.length - 1)) * (W - 48);
    const seed = (k.startedAt / 1000) % 97;
    const y = 70 + ((i % 2 ? 0.75 : 0.2) + ((seed % 10) - 5) / 40) * (H - 110);
    return { x, y, k };
  });
  const bg = Array.from({ length: 50 }, (_, i) => ({ x: (i * 73) % W, y: (i * 37 + (i % 7) * 11) % H, r: (i % 3) * 0.4 + 0.4 }));
  return (
    <Animated.View entering={FadeInDown.duration(500)} style={styles.sky}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${W} ${H + 60}`} preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="ysky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0A1622" />
            <Stop offset="1" stopColor="#0F2A24" />
          </LinearGradient>
          <RadialGradient id="sglow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFD98A" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#FFD98A" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H + 60} fill="url(#ysky)" />
        {bg.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y + 40} r={s.r} fill="#F3E9C8" opacity={0.35} />
        ))}
        {pts.slice(1).map((p, i) => (
          <Line key={`l${i}`} x1={pts[i].x} y1={pts[i].y + 40} x2={p.x} y2={p.y + 40} stroke="#E3C27A" strokeOpacity={0.45} strokeWidth={1} />
        ))}
        {pts.map((p, i) => (
          <Circle key={`g${i}`} cx={p.x} cy={p.y + 40} r={13} fill="url(#sglow)" />
        ))}
        {pts.map((p, i) => (
          <Circle key={`s${i}`} cx={p.x} cy={p.y + 40} r={3.6} fill="#FFF3D1" />
        ))}
      </Svg>
      <View style={{ padding: 18, gap: 4 }}>
        <Display style={{ color: '#F5F1E6', fontSize: 22 }}>{items.length ? T('{n} khutbahs', { n: items.length }) : T('Your sky is waiting')}</Display>
        <Text style={{ color: 'rgba(245,241,230,0.72)', fontSize: 13 }}>
          {items.length ? T('Each star is a khutbah you heard. Tap one.') : T('Your first star appears after your first khutbah.')}
        </Text>
      </View>
      <View style={styles.starTaps} pointerEvents="box-none">
        {pts.map((p) => (
          <Pressable
            key={p.k.id}
            accessibilityRole="link"
            accessibilityLabel={`${p.k.title}, ${new Date(p.k.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}
            onPress={() => router.push({ pathname: '/notes/[id]', params: { id: p.k.id } })}
            style={[styles.starTap, { left: `${(p.x / W) * 100}%`, top: p.y + 40 - 22 }]}
          />
        ))}
      </View>
    </Animated.View>
  );
}

/** The week of feelings, from the heart check-in; private notes underneath. */
function HeartWeek() {
  const t = useTheme();
  const T = useT();
  const log = useHeartLog();
  const week = lastWeek(log);
  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border, gap: 14 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Display style={{ color: t.text, fontSize: 21 }}>{T('Your heart this week')}</Display>
        <View style={[styles.only, { borderColor: t.border }]}>
          <Text style={{ color: t.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.2 }}>{T('ONLY YOU')}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {week.map((d) => (
          <View key={d.date.toDateString()} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
            <Text style={{ color: t.muted, fontSize: 12 }}>{d.today ? T('Today') : d.date.toLocaleDateString('en-GB', { weekday: 'narrow' })}</Text>
            <View
              accessibilityLabel={d.entry ? FAMILIES[d.entry.family].name : 'No check-in'}
              style={[styles.hdot, d.entry ? { backgroundColor: FAMILIES[d.entry.family].sky[2] } : { borderWidth: 1, borderStyle: 'dashed', borderColor: t.border }, d.today && !d.entry && { borderStyle: 'solid', borderWidth: 3, borderColor: t.gold, opacity: 0.6 }]}
            />
          </View>
        ))}
      </View>
      <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>{T('Naming how you feel, day by day, helps you notice what lifts you.')}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/heart')} style={[styles.checkIn, { borderColor: t.gold }]}>
        <Icon name="heart" size={16} color={t.gold} />
        <Text style={{ color: t.gold, fontWeight: '700' }}>{T('Check in now')}</Text>
      </Pressable>
      {log.journal.slice(0, 5).map((j) => (
        <View key={j.at} style={[styles.jRow, { borderTopColor: t.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: t.text, fontSize: 14, lineHeight: 20 }}>{j.text}</Text>
            <Text style={{ color: t.faint, fontSize: 11 }}>
              {moodBySlug(j.mood)?.label} · {new Date(j.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {T('only on this phone')}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Delete this note" hitSlop={8} onPress={() => deleteJournal(j.at)}>
            <Icon name="trash" size={16} color={t.faint} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 18 },
  sky: { height: 290, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#0A1622' },
  starTaps: { ...StyleSheet.absoluteFill },
  starTap: { position: 'absolute', width: 44, height: 44, marginLeft: -22, borderRadius: 22 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: 20, borderWidth: 1, padding: 14, gap: 2 },
  only: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  hdot: { width: 26, height: 26, borderRadius: 13 },
  checkIn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, minHeight: 40 },
  jRow: { flexDirection: 'row', gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 12, minHeight: 56 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  moreIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
