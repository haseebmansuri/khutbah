import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Button, Card, ExternalLink, Page, PageTitle, SectionTitle } from '@/components/ui';
import { useSettings } from '@/lib/languages';
import { DIRECTORY, distanceKm, findMasjid, formatKm, liveAt, mapLinks, timingsFor } from '@/lib/masjids';
import { activeSessions, formatTime, useMasjidProfiles, useMosqueProfile, type ActiveSession } from '@/lib/mosque';
import { radius, useTheme } from '@/lib/theme';
import { NotFound } from '../+not-found';

const PRAYERS = [
  ['fajr', 'Fajr'],
  ['zuhr', 'Zuhr'],
  ['asr', 'Asr'],
  ['maghrib', 'Maghrib'],
  ['isha', 'Isha'],
] as const;

export default function MasjidPage() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const m = findMasjid(String(id));
  const { place } = useSettings().settings;
  const { profile } = useMosqueProfile();
  const published = useMasjidProfiles();
  const [live, setLive] = useState<ActiveSession[]>([]);
  useEffect(() => {
    let on = true;
    const poll = () => activeSessions().then((s) => on && setLive(s));
    poll();
    const timer = setInterval(poll, 15000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, []);
  if (!m) return <NotFound />;

  const session = liveAt(m, live);
  const times = timingsFor(m, profile, published);
  const links = mapLinks(m);
  const km = place ? distanceKm(place, m) : null;
  const open = (url: string) => void Linking.openURL(url);

  return (
    <Page>
      <Stack.Screen options={{ title: m.name }} />
      <PageTitle title={m.name} subtitle={[m.localName, m.nameUr, m.nameGu].filter(Boolean).join(' · ') || undefined} />
      <Text style={{ color: t.muted, marginTop: -6 }}>
        {[m.address, m.city, km !== null && km < 100 ? `${formatKm(km)} away` : null].filter(Boolean).join(' · ')}
      </Text>

      {session ? (
        <Card style={[styles.live, { borderColor: t.live }]}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={[styles.dot, { backgroundColor: t.live }]} />
            <Text style={{ color: t.live, fontWeight: '700', letterSpacing: 1 }}>LIVE NOW</Text>
          </View>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 17 }}>{session.title}</Text>
          <Text style={{ color: t.muted }}>{session.listeners} listening · translated into {session.languages.length} languages</Text>
          <Button label="Follow the khutbah" icon="live" onPress={() => router.push({ pathname: '/live/[code]', params: { code: session.code } })} />
        </Card>
      ) : null}

      <SectionTitle>Jumu‘ah and jama‘at</SectionTitle>
      {times ? (
        <Card style={{ gap: 10 }}>
          <Row label="Jumu‘ah" value={times.jumuah.filter(Boolean).map(formatTime).join(' · ') || '—'} strong />
          {PRAYERS.map(([k, label]) => (
            <Row key={k} label={label} value={times.jamaat[k] ? formatTime(times.jamaat[k]) : '—'} />
          ))}
          {times.imam ? <Row label="Imam / khateeb" value={times.imam} /> : null}
          <Text style={{ color: t.faint, fontSize: 12 }}>Added by the masjid{times.updatedAt ? ` · updated ${new Date(times.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}.</Text>
        </Card>
      ) : (
        <Card style={{ gap: 8 }}>
          <Text style={{ color: t.text }}>This masjid hasn’t added its timings yet.</Text>
          <Text style={{ color: t.muted, lineHeight: 20 }}>We don’t guess jama‘at times. If you look after this masjid, add them in the mosque dashboard.</Text>
          <Button label="Mosque dashboard" icon="mosque" kind="secondary" onPress={() => router.push({ pathname: '/mosque', params: { masjid: m.id } })} />
        </Card>
      )}
      {times?.facilities.length ? (
        <>
          <SectionTitle>Facilities</SectionTitle>
          <Text style={{ color: t.text, lineHeight: 22 }}>{times.facilities.join(' · ')}</Text>
        </>
      ) : null}

      <SectionTitle>Location</SectionTitle>
      {Platform.OS === 'web' ? (
        <View style={[styles.map, { borderColor: t.border }]}>
          <iframe title={`Map of ${m.name}`} src={links.embed} style={{ border: 0, width: '100%', height: '100%' }} loading="lazy" />
        </View>
      ) : null}
      <View style={styles.row}>
        <Button label="Directions" icon="compass" onPress={() => open(links.directions)} />
        <Button label="Open map" icon="external" kind="secondary" onPress={() => open(links.osm)} />
        {m.website ? <Button label="Website" icon="globe" kind="secondary" onPress={() => open(m.website!)} /> : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 8 }}>
        <Icon name="info" size={16} color={t.faint} />
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18, flex: 1 }}>
          Name and location {DIRECTORY.attribution} (<ExternalLink href={DIRECTORY.copyright}>{DIRECTORY.licence}</ExternalLink>).{' '}
          {m.osm ? <ExternalLink href={m.osm}>Fix it on OpenStreetMap</ExternalLink> : null}
        </Text>
      </View>
    </Page>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ color: t.muted, fontWeight: strong ? '700' : '400' }}>{label}</Text>
      <Text style={{ color: t.text, fontWeight: strong ? '700' : '400', fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  live: { gap: 8, borderWidth: 2 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  map: { height: 260, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
});
