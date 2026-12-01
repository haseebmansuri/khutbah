import { type ReactNode } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Text } from '@/components/text';
import { radius, useTheme } from '@/lib/theme';

/** A labelled text field with an optional hint and error (the error replaces the hint). */
export function Field({ label, hint, error, right, ...input }: TextInputProps & { label: string; hint?: string; error?: string; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6, flexGrow: 1, flexBasis: 220 }}>
      <Text style={{ color: t.text, fontWeight: '700', fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={t.faint}
          {...input}
          style={[styles.input, { color: t.text, backgroundColor: t.card, borderColor: error ? t.live : t.border }, input.style]}
        />
        {right}
      </View>
      {error ? <Text style={{ color: t.live, fontSize: 13 }}>{error}</Text> : hint ? <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18 }}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 14, fontSize: 16 },
});
