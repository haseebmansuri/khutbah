import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Text } from '@/components/text';
import { Button, Card, Chip, confirmDestructive, ListRow } from '@/components/ui';
import { refreshAccount } from '@/lib/account';
import { addMember, decideVerification, listMembers, pendingVerifications, removeMember, submitMasjid, type Member, type Verification } from '@/lib/mosque';
import { useTheme } from '@/lib/theme';

// The parts of the mosque dashboard for signed-in committees and super-admins:
// the committee list, the review queue, and adding a masjid that isn't in the directory.

const who = (m: { name?: string; email?: string; phone?: string }) => m.name || m.email || m.phone || '—';

/** The masjid's committee: who can publish timings and start broadcasts. Admins add and remove members. */
export function Committee({ masjidId, me }: { masjidId: string; me?: string }) {
  const t = useTheme();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [ident, setIdent] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    listMembers(masjidId).then(setMembers, (e: Error) => (setMembers([]), setError(e.message)));
  }, [masjidId]);
  useEffect(load, [load]);

  const add = async () => {
    setError('');
    setNote('');
    try {
      await addMember(masjidId, ident.trim(), role);
      setNote(`Added. They sign in with ${ident.trim()} to use the dashboard and the console.`);
      setIdent('');
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const remove = (m: Member) =>
    confirmDestructive(
      'Remove from the committee?',
      `${who(m)} will no longer be able to publish timings or start broadcasts for this masjid.`,
      async () => {
        try {
          await removeMember(masjidId, m.id);
          if (m.id === me) await refreshAccount();
          load();
        } catch (e) {
          setError((e as Error).message);
        }
      },
      'Remove',
    );

  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ color: t.muted, lineHeight: 20 }}>Everyone here can publish the timings and start a live khutbah. Admins can also add and remove people.</Text>
      {members === null ? (
        <Text style={{ color: t.muted }}>Loading…</Text>
      ) : (
        <View>
          {members.map((m, i) => (
            <ListRow
              key={m.id}
              icon={m.role === 'admin' ? 'shield' : 'family'}
              title={`${who(m)}${m.id === me ? ' (you)' : ''}`}
              subtitle={`${m.role === 'admin' ? 'Admin' : 'Member'}${m.status === 'pending' ? ' · waiting for approval' : ''}`}
              right={<Button label="Remove" kind="secondary" onPress={() => remove(m)} />}
              last={i === members.length - 1}
            />
          ))}
        </View>
      )}
      <Field label="Add someone: email or mobile number" value={ident} onChangeText={setIdent} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" onSubmitEditing={add} error={error} hint={note || undefined} />
      <View style={styles.row}>
        <Chip label="Member" on={role === 'member'} onPress={() => setRole('member')} />
        <Chip label="Admin" on={role === 'admin'} onPress={() => setRole('admin')} />
        <Button label="Add to the committee" icon="family" onPress={add} />
      </View>
    </Card>
  );
}

/** Super-admins: masjids asking to be listed and committees asking to manage a masjid. */
export function Requests() {
  const t = useTheme();
  const [items, setItems] = useState<Verification[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    pendingVerifications().then(setItems, (e: Error) => (setItems([]), setError(e.message)));
  }, []);
  useEffect(load, [load]);

  const decide = async (v: Verification, d: 'approve' | 'reject') => {
    try {
      await decideVerification(v.id, d);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (items === null) return <Text style={{ color: t.muted }}>Loading…</Text>;
  return (
    <View style={{ gap: 10 }}>
      {error ? <Text style={{ color: t.live }}>{error}</Text> : null}
      {items.length === 0 ? <Text style={{ color: t.muted }}>Nothing waiting.</Text> : null}
      {items.map((v) => (
        <Card key={v.id} style={{ gap: 8 }}>
          <Text style={{ color: t.text, fontWeight: '700' }}>
            {v.kind === 'masjid_submission' ? 'Add to the directory: ' : 'Manage: '}
            {v.masjidName ?? v.entityId}
          </Text>
          <Text style={{ color: t.muted, lineHeight: 20 }}>
            {[v.city, v.address].filter(Boolean).join(' · ')}
            {v.kind === 'masjid_submission' && v.lat !== undefined ? ` · ${v.lat.toFixed(5)}, ${v.lng?.toFixed(5)}` : ''}
          </Text>
          <Text style={{ color: t.muted, lineHeight: 20 }}>
            Asked by {v.requesterName || v.email || v.phone || 'unknown'} · {new Date(v.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            {v.detail?.note ? ` · “${v.detail.note}”` : ''}
          </Text>
          <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Check with the masjid (a phone call or a visit) before approving: approved people can publish its timings and broadcast in its name.</Text>
          <View style={styles.row}>
            <Button label="Approve" icon="check" onPress={() => decide(v, 'approve')} />
            <Button label="Reject" kind="secondary" onPress={() => decide(v, 'reject')} />
          </View>
        </Card>
      ))}
    </View>
  );
}

/** A masjid that isn't in the directory: the committee adds it; it is listed once approved. */
export function AddMasjid({ onDone }: { onDone: (id: string, name: string) => void }) {
  const t = useTheme();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const here = async () => {
    setError('');
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setError('Location is off. Type the latitude and longitude instead (from a map app).');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLat(pos.coords.latitude.toFixed(6));
      setLng(pos.coords.longitude.toFixed(6));
    } catch {
      setError('Couldn’t get this device’s location. Type it instead.');
    }
  };
  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      const r = await submitMasjid({ name: name.trim(), city: city.trim(), address: address.trim() || undefined, lat: Number(lat), lng: Number(lng) });
      await refreshAccount();
      onDone(r.id, name.trim());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: t.muted, lineHeight: 20 }}>Not in the directory? Add it. Our team checks with the masjid, then it is listed and you can publish its timings.</Text>
      <View style={styles.form}>
        <Field label="Masjid name" value={name} onChangeText={setName} />
        <Field label="City" value={city} onChangeText={setCity} placeholder="e.g. Surat" />
      </View>
      <Field label="Address (optional)" value={address} onChangeText={setAddress} />
      <View style={styles.form}>
        <Field label="Latitude" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" placeholder="21.1702" />
        <Field label="Longitude" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" placeholder="72.8311" />
      </View>
      {error ? <Text style={{ color: t.live }}>{error}</Text> : null}
      <View style={styles.row}>
        <Button label="Use this device’s location" icon="compass" kind="secondary" onPress={here} />
        <Button label={busy ? 'Sending…' : 'Add the masjid'} icon="mosque" onPress={submit} />
      </View>
      <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Stand at the masjid when you use this device’s location.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
