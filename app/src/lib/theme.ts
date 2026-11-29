import { useColorScheme } from 'react-native';

// Beige parchment, deep emerald and antique gold.
const palette = {
  light: {
    background: '#F5EFE3',
    card: '#FFFCF5',
    cardAlt: '#F0E8D6',
    text: '#1C2A22',
    muted: '#5C6A5E',
    faint: '#98988A',
    accent: '#1E5A43',
    /** Recited Qur'an inside the khutbah paragraphs (verified text and its translation). */
    quran: '#17664A',
    accentDark: '#123D2D',
    accentSoft: '#E2E9DA',
    accentText: '#FFFCF5',
    gold: '#A8812C',
    goldSoft: '#F2E5C4',
    border: '#E3D8C0',
    live: '#B4442C',
    ok: '#2F7A4F',
    warn: '#A86B12',
    hero: '#123D2D',
    heroText: '#F5EFE3',
    heroMuted: '#BFD0BF',
  },
  dark: {
    background: '#0D1813',
    card: '#14231C',
    cardAlt: '#101E17',
    text: '#F2EADA',
    muted: '#AEB9A9',
    faint: '#748376',
    accent: '#7DBE9B',
    quran: '#8FD3AE',
    accentDark: '#A8D5BB',
    accentSoft: '#1C3428',
    accentText: '#0D1813',
    gold: '#D9B86A',
    goldSoft: '#2E2814',
    border: '#24382D',
    live: '#E9785E',
    ok: '#7CC59A',
    warn: '#E2B04F',
    hero: '#0A2A1E',
    heroText: '#F2EADA',
    heroMuted: '#A9BDAD',
  },
};

export type Theme = typeof palette.light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? palette.dark : palette.light;
}

export const fonts = {
  arabic: 'Amiri_400Regular',
  arabicBold: 'Amiri_700Bold',
  /** Mushaf font for the verified Uthmani Qur'an text (Amiri Quran, made for the Tanzil Uthmani text). */
  quran: 'AmiriQuran_400Regular',
  urdu: 'NotoNastaliqUrdu_400Regular',
  display: 'Marcellus_400Regular',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
};

export const radius = { sm: 12, md: 18, lg: 26 };

/** Shared card shadow: soft and warm. */
export const shadow = {
  shadowColor: '#3B2F12',
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
} as const;
