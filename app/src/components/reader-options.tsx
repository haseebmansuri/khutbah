import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TEXT_SIZES, useSettings } from '@/lib/languages';
import { useT } from '@/lib/i18n';
import { radius, useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Display, Text } from './text';
import { Segmented } from './ui';

type View3 = 'both' | 'ar' | 'tr';

/** "Aa" in the Qur'an reader: read your way. Choices are saved and apply to every surah. */
export function ReaderOptions({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const view: View3 = !settings.showTranslation ? 'ar' : !settings.showArabic ? 'tr' : 'both';
  const size = TEXT_SIZES.indexOf(settings.textSize);

  const setView = (v: View3) => update({ showArabic: v !== 'tr', showTranslation: v !== 'ar', ...(v === 'tr' && { memorise: false }) });

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(200)} style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close reading options" onPress={onClose} />
        <Animated.View entering={SlideInDown.springify().damping(18)} style={[styles.sheet, { backgroundColor: t.background, paddingBottom: insets.bottom + 20 }]}>
          <View style={[styles.grab, { backgroundColor: t.border }]} />
          <View style={styles.headRow}>
            <Display style={{ color: t.text, fontSize: 24, flex: 1 }}>{T('Read your way')}</Display>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={[styles.close, { borderColor: t.border }]}>
              <Icon name="close" size={18} color={t.text} />
            </Pressable>
          </View>

          <Label>{T('Show')}</Label>
          <Segmented<View3>
            value={view}
            onChange={setView}
            options={[
              { value: 'both', label: T('Both') },
              { value: 'ar', label: T('Arabic only') },
              { value: 'tr', label: T('Translation only') },
            ]}
          />

          <Row title={T('Transliteration')} sub={T('Roman letters under the Arabic')} value={settings.showTranslit} onChange={(v) => update({ showTranslit: v })} disabled={view === 'tr'} />
          <Row title={T('Memorise')} sub={T('Only the first word shows. Recite, then tap to check.')} value={settings.memorise} onChange={(v) => update({ memorise: v })} disabled={view === 'tr'} />

          <Label>{T('Repeat each ayah when listening')}</Label>
          <Segmented<'1' | '3' | '5'>
            value={String(settings.repeat) as '1' | '3' | '5'}
            onChange={(v) => update({ repeat: Number(v) as 1 | 3 | 5 })}
            options={[
              { value: '1', label: T('Once') },
              { value: '3', label: '3×' },
              { value: '5', label: '5×' },
            ]}
          />

          <Label>{T('Text size')}</Label>
          <View style={[styles.size, { borderColor: t.border, backgroundColor: t.card }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Smaller text" disabled={size <= 0} onPress={() => update({ textSize: TEXT_SIZES[size - 1] })} style={[styles.sizeBtn, { opacity: size <= 0 ? 0.35 : 1 }]}>
              <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>A−</Text>
            </Pressable>
            <View style={styles.dots}>
              {TEXT_SIZES.map((x, i) => (
                <View key={x} style={[styles.dot, { backgroundColor: i <= size ? t.accent : t.border }]} />
              ))}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Larger text" disabled={size >= TEXT_SIZES.length - 1} onPress={() => update({ textSize: TEXT_SIZES[size + 1] })} style={[styles.sizeBtn, { opacity: size >= TEXT_SIZES.length - 1 ? 0.35 : 1 }]}>
              <Text style={{ color: t.text, fontSize: 22, fontWeight: '700' }}>A+</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function Label({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.1, marginTop: 6 }}>{children.toUpperCase()}</Text>;
}

function Row({ title, sub, value, onChange, disabled }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.row, { borderColor: t.border, backgroundColor: t.card, opacity: disabled ? 0.45 : 1 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{title}</Text>
        <Text style={{ color: t.muted, fontSize: 12, lineHeight: 17 }}>{sub}</Text>
      </View>
      <Switch accessibilityLabel={title} value={value && !disabled} disabled={disabled} onValueChange={onChange} trackColor={{ true: t.accent, false: t.border }} thumbColor={t.card} />
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8,14,11,0.45)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 10, width: '100%', maxWidth: 620, alignSelf: 'center' },
  grab: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 4 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 14 },
  size: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: 6 },
  sizeBtn: { width: 56, height: 50, alignItems: 'center', justifyContent: 'center' },
  dots: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
