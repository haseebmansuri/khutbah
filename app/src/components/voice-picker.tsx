import type { Voice } from 'expo-speech';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/languages';
import { loadVoices, readingLanguage, voicesFor } from '@/lib/speech';
import { useTheme } from '@/lib/theme';
import { Text } from './text';

const NAMES: Record<string, string> = { en: 'English', hi: 'Hindi', ur: 'Urdu', bn: 'Bengali', ml: 'Malayalam', ta: 'Tamil' };

/** The installed voices for the reading language, best first, with "Automatic" on top. */
export function VoicePicker() {
  const t = useTheme();
  const T = useT();
  const { settings, update, language } = useSettings();
  const [all, setAll] = useState<Voice[] | null>(null);
  useEffect(() => {
    loadVoices().then(setAll);
  }, []);
  if (!all) return null;

  const lang = readingLanguage(language.code);
  const list = voicesFor(lang, all).slice(0, 6);
  const current = settings.voices[lang];
  const choose = (id?: string) => {
    const next = { ...settings.voices };
    if (id) next[lang] = id;
    else delete next[lang];
    update({ voices: next });
  };

  return (
    <View style={{ gap: 8 }}>
      {language.code === 'ur-Latn' && (
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>
          {lang === 'en'
            ? T('No Urdu or Hindi voice is installed, so Roman Urdu is read by an English voice. Add an Urdu voice in your phone’s text-to-speech settings for a natural accent.')
            : T('Roman Urdu is read from the {lang} translation by a {lang} voice, so it sounds natural.', { lang: NAMES[lang] })}
        </Text>
      )}
      {list.length === 0 ? (
        <Text style={{ color: t.warn, fontSize: 13, lineHeight: 19 }}>{T('No voice for this language is installed on this device. Add one in your phone’s text-to-speech settings.')}</Text>
      ) : (
        [undefined, ...list].map((v, i) => {
          const on = v ? current === v.identifier : !current || !list.some((x) => x.identifier === current);
          return (
            // aria-checked, not accessibilityState: react-native-web only passes the aria form to the DOM.
            <Pressable key={v?.identifier ?? 'auto'} onPress={() => choose(v?.identifier)} accessibilityRole="radio" aria-checked={on} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '600' }}>{v ? v.name : `${T('Automatic')} · ${list[0].name}`}</Text>
                {v ? <Text style={{ color: t.muted, fontSize: 12 }}>{v.language}</Text> : null}
              </View>
              <View style={[styles.radio, { borderColor: on ? t.accent : t.border }]}>{on && <View style={[styles.dot, { backgroundColor: t.accent }]} />}</View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
