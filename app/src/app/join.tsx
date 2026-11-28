import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/text';

import { api } from '@/lib/api';
import { parseSessionCode } from '@/lib/session-code';
import { useTheme } from '@/lib/theme';

export default function Join() {
  const t = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const join = async (raw: string) => {
    const parsed = parseSessionCode(raw);
    if (!parsed) return setError('That doesn’t look like a khutbah code.');
    if (busy.current) return;
    busy.current = true;
    try {
      await api.liveSession(parsed);
      router.replace({ pathname: '/live/[code]', params: { code: parsed } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
    }
  };

  return (
    <View style={[styles.page, { backgroundColor: t.background }]}>
      <View style={[styles.cameraBox, { borderColor: t.border, backgroundColor: t.card }]}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => join(data)}
          />
        ) : (
          <View style={styles.center}>
            <Text style={{ color: t.text, textAlign: 'center', marginBottom: 12 }}>
              Scan the QR code shown at your mosque.
            </Text>
            <Pressable onPress={requestPermission} style={[styles.button, { backgroundColor: t.accent }]}>
              <Text style={{ color: t.accentText, fontWeight: '700' }}>Allow camera</Text>
            </Pressable>
          </View>
        )}
      </View>

      <Text style={{ color: t.muted, marginTop: 20 }}>Or enter the code</Text>
      <View style={styles.row}>
        <TextInput
          value={code}
          onChangeText={(v) => {
            setCode(v.toUpperCase());
            setError(null);
          }}
          placeholder="DEMO01"
          placeholderTextColor={t.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => join(code)}
          style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
        />
        <Pressable onPress={() => join(code)} style={[styles.button, { backgroundColor: t.accent }]}>
          <Text style={{ color: t.accentText, fontWeight: '700' }}>Join</Text>
        </Pressable>
      </View>
      {error && <Text style={{ color: t.live, marginTop: 8 }}>{error}</Text>}
      <Text style={{ color: t.faint, marginTop: 16, fontSize: 13 }}>Trying it out? Use the demo code DEMO01.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16, width: '100%', maxWidth: 520, alignSelf: 'center' },
  cameraBox: { aspectRatio: 1, borderRadius: 18, overflow: 'hidden', borderWidth: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 18, letterSpacing: 2, minHeight: 48 },
  button: { borderRadius: 12, paddingHorizontal: 20, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
