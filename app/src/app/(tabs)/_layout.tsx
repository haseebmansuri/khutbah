import { Tabs } from 'expo-router/tabs';
import type { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { tick } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { title: string; icon: IconName }> = {
  index: { title: 'Today', icon: 'sun' },
  jumuah: { title: 'Live', icon: 'live' },
  quran: { title: 'Qur’an', icon: 'book' },
  dhikr: { title: 'Dhikr', icon: 'beads' },
  you: { title: 'You', icon: 'star' },
};

export default function TabsLayout() {
  const T = useT();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <FloatingBar {...props} />}>
      {Object.entries(TABS).map(([name, tab]) => (
        <Tabs.Screen key={name} name={name} options={{ title: T(tab.title) }} />
      ))}
    </Tabs>
  );
}

/** The floating glass bar from the design: the open tab sits in a soft green pill. */
function FloatingBar({ state, navigation }: BarProps) {
  const t = useTheme();
  const T = useT();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) + 4 }]}>
      <View style={[styles.bar, { backgroundColor: t.bar, borderColor: t.border }, Platform.OS === 'web' && (styles.glass as object)]} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const on = state.index === i;
          const color = on ? t.accent : t.muted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              aria-selected={on}
              accessibilityLabel={T(tab.title)}
              onPress={() => {
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) {
                  tick('soft');
                  navigation.navigate(route.name, route.params);
                }
              }}
              style={styles.item}>
              {on && <Animated.View entering={FadeIn.duration(220)} style={[styles.pill, { backgroundColor: t.night ? 'rgba(216,184,106,0.14)' : 'rgba(30,90,67,0.14)' }]} />}
              <View>
                <Icon name={tab.icon} size={21} color={color} strokeWidth={1.8} />
                {route.name === 'jumuah' && <View style={[styles.dot, { backgroundColor: t.live, borderColor: t.card }]} />}
              </View>
              <Text style={{ color, fontSize: 11, fontWeight: on ? '700' : '500', marginTop: 3 }}>{T(tab.title)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 14 },
  bar: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 520,
    borderRadius: 26,
    borderWidth: 1,
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  glass: { backdropFilter: 'blur(18px) saturate(1.3)' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 20, minHeight: 56 },
  pill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 },
  dot: { position: 'absolute', top: -2, right: -4, width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
});
