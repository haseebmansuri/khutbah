import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useSettings } from './languages';
import { prayerTimes } from './prayer';

// Day: warm parchment and deep emerald. Night: green-black and lantern gold.
// The app follows the sky: night from Maghrib until sunrise, unless the reader picks Day or Night.
const palette = {
  light: {
    background: '#F6EEDF',
    card: '#FFFDF8',
    cardAlt: '#FBF7EE',
    text: '#1F2A24',
    muted: '#6E6B5C',
    faint: '#9A9585',
    accent: '#1E5A43',
    /** Recited Qur'an inside the khutbah paragraphs (verified text and its translation). */
    quran: '#17664A',
    accentDark: '#123D2D',
    accentSoft: '#E5E8D6',
    accentText: '#FBF7EE',
    gold: '#9A7428',
    goldSoft: '#F1EADB',
    border: '#E4D8BF',
    live: '#B4442C',
    ok: '#2F7A4F',
    warn: '#A86B12',
    hero: '#0F2520',
    heroText: '#F5F1E6',
    heroMuted: '#BFD0BF',
    /** The floating tab bar. */
    bar: 'rgba(251,247,238,0.92)',
  },
  dark: {
    background: '#0C1512',
    card: '#15231D',
    cardAlt: '#111C18',
    text: '#ECE6D6',
    muted: '#93A096',
    faint: '#66746B',
    accent: '#D8B86A',
    quran: '#E2C77F',
    accentDark: '#E6CD8E',
    accentSoft: '#2B2B1C',
    accentText: '#17130A',
    gold: '#D8B86A',
    goldSoft: '#30382A',
    border: '#26352D',
    live: '#E9785E',
    ok: '#7CC59A',
    warn: '#E2B04F',
    hero: '#0A1622',
    heroText: '#F5F1E6',
    heroMuted: '#A9BDAD',
    bar: 'rgba(17,28,24,0.9)',
  },
};

export type Theme = typeof palette.light & { night: boolean };

const DAY: Theme = { ...palette.light, night: false };
const NIGHT: Theme = { ...palette.dark, night: true };

/** Hours (local, decimal) of sunrise and Maghrib today; a rough default before a city is chosen. */
export function sunHours(place: { lat: number; lng: number; name: string } | null, madhab: 'hanafi' | 'shafi', now = new Date()) {
  if (!place) return { rise: 6.9, set: 18.25 };
  const times = prayerTimes(place, madhab, now);
  const h = (d: Date) => d.getHours() + d.getMinutes() / 60;
  return { rise: h(times[1].time), set: h(times[4].time) };
}

const LookContext = createContext<{ theme: Theme; now: Date } | null>(null);

/** Follows the clock and the reader's choice (Auto, Day or Night). Wrap the app in it, inside SettingsProvider. */
export function LookProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const hour = now.getHours() + now.getMinutes() / 60;
  const { rise, set } = sunHours(settings.place, settings.madhab, now);
  const night = settings.appearance === 'night' || (settings.appearance !== 'day' && (hour < rise || hour >= set));
  const value = useMemo(() => ({ theme: night ? NIGHT : DAY, now }), [night, now]);
  return createElement(LookContext.Provider, { value }, children);
}

export function useTheme(): Theme {
  return useContext(LookContext)?.theme ?? DAY;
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

/** Room at the bottom of a tab screen for the floating tab bar. */
export const TAB_SPACE = 120;
