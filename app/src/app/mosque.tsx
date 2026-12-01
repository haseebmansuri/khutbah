import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Button, Card, Chip, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { HAS_SERVER } from '@/lib/config';
import { LANGUAGES } from '@/lib/languages';
import { appLink } from '@/lib/links';
import { findMasjid, searchMasjids } from '@/lib/masjids';
import {
  activeSessions,
  checkAdmin,
  EMPTY_PROFILE,
  FACILITIES,
  getAdminToken,
  publishProfile,
  saveProfile,
  sessionHistory,
  setAdminToken,
  useMosqueProfile,
  validTime,
  type ActiveSession,
  type HistoryRow,
  type MosqueProfile,
} from '@/lib/mosque';
import { formatClock } from '@/lib/sessions';
import { useTheme } from '@/lib/theme';

// The mosque dashboard: the masjid's details and timings (shown in the directory), its live
// khutbah (console, TV screen, QR poster) and its past broadcasts. Phase 1: the profile is kept on
// this device; mosque accounts and a shared database come in Phase 2.

const PRAYERS = [
  ['fajr', 'Fajr'],
  ['zuhr', 'Zuhr'],
  ['asr', 'Asr'],
  ['maghrib', 'Maghrib'],
  ['isha', 'Isha'],
] as const;

