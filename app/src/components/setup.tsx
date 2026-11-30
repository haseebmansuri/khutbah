import * as Location from 'expo-location';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { LANGUAGES, useSettings } from '@/lib/languages';
import { CITIES, nearestCity } from '@/lib/prayer';
import { fonts, radius, useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Text } from './text';
import { Button, Chip } from './ui';

/** Translation language as a radio list. */
export function LanguageList() {
  const t = useTheme();
  const { language, update } = useSettings();
  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]} accessibilityRole="radiogroup">
      {LANGUAGES.map((l, i) => {
        const on = l.code === language.code;
        return (
          // aria-checked, not accessibilityState: react-native-web only passes the aria form to the DOM.
          <Pressable key={l.code} accessibilityRole="radio" aria-checked={on} onPress={() => update({ language: l.code })} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }, on && { backgroundColor: t.accentSoft }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', textAlign: 'left', writingDirection: 'ltr' }}>{l.native}</Text>
              {l.native !== l.label && <Text style={{ color: t.muted, fontSize: 13 }}>{l.label}</Text>}
            </View>
            <View style={[styles.radio, { borderColor: on ? t.accent : t.border }]}>{on && <View style={[styles.dot, { backgroundColor: t.accent }]} />}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** City for prayer times and qibla: the phone's location, or a city from the list. */
export function PlacePicker() {
  const t = useTheme();
  const { settings, update } = useSettings();
  const T = useT();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const useMine = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        setMsg(T('Location permission was not given. Pick your city below instead.'));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude: lat, longitude: lng } = pos.coords;
      const { city, near } = nearestCity(lat, lng);
      update({ place: { name: near ? city.name : 'My location', lat, lng, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
    } catch {
      // The system's own error is English and technical; say what to do instead.
      setMsg(T('Couldn’t get your location. Pick your city below.'));
    } finally {
      setBusy(false);
    }
  };

  const list = CITIES.filter((c) => !q || c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <View style={{ gap: 12 }}>
      {settings.place && (
        <View style={[styles.current, { backgroundColor: t.accentSoft }]}>
          <Icon name="check" size={18} color={t.accent} />
          <Text style={{ color: t.accentDark, fontWeight: '700', flex: 1 }}>{settings.place.name}</Text>
        </View>
      )}
      <Button kind="secondary" icon="compass" label={T(busy ? 'Finding you…' : 'Use my location')} onPress={useMine} />
      {busy && <ActivityIndicator color={t.accent} />}
      {msg && <Text style={{ color: t.warn, fontSize: 13 }}>{msg}</Text>}
      <View style={[styles.search, { backgroundColor: t.card, borderColor: t.border }]}>
        <Icon name="search" size={16} color={t.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder={T('Search city')} placeholderTextColor={t.faint} style={{ flex: 1, color: t.text, fontFamily: fonts.body, fontSize: 15, paddingVertical: 8 }} accessibilityLabel={T('Search city')} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((c) => <Chip key={c.name} label={c.name} on={settings.place?.name === c.name} onPress={() => update({ place: c })} />)}
      </View>
      {/* Without this an unknown city just empties the list. It points at the location button just above. */}
      {list.length === 0 && <Text style={{ color: t.muted, lineHeight: 20 }}>{T('No city found. Use my location instead.')}</Text>}
      <Text style={{ color: t.faint, fontSize: 12 }}>{T('Your location stays on this phone. It is only used to work out prayer times and the qibla.')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, minHeight: 58 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 11, height: 11, borderRadius: 6 },
  current: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
});
