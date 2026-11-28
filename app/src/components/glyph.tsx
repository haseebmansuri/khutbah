import { View } from 'react-native';

import { useTheme } from '@/lib/theme';
import { Icon, type IconName } from './icon';

// Content files name their symbol with an emoji; the app draws a matching line icon instead.
const MAP: Record<string, IconName> = {
  '🌧️': 'rain', '🌊': 'waves', '🔥': 'flame', '🌸': 'flower', '🌙': 'moon', '🧭': 'compass', '🤲': 'hands', '⏳': 'hourglass',
  '📚': 'learn', '💍': 'ring', '👶': 'baby', '🩺': 'pulse', '🕊️': 'dove', '💼': 'briefcase', '✈️': 'plane', '🌱': 'sprout',
  '🌅': 'sun', '🍽️': 'food', '🕌': 'mosque', '👨‍👩‍👧': 'family', '📖': 'book', '🌹': 'flower', '💧': 'drop', '💰': 'coins',
  '📜': 'scroll', '🕋': 'kaaba', '✨': 'sparkle', '🌟': 'sparkle', '🕰️': 'clock', '🧎': 'mosque', '📗': 'book', '📘': 'book',
};

export function Glyph({ e, size = 46, dark }: { e: string; size?: number; dark?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(217,184,106,0.16)' : t.goldSoft, borderWidth: 1, borderColor: dark ? 'rgba(217,184,106,0.4)' : 'rgba(168,129,44,0.25)' }}>
      <Icon name={MAP[e] ?? 'sparkle'} size={size * 0.48} color={t.gold} strokeWidth={1.7} />
    </View>
  );
}
