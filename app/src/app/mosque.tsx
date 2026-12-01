import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Icon } from '@/components/icon';
import { AddMasjid, Committee, Requests } from '@/components/mosque-admin';
import { SignInCard } from '@/components/sign-in-card';
import { Text } from '@/components/text';
import { Button, Card, Chip, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { accountLabel, refreshAccount, signOut, useAccount } from '@/lib/account';
import { HAS_SERVER } from '@/lib/config';
import { LANGUAGES } from '@/lib/languages';
import { appLink } from '@/lib/links';
import { findMasjid, searchMasjids, useDirectory } from '@/lib/masjids';
import {
  activeSessions,
  claimMasjid,
  EMPTY_PROFILE,
  FACILITIES,
  publishProfile,
  saveProfile,
  sessionHistory,
  useMasjidProfiles,
  useMosqueProfile,
  validTime,
  type ActiveSession,
  type HistoryRow,
  type MosqueProfile,
} from '@/lib/mosque';
import { formatClock } from '@/lib/sessions';
import { useTheme } from '@/lib/theme';

// The mosque dashboard: the masjid's details and timings (published on its directory page by its
// signed-in committee), its live khutbah (console, TV screen, QR poster), its committee, and its
// past broadcasts. Super-admins also see the requests waiting for approval.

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
  const { status, account, isSuper } = useAccount();
  const published = useMasjidProfiles();
  useDirectory();
  const [p, setP] = useState<MosqueProfile>(EMPTY_PROFILE);
  const [started, setStarted] = useState(false);
  const [dirQuery, setDirQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState<'idle' | 'saved' | 'published' | 'error'>('idle');
  const [saveError, setSaveError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [claimError, setClaimError] = useState('');
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [live, setLive] = useState<ActiveSession[]>([]);

  const signedIn = status === 'signed-in';
  const mine = account?.masjids ?? [];
  const managed = mine.filter((m) => m.status === 'active' && m.masjidStatus === 'listed');

  /** Shows a masjid's details: what it published, else this device's draft, else the directory entry. */
  const show = (id: string) => {
    const m = findMasjid(id);
    const pub = published[id];
    const draft = profile?.masjidId === id ? profile : null;
    setP(pub ? { ...EMPTY_PROFILE, ...pub } : draft ? draft : { ...EMPTY_PROFILE, name: m?.name ?? mine.find((x) => x.id === id)?.name ?? '', masjidId: id, city: m?.city ?? '', area: m?.address ?? '' });
    setSaved('idle');
    setErrors({});
    setClaimError('');
  };

  // Start once, from: the directory entry the visitor came from, this device's draft, or the first
  // masjid the account manages (waiting for the account, so a signed-in committee sees its masjid).
  useEffect(() => {
    if (started || !loaded || status === 'checking') return;
    setStarted(true);
    if (preselect) show(String(preselect));
    else if (profile) setP(profile);
    else if (managed[0]) show(managed[0].id);
  });

  useEffect(() => {
    activeSessions().then(setLive);
  }, []);
  useEffect(() => {
    if (signedIn) sessionHistory().then(setHistory, () => setHistory([]));
    else setHistory(null);
  }, [signedIn, account]);

  const linked = p.masjidId ? findMasjid(p.masjidId) : undefined;
  const membership = mine.find((m) => m.id === p.masjidId);
  const canPublish = !!p.masjidId && (isSuper || (membership?.status === 'active' && membership.masjidStatus === 'listed'));
  const isAdmin = isSuper || membership?.role === 'admin';
  const matches = useMemo(() => (dirQuery.trim().length >= 2 ? searchMasjids(dirQuery, null).slice(0, 6) : []), [dirQuery]);
  const liveHere = live.filter((s) => (p.masjidId && s.masjidId === p.masjidId) || (!!p.name && s.mosque === p.name));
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
    setSaveError('');
    if (Object.keys(e).length) return;
    const clean = { ...p, name: p.name.trim(), jumuah: p.jumuah.filter(Boolean) };
    try {
      await saveProfile(clean);
      if (canPublish) {
        await publishProfile(clean);
        setSaved('published');
      } else setSaved('saved');
    } catch (err) {
      setSaveError((err as Error).message);
      setSaved('error');
    }
  };

  const askToManage = async () => {
    if (!p.masjidId) return;
    setClaimError('');
    try {
      await claimMasjid(p.masjidId);
      await refreshAccount();
    } catch (e) {
      setClaimError((e as Error).message);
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
        {liveHere.length ? (
          liveHere.map((s) => (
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

      <SectionTitle>Your account</SectionTitle>
      {status === 'signed-out' ? (
        <SignInCard intro="Sign in to publish your masjid’s timings, start live broadcasts and manage your committee. Listeners never need an account." />
      ) : status === 'signed-in' ? (
        <Card style={{ gap: 10 }}>
          <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'center' }]}>
            <Text style={{ color: t.text, flexShrink: 1 }}>
              Signed in as <Text style={{ fontWeight: '700' }}>{accountLabel(account)}</Text>
              {isSuper ? ' · super-admin' : ''}
            </Text>
            <Button label="Sign out" kind="secondary" onPress={() => void signOut()} />
          </View>
          {mine.length ? (
            <View>
              {mine.map((m, i) => (
                <ListRow
                  key={m.id}
                  icon="mosque"
                  title={`${m.name} · ${m.city}`}
                  subtitle={m.status === 'pending' ? 'Waiting for approval' : m.masjidStatus === 'pending' ? 'Waiting to be listed' : m.role === 'admin' ? 'You are an admin' : 'You are on the committee'}
                  right={p.masjidId === m.id ? <Text style={{ color: t.accent, fontWeight: '700' }}>Shown</Text> : undefined}
                  onPress={m.masjidStatus === 'listed' ? () => show(m.id) : undefined}
                  last={i === mine.length - 1}
                />
              ))}
            </View>
          ) : (
            <Text style={{ color: t.muted, lineHeight: 20 }}>Your account doesn’t manage a masjid yet. Find yours below and ask to manage it, or add it to the directory.</Text>
          )}
        </Card>
      ) : (
        <Text style={{ color: t.muted }}>{status === 'checking' ? 'Checking the khutbah server…' : 'Accounts are kept by the khutbah server, which isn’t reachable here. You can still prepare your timings on this device.'}</Text>
      )}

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
          <>
            <ListRow icon="mosque" title={linked.name} subtitle={`${linked.city} · your timings show on its page and the QR poster works every week`} right={<Button label="Change" kind="secondary" onPress={() => set({ masjidId: undefined })} />} last />
            {signedIn && !canPublish ? (
              membership?.status === 'pending' ? (
                <Text style={{ color: t.gold, lineHeight: 20 }}>Your request to manage this masjid is waiting for approval. Until then, saving keeps your changes on this device.</Text>
              ) : (
                <View style={{ gap: 6 }}>
                  <Text style={{ color: t.muted, lineHeight: 20 }}>To publish timings and broadcast for this masjid, ask to manage it. Our team checks with the masjid first.</Text>
                  <View style={styles.row}>
                    <Button label="Ask to manage this masjid" icon="shield" kind="secondary" onPress={askToManage} />
                  </View>
                  {claimError ? <Text style={{ color: t.live }}>{claimError}</Text> : null}
                </View>
              )
            ) : null}
          </>
        ) : adding ? (
          <AddMasjid
            onDone={(id, name) => {
              setAdding(false);
              set({ name, masjidId: undefined });
              setNotice(`“${name}” was sent for approval. It appears in the directory once our team has checked it.`);
            }}
          />
        ) : (
          <>
            <Field label="Find your masjid in the directory" value={dirQuery} onChangeText={setDirQuery} placeholder="Type its name" hint="Linking shows your timings and live khutbah on the masjid’s page." />
            {matches.map(({ m }, i) => (
              <ListRow key={m.id} icon="mosque" title={m.name} subtitle={m.address ?? m.city} onPress={() => (show(m.id), setDirQuery(''))} last={i === matches.length - 1} />
            ))}
            {notice ? <Text style={{ color: t.ok, lineHeight: 20 }}>{notice}</Text> : null}
            {signedIn ? (
              <View style={styles.row}>
                <Button label="My masjid isn’t listed: add it" icon="mosque" kind="secondary" onPress={() => setAdding(true)} />
              </View>
            ) : (
              <Text style={{ color: t.faint, fontSize: 12 }}>Not listed? Sign in above to add it.</Text>
            )}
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
        <Button label={canPublish ? 'Save and publish' : 'Save'} icon="check" onPress={save} />
        <Text style={{ color: saved === 'error' ? t.live : t.muted, flexShrink: 1 }} accessibilityLiveRegion="polite">
          {saved === 'published'
            ? 'Saved, and shown on the masjid’s page for everyone.'
            : saved === 'saved'
              ? !p.masjidId
                ? 'Saved on this device. Link your masjid in the directory to show it there.'
                : !signedIn
                  ? 'Saved on this device. Sign in to show it on the masjid’s page.'
                  : 'Saved on this device. It is published once you manage this masjid.'
              : saved === 'error'
                ? saveError || 'Couldn’t save. Try again.'
                : Object.keys(errors).length
                  ? 'Please fix the fields marked in red.'
                  : ''}
        </Text>
      </View>

      {signedIn && linked && isAdmin && canPublish ? (
        <>
          <SectionTitle>Committee</SectionTitle>
          <Committee masjidId={linked.id} me={account?.user.id} />
        </>
      ) : null}

      {signedIn && isSuper ? (
        <>
          <SectionTitle>Requests waiting for approval</SectionTitle>
          <Requests />
        </>
      ) : null}

      <SectionTitle>Past broadcasts</SectionTitle>
      {signedIn ? (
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
                onPress={() => router.push({ pathname: '/live/[code]', params: { code: h.code } })}
                last={i === Math.min(history.length, 20) - 1}
              />
            ))}
          </Card>
        )
      ) : (
        <Text style={{ color: t.muted }}>{status === 'offline' ? 'Past broadcasts are kept by the khutbah server, which isn’t reachable here.' : 'Sign in to see past broadcasts.'}</Text>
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
