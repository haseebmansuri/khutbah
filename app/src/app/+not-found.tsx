import { router, Stack, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Display, Text } from '@/components/text';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

/**
 * A friendly dead end for a link that leads nowhere: it says so in plain words
 * and offers a way back into the app (a reload or a shared link has no history
 * and no tab bar). Screens with an unknown slug use it too, with a nearer `to`.
 */
export function NotFound({ title, body, to }: { title?: string; body?: string; to?: { label: string; href: Href } }) {
  const t = useTheme();
  const T = useT();
  const target = to ?? { label: T('Go to Home'), href: '/' as Href };
  return (
    <View style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
      <Icon name="compass" size={36} color={t.gold} />
      <Display role="heading" style={{ color: t.text, fontSize: 26, lineHeight: 34, textAlign: 'center' }}>{title ?? T('This page doesn’t exist')}</Display>
      <Text style={{ color: t.muted, textAlign: 'center', maxWidth: 420, lineHeight: 21 }}>
        {body ?? T('The link may be old or mistyped. Everything else in the app is still here.')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 8 }}>
        <Pressable onPress={() => router.replace(target.href)} accessibilityRole="button" style={{ backgroundColor: t.accent, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Text style={{ color: t.accentText, fontWeight: '700' }}>{target.label}</Text>
        </Pressable>
        {router.canGoBack() && (
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ borderColor: t.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Go back')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Any unknown path. Replaces Expo Router's developer page, which links to the route list. */
export default function NotFoundScreen() {
  const T = useT();
  // The page carries its own way home, so the header would only repeat it.
  return (
    <>
      <Stack.Screen options={{ title: T('Page not found'), headerShown: false }} />
      <NotFound />
    </>
  );
}
