import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { QrCode } from '@/components/qr-code';
import { Text } from '@/components/text';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { LANGUAGES } from '@/lib/languages';
import { appLink, joinLink } from '@/lib/links';
import type { LiveSession } from '@/lib/types';

// A printable A4 poster for the mosque wall or the minbar: "scan to follow the khutbah in your language".
// When the khutbah belongs to a masjid in the directory, the QR opens the masjid's page, which always
// shows its current live khutbah, so the poster keeps working every week. Otherwise it opens this
// khutbah's code, which is valid for this khutbah only.

export default function Poster() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = String(code ?? '').toUpperCase();
  const [session, setSession] = useState<LiveSession | null>(null);
  // The QR is drawn only once we know whether the khutbah has a masjid page (the lasting link).
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api.liveSession(c).then(setSession, () => setSession(null)).finally(() => setLoaded(true));
  }, [c]);
  const lasting = !!session?.masjidId;
  const target = lasting ? appLink(`/masjids/${session!.masjidId}`) : joinLink(c);
  const langs = LANGUAGES.filter((l) => !session?.languages || session.languages.includes(l.code));
  const ink = '#123D2D';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#ffffff' }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'QR poster' }} />
      <Text style={[styles.kicker, { color: '#A8812C' }]}>LIVE KHUTBAH TRANSLATION</Text>
      <Text style={[styles.title, { color: ink }]}>{session?.mosque ?? 'Our masjid'}</Text>
      <Text style={[styles.sub, { color: ink }]}>Follow the khutbah in your language</Text>
      <Text style={[styles.sub, { color: ink, fontFamily: 'NotoNastaliqUrdu_400Regular', fontSize: 22 }]}>خطبہ اپنی زبان میں سنیں</Text>
      <Text style={[styles.sub, { color: ink }]}>ख़ुत्बा अपनी भाषा में समझें</Text>
      <View style={{ marginVertical: 18, width: 316, height: 316, alignItems: 'center', justifyContent: 'center' }}>
        {loaded ? <QrCode value={target} size={300} label="Scan to follow the khutbah" /> : <Text style={{ color: '#5C6A5E' }}>Preparing the poster…</Text>}
      </View>
      <Text style={{ color: ink, fontSize: 15, textAlign: 'center' }}>1. Open your phone camera · 2. Scan · 3. Choose your language</Text>
      <Text style={{ color: '#5C6A5E', fontSize: 14, textAlign: 'center' }}>No app or account needed. Please keep your phone on silent.</Text>
      {!lasting && (
        <Text style={{ color: ink, fontSize: 22, fontWeight: '700', letterSpacing: 4, marginTop: 6 }}>
          Code {c}
        </Text>
      )}
      <Text style={{ color: '#5C6A5E', fontSize: 13, textAlign: 'center', marginTop: 8 }}>{langs.map((l) => l.native).join(' · ')}</Text>
      <Text style={{ color: '#98988A', fontSize: 11, textAlign: 'center', marginTop: 8 }} selectable>
        {target}
      </Text>
      {!lasting && <Text style={{ color: '#98988A', fontSize: 11, textAlign: 'center' }}>This code is for today’s khutbah. For a poster that works every week, link the masjid to its directory entry in the mosque dashboard.</Text>}
      {Platform.OS === 'web' && (
        // Hidden when printing (see the print rule below).
        <View nativeID="print-controls" style={{ marginTop: 16 }}>
          <Button label="Print poster" icon="external" onPress={() => window.print()} />
        </View>
      )}
      {Platform.OS === 'web' && <style>{'@media print { #print-controls, header { display: none !important; } }'}</style>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', padding: 32, gap: 6, maxWidth: 720, width: '100%', alignSelf: 'center' },
  kicker: { fontWeight: '700', letterSpacing: 2, fontSize: 13 },
  title: { fontSize: 34, fontWeight: '700', textAlign: 'center' },
  sub: { fontSize: 20, textAlign: 'center' },
});
