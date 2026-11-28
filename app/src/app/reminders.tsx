import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Button, Page, SectionTitle, Segmented } from '@/components/ui';
import { useT, useUiLocale } from '@/lib/i18n';
import { useSettings } from '@/lib/languages';
import { ensurePermission, REMINDER_NOTE } from '@/lib/notify';
import { formatHHMM, formatTime } from '@/lib/prayer';
import { anyReminder, planReminders, type ReminderKey, type Reminders } from '@/lib/reminders';
import { radius, shadow, useTheme } from '@/lib/theme';

const PRAYER_ROWS: { key: ReminderKey; name: string }[] = [
  { key: 'fajr', name: 'Fajr' },
  { key: 'dhuhr', name: 'Dhuhr' },
  { key: 'asr', name: 'Asr' },
  { key: 'maghrib', name: 'Maghrib' },
  { key: 'isha', name: 'Isha' },
];

export default function RemindersScreen() {
  const t = useTheme();
  const { settings, update } = useSettings();
  const T = useT();
  const locale = useUiLocale();
  const r = settings.reminders;
  const [blocked, setBlocked] = useState(false);

  const set = async (patch: Partial<Reminders>) => {
    const next = { ...r, ...patch };
    const turningOn = Object.entries(patch).some(([k, v]) => k !== 'before' && v === true);
    if (turningOn && !anyReminder(r)) {
      const ok = await ensurePermission();
      setBlocked(!ok);
      // On a phone a reminder that can't be delivered stays off. In a browser we keep the choice,
      // so it works in the installed app, and say why alerts won't show here.
      if (!ok && Platform.OS !== 'web') return;
    }
    update({ reminders: next });
  };

  const allPrayers = PRAYER_ROWS.every((p) => r[p.key]);
  const upcoming = planReminders(settings).slice(0, 3);

  return (
    <Page contentStyle={{ paddingTop: 8 }}>
      <Text style={{ color: t.muted, fontSize: 15, lineHeight: 22 }}>
        {T('A gentle alert for each salah, a nudge before Jumu‘ah, and Surah Al-Kahf on Friday morning. Choose what you want.')}
      </Text>

      {blocked && (
        <View style={[styles.warn, { backgroundColor: t.goldSoft }]}>
          <Icon name="alert" size={18} color={t.gold} />
          <Text style={{ color: t.text, flex: 1, lineHeight: 20 }}>{Platform.OS === 'web' ? 'This browser has blocked notifications for this page, so alerts won’t pop up here. Your choices are saved and work in the phone app.' : 'Notifications are turned off for this app. Allow them in your phone settings, then try again.'}</Text>
        </View>
      )}

      <SectionTitle>{T('Salah')}</SectionTitle>
      {!settings.place ? (
        <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 12 }]}>
          <Text style={{ color: t.text }}>{T('Choose your city first so we know your prayer times.')}</Text>
          <Button label={T('Choose city')} icon="compass" onPress={() => router.push('/settings')} />
        </View>
      ) : (
        <View style={[styles.card, shadow, { backgroundColor: t.card }]}>
          <Row label={T('All five prayers')} value={allPrayers} onChange={(v) => set(Object.fromEntries(PRAYER_ROWS.map((p) => [p.key, v])) as Partial<Reminders>)} strong />
          {PRAYER_ROWS.map((p) => <Row key={p.key} label={T(p.name)} value={r[p.key]} onChange={(v) => set({ [p.key]: v })} />)}
          <View style={{ padding: 16, gap: 8 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{T('When')}</Text>
            <Segmented
              value={String(r.before)}
              onChange={(v) => set({ before: Number(v) })}
              options={[
                { value: '0', label: T('At the time') },
                { value: '10', label: T('10 min before') },
                { value: '15', label: T('15 min before') },
              ]}
            />
          </View>
        </View>
      )}

      <SectionTitle>{T('Friday')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card }]}>
        <Row label={T('Jumu‘ah reminder')} sub={T('45 minutes before your masjid’s jama‘at at {time}', { time: formatHHMM(settings.jumuahTime) })} value={r.jumuah} onChange={(v) => set({ jumuah: v })} />
        <Row label={T('Surah Al-Kahf')} sub={T('Friday at 9:00 am, opens the surah')} value={r.kahf} onChange={(v) => set({ kahf: v })} last />
      </View>

      {upcoming.length > 0 && (
        <>
          <SectionTitle>{T('Coming up')}</SectionTitle>
          <View style={[styles.card, shadow, { backgroundColor: t.card }]}>
            {upcoming.map((u, i) => (
              <View key={u.id} style={[styles.row, i < upcoming.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
                <Icon name="bell" size={18} color={t.gold} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '700' }}>{u.title}</Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>
                    {u.at.toLocaleDateString(locale, { weekday: 'long' })} · {formatTime(u.at, settings.place?.tz)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}

      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18, marginTop: 16 }}>{T(REMINDER_NOTE)}</Text>
    </Page>
  );
}

function Row({ label, sub, value, onChange, strong, last }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; strong?: boolean; last?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: strong ? '700' : '600' }}>{label}</Text>
        {sub ? <Text style={{ color: t.muted, fontSize: 13 }}>{sub}</Text> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.border }} thumbColor="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 },
  warn: { flexDirection: 'row', gap: 10, borderRadius: 14, padding: 14, marginTop: 14 },
});
