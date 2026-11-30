import { CameraView, useCameraPermissions, type PermissionResponse } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/text';

import { api } from '@/lib/api';
import { parseSessionCode } from '@/lib/session-code';
import { useTheme } from '@/lib/theme';

/**
 * Asks for the camera, and says plainly when it can't be used. A browser that
 * has blocked it never shows the prompt again, so tapping "Allow camera" would
 * otherwise do nothing at all.
 */
function CameraPrompt({ permission, request }: { permission: PermissionResponse | null; request: () => Promise<PermissionResponse> }) {
  const t = useTheme();
  const [asked, setAsked] = useState(false);
  // Web always reports canAskAgain, but "denied" there means the browser won't ask.
  const blocked = permission?.status === 'denied' && (asked || Platform.OS === 'web' || !permission.canAskAgain);
  // Only the phone's Settings can lift a permanent "don't ask again".
  const toSettings = blocked && Platform.OS !== 'web' && !permission?.canAskAgain;
  const ask = () => {
    setAsked(true);
    request().catch(() => {});
  };
  return (
    <View style={styles.center}>
      <View aria-live="polite" style={{ alignItems: 'center', gap: 6, marginBottom: 12 }}>
        <Text style={{ color: t.text, textAlign: 'center', fontWeight: blocked ? '700' : '400' }}>
          {blocked ? 'The camera is blocked.' : 'Scan the QR code shown at your mosque.'}
        </Text>
        {blocked && (
          <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>
            {Platform.OS === 'web'
              ? 'Allow camera access for this site in your browser settings, then try again. Or type the code below.'
              : 'Allow camera access for this app in your phone’s Settings. Or type the code below.'}
          </Text>
        )}
      </View>
      <Pressable
        onPress={toSettings ? () => Linking.openSettings().catch(() => {}) : ask}
        accessibilityRole="button"
        style={[styles.button, { backgroundColor: t.accent }]}>
        <Text style={{ color: t.accentText, fontWeight: '700' }}>{toSettings ? 'Open Settings' : blocked ? 'Try again' : 'Allow camera'}</Text>
      </Pressable>
    </View>
  );
}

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
          <CameraPrompt permission={permission} request={requestPermission} />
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
        <Pressable onPress={() => join(code)} accessibilityRole="button" style={[styles.button, { backgroundColor: t.accent }]}>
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
  // minWidth 0: a web input keeps its built-in width otherwise and pushes Join off a 320 px screen.
  input: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 18, letterSpacing: 2, minHeight: 48 },
  button: { borderRadius: 12, paddingHorizontal: 20, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