export default function MosqueDashboard() {
  const t = useTheme();
  const { masjid: preselect } = useLocalSearchParams<{ masjid?: string }>();
  const { profile, loaded } = useMosqueProfile();
  const [p, setP] = useState<MosqueProfile>(EMPTY_PROFILE);
  const [dirQuery, setDirQuery] = useState('');
  const [saved, setSaved] = useState<'idle' | 'saved' | 'published' | 'error'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [auth, setAuth] = useState<'checking' | 'ok' | 'denied' | 'offline'>('checking');
  const [token, setToken] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [live, setLive] = useState<ActiveSession[]>([]);

  // Start from the saved profile, or from the directory entry the visitor came from.
  useEffect(() => {
    if (!loaded) return;
    const base = profile ?? EMPTY_PROFILE;
    const m = !profile && preselect ? findMasjid(String(preselect)) : null;
    setP(m ? { ...base, name: m.name, masjidId: m.id, city: m.city, area: m.address ?? '' } : base);
  }, [loaded, profile, preselect]);

  useEffect(() => {
    (async () => {
      const saved = await getAdminToken();
      setToken(saved);
      setAuth(await checkAdmin(saved));
      setLive(await activeSessions());
    })();
  }, []);
  useEffect(() => {
    if (auth === 'ok') sessionHistory(token).then(setHistory, () => setHistory([]));
  }, [auth, token]);

  const linked = p.masjidId ? findMasjid(p.masjidId) : undefined;
  const matches = useMemo(() => (dirQuery.trim().length >= 2 ? searchMasjids(dirQuery, null).slice(0, 6) : []), [dirQuery]);
  const mine = live.filter((s) => (p.masjidId && s.masjidId === p.masjidId) || (!!p.name && s.mosque === p.name));
  const set = (patch: Partial<MosqueProfile>) => {
    setSaved('idle');
    setP((x) => ({ ...x, ...patch }));
  };
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!p.name.trim()) e.name = 'Write the masjid’s name.';
    p.jumuah.forEach((x, i) => !validTime(x) && (e[`jumuah${i}`] = 'Use 24-hour time, e.g. 13:30.'));
    PRAYERS.forEach(([k]) => !validTime(p.jamaat[k]) && (e[k] = 'Use 24-hour time, e.g. 05:45.'));
    if (!p.languages.length) e.languages = 'Choose at least one language.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const clean = { ...p, name: p.name.trim(), jumuah: p.jumuah.filter(Boolean) };
    try {
      await saveProfile(clean);
      // Linked to the directory and signed in: published for everyone on the masjid's page.
      if (clean.masjidId && auth === 'ok') {
        await publishProfile(clean, token);
        setSaved('published');
      } else setSaved('saved');
    } catch {
      setSaved('error');
    }
  };

  const signIn = async () => {
    const s = await checkAdmin(tokenInput.trim());
    setAuth(s);
    if (s === 'ok') {
      setToken(tokenInput.trim());
      await setAdminToken(tokenInput.trim());
    }
  };
  const openLink = (route: string) => {
    const url = appLink(route);
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
    else void Linking.openURL(url);
  };

  return (
    <Page>
      <Stack.Screen options={{ title: 'Mosque dashboard' }} />
      <PageTitle title="Mosque dashboard" subtitle="Your masjid’s timings, live khutbah translation, TV screen and QR poster." />

      <Card style={{ gap: 12 }}>
        <View style={styles.head}>
          <Icon name="live" size={22} color={t.live} />
          <Text style={[styles.h2, { color: t.text }]}>Live khutbah</Text>
        </View>
        {mine.length ? (
          mine.map((s) => (
            <View key={s.code} style={{ gap: 8 }}>
              <Text style={{ color: t.text }}>
                <Text style={{ fontWeight: '700' }}>Live now</Text> · {s.title} · {s.listeners} listening · code {s.code}
              </Text>
              <View style={styles.row}>
                <Button label="Open console" icon="mic" onPress={() => router.push('/console')} />
                <Button label="TV screen" icon="external" kind="secondary" onPress={() => openLink(`/tv/${s.code}`)} />
                <Button label="QR poster" icon="external" kind="secondary" onPress={() => openLink(`/poster/${s.code}`)} />
              </View>
            </View>
          ))
        ) : (
          <>
            <Text style={{ color: t.muted, lineHeight: 20 }}>Start the console on the computer connected to the mosque’s sound system. Listeners scan the QR code; the TV shows the translation.</Text>
            <View style={styles.row}>
              <Button label="Start live khutbah" icon="mic" onPress={() => router.push('/console')} />
              {linked && <Button label="Masjid page" icon="mosque" kind="secondary" onPress={() => router.push({ pathname: '/masjids/[id]', params: { id: linked.id } })} />}
            </View>
          </>
        )}
        {!HAS_SERVER && <Text style={{ color: t.gold, lineHeight: 20 }}>Live broadcasting needs the khutbah server, which this web address doesn’t have. Everything else here works.</Text>}
      </Card>

      <SectionTitle>Your masjid</SectionTitle>
      <Card style={{ gap: 12 }}>
        <View style={styles.form}>
          <Field label="Name" value={p.name} onChangeText={(name) => set({ name })} error={errors.name} placeholder="e.g. Jama Masjid" />
          <Field label="Imam / khateeb" value={p.imam} onChangeText={(imam) => set({ imam })} />
          <Field label="Area" value={p.area} onChangeText={(area) => set({ area })} />
          <Field label="City" value={p.city} onChangeText={(city) => set({ city })} />
        </View>
        <Text style={{ color: t.text, fontWeight: '700' }}>In the masjid directory</Text>
        {linked ? (
          <ListRow icon="mosque" title={linked.name} subtitle={`${linked.city} · your timings show on its page and the QR poster works every week`} right={<Button label="Unlink" kind="secondary" onPress={() => set({ masjidId: undefined })} />} last />
        ) : (
          <>
            <Field label="Find your masjid in the directory" value={dirQuery} onChangeText={setDirQuery} placeholder="Type its name" hint="Linking shows your timings and live khutbah on the masjid’s page." />
            {matches.map(({ m }, i) => (
              <ListRow key={m.id} icon="mosque" title={m.name} subtitle={m.address ?? m.city} onPress={() => (set({ masjidId: m.id, city: p.city || m.city }), setDirQuery(''))} last={i === matches.length - 1} />
            ))}
          </>
        )}
      </Card>

      <SectionTitle>Timings</SectionTitle>
      <Card style={{ gap: 12 }}>
        <View style={styles.form}>
          {p.jumuah.map((x, i) => (
            <Field key={i} label={p.jumuah.length > 1 ? `Jumu‘ah jama‘at ${i + 1}` : 'Jumu‘ah jama‘at'} value={x} onChangeText={(v) => set({ jumuah: p.jumuah.map((y, j) => (j === i ? v : y)) })} placeholder="13:30" error={errors[`jumuah${i}`]} keyboardType="numbers-and-punctuation" maxLength={5} />
          ))}
        </View>
        <View style={styles.row}>
          {p.jumuah.length < 3 && <Button label="Add another Jumu‘ah" kind="secondary" onPress={() => set({ jumuah: [...p.jumuah, ''] })} />}
          {p.jumuah.length > 1 && <Button label="Remove last" kind="secondary" onPress={() => set({ jumuah: p.jumuah.slice(0, -1) })} />}
        </View>
        <View style={styles.form}>
          {PRAYERS.map(([k, label]) => (
            <Field key={k} label={label} value={p.jamaat[k]} onChangeText={(v) => set({ jamaat: { ...p.jamaat, [k]: v } })} placeholder="HH:MM" error={errors[k]} keyboardType="numbers-and-punctuation" maxLength={5} />
          ))}
        </View>
        <Text style={{ color: t.faint, fontSize: 12 }}>24-hour time. Leave a prayer empty if you don’t want to show it.</Text>
      </Card>

      <SectionTitle>Languages and facilities</SectionTitle>
      <Card style={{ gap: 10 }}>
        <Text style={{ color: t.text, fontWeight: '700' }}>Translate the khutbah into</Text>
        <View style={styles.row}>
          {LANGUAGES.map((l) => (
            <Chip key={l.code} label={l.label} on={p.languages.includes(l.code)} onPress={() => set({ languages: toggle(p.languages, l.code) })} />
          ))}
        </View>
        {errors.languages ? <Text style={{ color: t.live }}>{errors.languages}</Text> : null}
        <Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>Facilities</Text>
        <View style={styles.row}>
          {FACILITIES.map((f) => (
            <Chip key={f} label={f} on={p.facilities.includes(f)} onPress={() => set({ facilities: toggle(p.facilities, f) })} />
          ))}
        </View>
      </Card>

      <View style={[styles.row, { alignItems: 'center' }]}>
        <Button label="Save" icon="check" onPress={save} />
        <Text style={{ color: saved === 'error' ? t.live : t.muted }} accessibilityLiveRegion="polite">
          {saved === 'published'
            ? 'Saved, and shown on the masjid’s page for everyone.'
            : saved === 'saved'
              ? p.masjidId
                ? 'Saved on this device. Sign in below to show it on the masjid’s page.'
                : 'Saved on this device. Link your masjid in the directory to show it there.'
              : saved === 'error'
                ? 'Couldn’t save. Try again.'
                : Object.keys(errors).length
                  ? 'Please fix the fields marked in red.'
                  : ''}
        </Text>
      </View>
      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Signed in, your timings are published on the masjid’s page. Mosque accounts for your whole committee come next.</Text>

      <SectionTitle>Past broadcasts</SectionTitle>
      {auth === 'ok' ? (
        history === null ? (
          <Text style={{ color: t.muted }}>Loading…</Text>
        ) : history.length === 0 ? (
          <Text style={{ color: t.muted }}>No broadcasts yet. They appear here after the first live khutbah.</Text>
        ) : (
          <Card style={{ padding: 0 }}>
            {history.slice(0, 20).map((h, i) => (
              <ListRow
                key={h.code}
                icon={h.live ? 'live' : 'clock'}
                title={`${h.title} · ${h.mosque}`}
                subtitle={`${new Date(h.startedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${h.lines} sentences${h.endedAt ? ` · ${formatClock(h.endedAt - h.startedAt)}` : h.live ? ' · live now' : ' · interrupted'} · ${h.code}`}
                last={i === Math.min(history.length, 20) - 1}
              />
            ))}
          </Card>
        )
      ) : auth === 'denied' ? (
        <Card style={{ gap: 10 }}>
          <Text style={{ color: t.muted, lineHeight: 20 }}>Sign in with the khutbah server’s admin token to see past broadcasts.</Text>
          <Field label="Admin token" value={tokenInput} onChangeText={setTokenInput} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={signIn} />
          <Button label="Sign in" icon="shield" kind="secondary" onPress={signIn} />
        </Card>
      ) : (
        <Text style={{ color: t.muted }}>{auth === 'checking' ? 'Checking the khutbah server…' : 'Past broadcasts are kept by the khutbah server, which isn’t reachable here.'}</Text>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  h2: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
