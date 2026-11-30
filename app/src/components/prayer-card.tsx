import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { isolate, useT } from '@/lib/i18n';
import { useSettings } from '@/lib/languages';
import { anyReminder } from '@/lib/reminders';
import { countdown, formatHHMM, formatTime, nextPrayer, prayerTimes } from '@/lib/prayer';
import { radius, shadow, useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Display, Text } from './text';

/** Today's prayer times with the next one counted down, plus Jumu'ah and qibla shortcuts. */
export function PrayerCard() {
  const t = useTheme();
  const { settings } = useSettings();
  const T = useT();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const place = settings.place;
  if (!place) {
    return (
      <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={[styles.card, shadow, { backgroundColor: t.card, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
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
  const next = nextPrayer(place, settings.madhab, now);
  const isFriday = now.getDay() === 5;

  return (
    <View style={[styles.card, shadow, { backgroundColor: t.card, borderColor: t.border }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        {/* flex 1: a long city or "Dhuhr 12:31 pm" wraps on a 320 px screen instead of running under the Qibla button. */}
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={{ color: t.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }}>{T('NEXT PRAYER')} · {place.name.toUpperCase()}</Text>
          {/* No-break space: if it must wrap, the time moves down whole rather than leaving "pm" alone. */}
          <Display style={{ color: t.text, fontSize: 28 }}>{T(next.name)} {isolate(formatTime(next.time, place.tz).replace(' ', '\u00A0'))}</Display>
          <Text style={{ color: t.muted }}>{countdown(next.time.getTime() - now.getTime(), T)}</Text>
        </View>
        <Pressable onPress={() => router.push('/qibla')} accessibilityRole="button" accessibilityLabel="Qibla direction" style={[styles.qibla, { backgroundColor: t.accentSoft }]}>
          <Icon name="compass" size={22} color={t.accent} />
          <Text style={{ color: t.accentDark, fontSize: 11, fontWeight: '700' }}>{T('Qibla')}</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {times.map((p) => {
          const on = p.key === next.key && p.time.toDateString() === next.time.toDateString();
          const name = T(isFriday && p.key === 'dhuhr' ? 'Jumu‘ah' : p.name);
          return (
            <View key={p.key} style={[styles.cell, on && { backgroundColor: t.accent }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? t.accentText : t.muted, fontSize: 10, fontWeight: '700' }}>{name}</Text>
              <Text style={{ color: on ? t.accentText : t.text, fontSize: 13, fontWeight: '700' }}>{formatTime(p.time, place.tz).replace(/\s?[ap]m/i, '')}</Text>
            </View>
          );
        })}
      </View>
      <Pressable onPress={() => router.push('/reminders')} accessibilityRole="button" style={[styles.remind, { borderColor: t.border }]}>
        <Icon name="bell" size={16} color={anyReminder(settings.reminders) ? t.accent : t.muted} />
        <Text style={{ color: t.accent, fontWeight: '700', flex: 1 }}>{T(anyReminder(settings.reminders) ? 'Reminders on' : 'Turn on prayer reminders')}</Text>
        <Icon name="chevron" size={16} color={t.faint} />
      </Pressable>
      <Text style={{ color: t.faint, fontSize: 11 }}>
        {T('Start times · Karachi method')} · {T(settings.madhab === 'hanafi' ? 'Hanafi Asr' : 'Shafi‘i Asr')} · {T('Jumu‘ah jama‘at')} {formatHHMM(settings.jumuahTime)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 12 },
  qibla: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 2 },
  row: { flexDirection: 'row', gap: 2 },
  remind: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  // On web, min-width auto lets a cell grow to fit a long name (Jumu‘ah, Maghrib) while short ones
  // share the rest, so six cells fit a 320 px screen; at 390 px all six stay equal. Phones shrink the text instead.
  cell: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, paddingHorizontal: 3, borderRadius: 12, ...Platform.select({ web: { minWidth: 'auto' as const } }) },
});
