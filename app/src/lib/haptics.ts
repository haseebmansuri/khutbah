import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A soft tick for a tap, a stronger one for a finished round. Silent where the device can't. */
export function tick(kind: 'soft' | 'select' | 'done' = 'soft') {
  if (Platform.OS === 'web') {
    try {
      navigator.vibrate?.(kind === 'done' ? [40, 60, 40] : kind === 'select' ? 12 : 8);
    } catch {
      /* no vibration on this device */
    }
    return;
  }
  const p =
    kind === 'done'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'select'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Haptics.selectionAsync();
  p.catch(() => {});
}
