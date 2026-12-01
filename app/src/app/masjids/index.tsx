import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card, Chip, Empty, ExternalLink, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { useSettings } from '@/lib/languages';
import { CITIES, DIRECTORY, formatKm, liveAt, MASJIDS, searchMasjids, timingsFor, useDirectory } from '@/lib/masjids';
import { activeSessions, formatTime, useMasjidProfiles, useMosqueProfile, type ActiveSession } from '@/lib/mosque';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

// The masjid directory: find a masjid, see its Jumu'ah time, and join its live khutbah.

export default function MasjidDirectory() {
  const t = useTheme();
  const T = useT();
  const { place } = useSettings().settings;
  const { profile } = useMosqueProfile();
  const published = useMasjidProfiles();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState<string | null>(null);
  const [live, setLive] = useState<ActiveSession[]>([]);
  const directory = useDirectory();

  useEffect(() => {
    let on = true;
    const poll = () => activeSessions().then((s) => on && setLive(s));
    poll();
    const timer = setInterval(poll, 20000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, []);

  // Nearest first only when the listener's city is in Gujarat; otherwise distances would all be hundreds of km.
  const near = place && MASJIDS.some((m) => Math.abs(m.lat - place.lat) < 1 && Math.abs(m.lng - place.lng) < 1) ? place : null;
  const results = useMemo(() => searchMasjids(query, city, near), [query, city, near, directory]);
  const liveNow = live.filter((s) => s.masjidId && MASJIDS.some((m) => m.id === s.masjidId));
  const unlisted = live.filter((s) => !s.masjidId);

  return (
    <Page>
      <Stack.Screen options={{ title: T('Masjids') }} />
      <PageTitle title={T('Masjids')} subtitle={T('Find a masjid in Ahmedabad and Surat, see its Jumu‘ah time and follow its khutbah live in your language.')} />

      {(liveNow.length > 0 || unlisted.length > 0) && (
        <>
          <SectionTitle>{T('Live now')}</SectionTitle>
          <Card style={{ padding: 0 }}>
            {[...liveNow, ...unlisted].map((s, i, all) => (
              <ListRow key={s.code} icon="live" title={s.mosque} subtitle={T('{title} · {n} listening · code {code}', { title: s.title, n: s.listeners, code: s.code })} onPress={() => router.push({ pathname: '/live/[code]', params: { code: s.code } })} last={i === all.length - 1} />
            ))}
          </Card>
        </>
      )}

      <View style={{ gap: 10 }}>
        <Field label={T('Search')} value={query} onChangeText={setQuery} placeholder={T('Name, area or city')} autoCorrect={false} returnKeyType="search" />
        <View style={styles.chips}>
          <Chip label={T('All')} on={!city} onPress={() => setCity(null)} />
          {CITIES.map((c) => (
            <Chip key={c} label={c} on={city === c} onPress={() => setCity(city === c ? null : c)} />
          ))}
        </View>
      </View>

      <SectionTitle>{`${results.length === 1 ? T('1 masjid') : T('{n} masjids', { n: results.length })}${near ? ` · ${T('nearest first')}` : ''}`}</SectionTitle>
      {results.length === 0 ? (
        <Empty>{T('No masjid matches “{q}”. Try another spelling, or the area name.', { q: query })}</Empty>
      ) : (
        <Card style={{ padding: 0 }}>
          {results.map(({ m, km }, i) => {
            const s = liveAt(m, live);
            const times = timingsFor(m, profile, published);
            const bits = [m.address ?? m.city, km !== undefined ? formatKm(km) : null, times?.jumuah[0] ? T('Jumu‘ah {time}', { time: formatTime(times.jumuah[0]) }) : null].filter(Boolean);
            return (
              <ListRow
                key={m.id}
                icon={s ? 'live' : 'mosque'}
                title={m.name}
                subtitle={`${s ? `${T('Live translation now')} · ` : ''}${bits.join(' · ')}`}
                onPress={() => router.push({ pathname: '/masjids/[id]', params: { id: m.id } })}
                last={i === results.length - 1}
              />
            );
          })}
        </Card>
      )}

      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name="info" size={18} color={t.gold} />
          <Text style={{ color: t.text, fontWeight: '700' }}>{T('Is your masjid missing?')}</Text>
        </View>
        <Text style={{ color: t.muted, lineHeight: 20 }}>
          {T('{n} masjids are listed so far: OpenStreetMap’s, and masjids that added themselves. A masjid’s committee can add it, publish its timings and start live translation from the mosque dashboard.', { n: MASJIDS.length })}
        </Text>
        <ListRow icon="mosque" title={T('Mosque dashboard')} subtitle={T('Timings, live khutbah, QR poster')} onPress={() => router.push('/mosque')} last />
      </Card>
      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
        Names and locations {DIRECTORY.attribution} (<ExternalLink href={DIRECTORY.copyright}>{DIRECTORY.licence}</ExternalLink>), {DIRECTORY.fetched}. Prayer times come from each masjid.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
