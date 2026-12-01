import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Text } from './text';

/** Bottom bar while following a khutbah: read aloud, pause/resume, stop and save, with the recording time. */
export function ListenControls({ elapsed, paused, readAloud, onToggleRead, onPause, onStop, bottom, recording = true, mode = 'listen' }: {
  elapsed: string;
  paused: boolean;
  readAloud: boolean;
  onToggleRead: () => void;
  onPause: () => void;
  onStop: () => void;
  bottom: number;
  recording?: boolean;
  /** "play" when replaying a recorded sample rather than hearing the room. */
  /** listen: this phone's microphone; play: the sample; follow: a mosque's live broadcast (nothing is recorded here). */
  mode?: 'listen' | 'play' | 'follow';
}) {
  const t = useTheme();
  const T = useT();
  return (
    <View style={[styles.bar, { backgroundColor: t.hero, paddingBottom: bottom + 10 }]}>
      <View style={styles.status}>
        <View style={[styles.rec, { backgroundColor: paused ? t.heroMuted : t.live }]} />
        <Text style={{ color: t.heroText, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{T(recording ? (paused ? 'Paused' : mode === 'play' ? 'Playing sample' : mode === 'follow' ? 'Following live' : 'Recording') : 'Ready')} · {elapsed}</Text>
      </View>
      <View style={styles.row}>
        <Pressable onPress={onToggleRead} accessibilityRole="switch" accessibilityState={{ checked: readAloud }} aria-checked={readAloud} accessibilityLabel="Read the translation aloud" style={[styles.side, readAloud && { backgroundColor: 'rgba(217,184,106,0.22)', borderColor: t.gold }]}>
          <Icon name="volume" size={20} color={readAloud ? t.gold : t.heroText} />
          <Text style={{ color: readAloud ? t.gold : t.heroText, fontSize: 11, fontWeight: '700' }}>{T(readAloud ? 'Reading aloud' : 'Read aloud')}</Text>
        </Pressable>
        <Pressable onPress={onPause} accessibilityRole="button" accessibilityLabel={paused ? 'Resume' : 'Pause'} style={[styles.main, { backgroundColor: t.gold }]}>
          <Icon name={paused ? 'play' : 'pause'} size={28} color="#1C1608" />
        </Pressable>
        <Pressable onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop and save" style={styles.side}>
          <Icon name="stop" size={20} color={t.heroText} />
          <Text style={{ color: t.heroText, fontSize: 11, fontWeight: '700' }}>{T('Stop & save')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 12, paddingHorizontal: 20, gap: 10 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center' },
  rec: { width: 9, height: 9, borderRadius: 5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', maxWidth: 480, width: '100%', alignSelf: 'center' },
  main: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  side: { width: 96, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3, borderWidth: 1, borderColor: 'rgba(242,234,218,0.25)' },
});
