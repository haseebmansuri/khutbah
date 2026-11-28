import { Tabs } from 'expo-router/tabs';
import { Platform } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useT } from '@/lib/i18n';
import { fonts, useTheme } from '@/lib/theme';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} size={23} color={String(color)} />,
});

export default function TabsLayout() {
  const t = useTheme();
  const T = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.faint,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border, ...(Platform.OS === 'web' && { height: 76, paddingBottom: 10, paddingTop: 8 }) },
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 17, height: 17 },
      }}>
      <Tabs.Screen name="index" options={tab(T('Home'), 'home')} />
      <Tabs.Screen name="khutbah" options={tab(T('Khutbah'), 'mosque')} />
      <Tabs.Screen name="quran" options={tab(T('Qur’an'), 'book')} />
      <Tabs.Screen name="duas" options={tab(T('Duas'), 'hands')} />
      <Tabs.Screen name="learn" options={tab(T('Learn'), 'learn')} />
    </Tabs>
  );
}
