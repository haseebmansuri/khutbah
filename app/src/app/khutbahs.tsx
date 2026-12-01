import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Text } from '@/components/text';
import { Card, Chip, Empty, ListRow, Page, PageTitle, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { JUMUAH_TOPICS } from '@/lib/content/calendar';
import { searchBroadcasts, type TranscriptHit } from '@/lib/mosque';
import { formatClock, useSavedKhutbahs, type SavedKhutbah } from '@/lib/sessions';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import type { Khutbah } from '@/lib/types';

// The khutbah library: every khutbah saved on this device (heard live or with Listen with my phone)
// and the recorded khutbahs, searchable by words said (Arabic or translation), topic, speaker and masjid.

type Item = {
  key: string;
  kind: 'saved' | 'recorded';
  id: string;
  title: string;
  mosque?: string;
  speaker?: string;
  when: number;
  minutes?: string;
  /** Everything searchable, already folded. */
  text: string;
};

/** Case, accents and harakat folded; alef, ya and ta marbuta forms unified. Latin letters stay. */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064a')
    .replace(/\u0629/g, '\u0647');
const TOPICS = JUMUAH_TOPICS.slice(0, 10).map((x) => x.title.split(/[:,]/)[0].trim());

function fromSaved(k: SavedKhutbah): Item {
  const words = k.lines.flatMap((l) => [l.ar, ...Object.values(l.tr ?? {}), ...(l.refs ?? [])]);
  const a = k.analysis;
  return {
    key: `s-${k.id}`,
    kind: 'saved',
    id: k.id,
    title: a?.title || k.title,
    mosque: k.mosque,
    when: k.startedAt,
    minutes: formatClock(k.endedAt - k.startedAt),
    text: fold([k.title, k.mosque, a?.summary, ...(a?.topics ?? []), ...(a?.lessons ?? []), ...words].filter(Boolean).join(' ')),
  };
}

function fromRecorded(k: Khutbah): Item {
  return {
    key: `r-${k.id}`,
    kind: 'recorded',
    id: k.id,
    title: k.title,
    mosque: k.mosque,
    speaker: k.speaker,
    when: Date.parse(k.date) || 0,
    minutes: formatClock((k.segments.at(-1)?.end ?? 0) * 1000),
    text: fold([k.title, k.mosque, k.speaker, ...Object.values(k.summary ?? {}), ...k.segments.flatMap((s) => [s.ar, ...Object.values(s.tr)])].join(' ')),
  };
}

export default function KhutbahLibrary() {
  const t = useTheme();
  const T = useT();
  const saved = useSavedKhutbahs();
  const [recorded, setRecorded] = useState<Khutbah[]>([]);
  const [query, setQuery] = useState('');
  const [mosque, setMosque] = useState<string | null>(null);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [hits, setHits] = useState<TranscriptHit[]>([]);

  useEffect(() => {
    let on = true;
    api
      .khutbahs()
      .then((list) => Promise.all(list.map((k) => api.khutbah(k.id).catch(() => null))))
      .then((full) => on && setRecorded(full.filter((k): k is Khutbah => !!k)), () => {});
    return () => {
      on = false;
    };
  }, []);

  // Mosque broadcasts (khutbah server): searched on the server, a moment after typing stops.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return setHits([]);
    let on = true;
    const timer = setTimeout(() => searchBroadcasts(text).then((r) => on && setHits(r)), 350);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [query]);
  const broadcastHits = hits.filter((h) => !mosque || h.mosque === mosque);

  const items = useMemo(() => [...(saved ?? []).map(fromSaved), ...recorded.map(fromRecorded)].sort((a, b) => b.when - a.when), [saved, recorded]);
  const mosques = [...new Set(items.flatMap((i) => (i.mosque ? [i.mosque] : [])))];
  const speakers = [...new Set(items.flatMap((i) => (i.speaker ? [i.speaker] : [])))];
  const q = fold(query.trim());
  const shown = items.filter((i) => (!mosque || i.mosque === mosque) && (!speaker || i.speaker === speaker) && (!q || q.split(/\s+/).every((w) => i.text.includes(w))));

  return (
    <Page>
      <Stack.Screen options={{ title: T('Khutbah library') }} />
      <PageTitle title={T('Khutbah library')} subtitle={T('Khutbahs you heard, and recorded ones. Search the words said, in Arabic or in your language.')} />
      <Field label={T('Search')} value={query} onChangeText={setQuery} placeholder="e.g. taqwa, صبر, patience, Jama Masjid" autoCorrect={false} returnKeyType="search" />
      <View style={{ gap: 6 }}>
        <Text style={{ color: t.muted, fontWeight: '700', fontSize: 13 }}>{T('Topics')}</Text>
        <View style={styles.chips}>
          {TOPICS.map((x) => (
            <Chip key={x} label={x} on={fold(query) === fold(x)} onPress={() => setQuery(fold(query) === fold(x) ? '' : x)} />
          ))}
        </View>
      </View>
      {mosques.length > 1 && (
        <View style={{ gap: 6 }}>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 13 }}>{T('Masjid')}</Text>
          <View style={styles.chips}>
            {mosques.map((m) => (
              <Chip key={m} label={m} on={mosque === m} onPress={() => setMosque(mosque === m ? null : m)} />
            ))}
          </View>
        </View>
      )}
      {speakers.length > 1 && (
        <View style={{ gap: 6 }}>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 13 }}>{T('Speaker')}</Text>
          <View style={styles.chips}>
            {speakers.map((s) => (
              <Chip key={s} label={s} on={speaker === s} onPress={() => setSpeaker(speaker === s ? null : s)} />
            ))}
          </View>
        </View>
      )}

      <SectionTitle>{saved === null ? T('Loading…') : shown.length === 1 ? T('1 khutbah') : T('{n} khutbahs', { n: shown.length })}</SectionTitle>
      {saved !== null && shown.length === 0 ? (
        <Empty>{items.length ? T('Nothing matches “{q}”. Try fewer words, or another spelling.', { q: query }) : T('No khutbahs yet. Follow a live khutbah or use Listen with my phone: each one is saved here with its notes.')}</Empty>
      ) : (
        <Card style={{ padding: 0 }}>
          {shown.map((i, n) => (
            <ListRow
              key={i.key}
              icon={i.kind === 'saved' ? 'bookmark' : 'play'}
              title={i.title}
              subtitle={[i.kind === 'saved' ? T('Heard') : T('Recorded'), i.mosque, i.speaker, i.when ? new Date(i.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null, i.minutes].filter(Boolean).join(' · ')}
              onPress={() => (i.kind === 'saved' ? router.push({ pathname: '/notes/[id]', params: { id: i.id } }) : router.push({ pathname: '/recorded/[id]', params: { id: i.id } }))}
              last={n === shown.length - 1}
            />
          ))}
        </Card>
      )}
      {broadcastHits.length > 0 && (
        <>
          <SectionTitle>{T('From mosque broadcasts · {n}', { n: broadcastHits.length })}</SectionTitle>
          <Card style={{ padding: 0 }}>
            {broadcastHits.map((h, n) => (
              <ListRow
                key={`${h.code}-${h.seq}`}
                icon="live"
                title={h.tr.en || h.ar}
                subtitle={[h.title, h.mosque, h.imam, new Date(h.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join(' · ')}
                onPress={() => router.push({ pathname: '/live/[code]', params: { code: h.code } })}
                last={n === broadcastHits.length - 1}
              />
            ))}
          </Card>
        </>
      )}
      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>{T('Khutbahs you heard are kept on this device only. Mosque broadcasts are searchable by everyone, with the words recognised automatically.')}</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
