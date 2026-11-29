import { Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';
import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Marcellus_400Regular } from '@expo-google-fonts/marcellus';
import { NotoNastaliqUrdu_400Regular } from '@expo-google-fonts/noto-nastaliq-urdu';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, useColorScheme, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ReminderSync } from '@/components/reminder-sync';
import { Display, Text } from '@/components/text';
import { useT } from '@/lib/i18n';
import { SettingsProvider, useSettings } from '@/lib/languages';
import { fonts, useTheme } from '@/lib/theme';

/** Shown instead of a blank screen if a screen crashes. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
      <Icon name="alert" size={36} color={t.gold} />
      <Display style={{ color: t.text, fontSize: 26, textAlign: 'center' }}>Something went wrong</Display>
      <Text style={{ color: t.muted, textAlign: 'center', maxWidth: 420, lineHeight: 21 }}>
        Sorry, this screen hit a problem. Your saved khutbahs and settings are safe. Try again, or go back home.
      </Text>
      <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>{error.message}</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        <Pressable onPress={retry} accessibilityRole="button" style={{ backgroundColor: t.accent, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Text style={{ color: t.accentText, fontWeight: '700' }}>Try again</Text>
        </Pressable>
        <Pressable onPress={() => router.replace('/')} accessibilityRole="button" style={{ borderColor: t.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>Home</Text>
        </Pressable>
      </View>
    </View>
  );
}

function AppStack() {
  const t = useTheme();
  const T = useT();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.background },
        headerTintColor: t.accent,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 20, color: t.text },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: t.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: T('Home') }} />
      <Stack.Screen name="join" options={{ title: T('Join live khutbah'), presentation: 'modal' }} />
      <Stack.Screen name="listen" options={{ title: T('Listen with my phone') }} />
      <Stack.Screen name="live/[code]" options={{ title: T('Live') }} />
      <Stack.Screen name="khutbah/[id]" options={{ title: '' }} />
      <Stack.Screen name="library/[slug]" options={{ title: '' }} />
      <Stack.Screen name="duas/[slug]" options={{ title: '' }} />
      <Stack.Screen name="quran/[n]" options={{ title: '' }} />
      <Stack.Screen name="hadith/[book]" options={{ title: '' }} />
      <Stack.Screen name="hadith/[book]/[section]" options={{ title: '' }} />
      <Stack.Screen name="learn/[slug]" options={{ title: '' }} />
      <Stack.Screen name="calendar/[slug]" options={{ title: '' }} />
      <Stack.Screen name="notes/[id]" options={{ title: T('Khutbah notes') }} />
      <Stack.Screen name="bayans" options={{ title: T('Bayans') }} />
      <Stack.Screen name="settings" options={{ title: T('Settings') }} />
      <Stack.Screen name="qibla" options={{ title: T('Qibla') }} />
      <Stack.Screen name="tasbih" options={{ title: T('Tasbih') }} />
      <Stack.Screen name="reminders" options={{ title: T('Reminders') }} />
      <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
    </Stack>
  );
}

/** Sends first-time users to the welcome screen. Links straight into a live khutbah skip it. */
function FirstRun() {
  const { ready, settings } = useSettings();
  const segments = useSegments() as string[];
  const atHome = segments[0] === '(tabs)' || segments.length === 0;
  useEffect(() => {
    if (ready && !settings.onboarded && atHome) router.replace('/welcome');
  }, [ready, settings.onboarded, atHome]);
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const t = useTheme();
  const [loaded, error] = useFonts({
    Amiri_400Regular,
    Amiri_700Bold,
    AmiriQuran_400Regular,
    NotoNastaliqUrdu_400Regular,
    Marcellus_400Regular,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });
  if (!loaded && !error) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: t.background, card: t.background, primary: t.accent, text: t.text, border: t.border } }}>
      <SettingsProvider>
        <StatusBar style="auto" />
        <FirstRun />
        <ReminderSync />
        <AppStack />
      </SettingsProvider>
    </ThemeProvider>
  );
}
