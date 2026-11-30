import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { Text } from './text';
import { toggleState } from './ui';

import { LANGUAGES, useSettings } from '@/lib/languages';
import { useTheme } from '@/lib/theme';

/** Horizontal language chips. Languages the content lacks are still offered (they fall back to English). */
export function LanguagePicker({ available }: { available?: string[] }) {
  const t = useTheme();
  const { language, setLanguage } = useSettings();
  const options = available ? LANGUAGES.filter((l) => available.includes(l.code)) : LANGUAGES;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.row}>
      {options.map((l) => {
        const selected = l.code === language.code;
        return (
          <Pressable
            key={l.code}
            accessibilityRole="button"
            {...toggleState(selected)}
            accessibilityLabel={l.label}
            onPress={() => setLanguage(l.code)}
            style={[styles.chip, { borderColor: selected ? t.accent : t.border, backgroundColor: selected ? t.accent : t.card }]}>
            <Text style={{ color: selected ? t.accentText : t.text, fontWeight: '700' }}>{l.native}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0, flexShrink: 0 },
  row: { gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
});
