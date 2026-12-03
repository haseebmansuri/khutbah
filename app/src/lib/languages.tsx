import AsyncStorage from '@react-native-async-storage/async-storage';
import { NO_REMINDERS, type Reminders } from './reminders';
import { setChosenVoices, setSpeechRate } from './speech';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Language = { code: string; label: string; native: string; rtl: boolean };

// Arabic is always shown as the source line; these are the translation targets.
// India first: Hindi, Urdu, Roman Urdu, Bengali, Malayalam and Tamil next to English.
export const LANGUAGES: Language[] = [
  { code: 'en', label: 'English', native: 'English', rtl: false },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', rtl: false },
  { code: 'ur', label: 'Urdu', native: 'اردو', rtl: true },
  { code: 'ur-Latn', label: 'Roman Urdu', native: 'Roman Urdu', rtl: false },
  { code: 'bn', label: 'Bengali', native: 'বাংলা', rtl: false },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം', rtl: false },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', rtl: false },
];

export const languageByCode = (code: string) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];

/** Picks a translation, falling back to English. `fallback` is true when it did. */
export function pickTranslation(tr: Record<string, string> | undefined, code: string) {
  const text = tr?.[code];
  if (text) return { text, fallback: false };
  return { text: tr?.en ?? '', fallback: code !== 'en' };
}

export type TextSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';
export const TEXT_SCALE: Record<TextSize, number> = { S: 0.88, M: 1, L: 1.18, XL: 1.4, XXL: 1.7 };
export const TEXT_SIZES = Object.keys(TEXT_SCALE) as TextSize[];

export type Settings = {
  language: string;
  textSize: TextSize;
  /** "lines": Arabic with translation under each line. "full": the whole translation as running text. */
  view: 'lines' | 'full';
  /** Listen with my phone: both paragraphs, or only the Arabic, or only the translation. */
  listenView: 'both' | 'spoken' | 'translation';
  /** Listen: add harakat to the imam's own Arabic words on the device (automatic, so off unless chosen). */
  harakat: boolean;
  showArabic: boolean;
  showTranslit: boolean;
  /** Colours: follow the sky (night from Maghrib to sunrise), or always day or night. */
  appearance: 'auto' | 'day' | 'night';
  /** Qur'an reader: show the translation (off for Arabic only). */
  showTranslation: boolean;
  /** Qur'an reader: hide the Arabic after its first word, to recite from memory. */
  memorise: boolean;
  /** Qur'an reader: play each ayah this many times. */
  repeat: 1 | 3 | 5;
  /** First-run welcome finished. */
  onboarded: boolean;
  /** City or location for prayer times and qibla. */
  place: Place | null;
  madhab: 'hanafi' | 'shafi';
  /** Local Jumu'ah jama'at time, 24-hour "HH:MM". */
  jumuahTime: string;
  /** Read-aloud speed. */
  readRate: number;
  reminders: Reminders;
  /** Buttons and menus: "auto" follows the translation language where the app has it. */
  appLanguage: 'auto' | 'en';
  /** Read-aloud voice chosen per language (voice identifier); missing means the best one installed. */
  voices: Record<string, string>;
  /** Send anonymous diagnostics (errors, listening quality; never audio). */
  diagnostics: boolean;
  /** Also send the khutbah text heard, to improve accuracy (off unless the listener turns it on). */
  shareText: boolean;
};

export type Place = { name: string; lat: number; lng: number; tz?: string };

const DEFAULTS: Settings = {
  language: deviceLanguage(),
  textSize: 'M',
  view: 'lines',
  listenView: 'both',
  harakat: false,
  showArabic: true,
  showTranslit: true,
  showTranslation: true,
  appearance: 'auto',
  memorise: false,
  repeat: 1,
  onboarded: false,
  place: null,
  madhab: 'hanafi',
  jumuahTime: '13:30',
  readRate: 0.95,
  reminders: NO_REMINDERS,
  appLanguage: 'auto',
  voices: {},
  diagnostics: true,
  shareText: false,
};
const KEY = 'khutbah.settings.v1';

function deviceLanguage() {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    const match = LANGUAGES.find((l) => locale.startsWith(l.code));
    return match?.code ?? 'en';
  } catch {
    return 'en';
  }
}

type Ctx = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  language: Language;
  setLanguage: (code: string) => void;
  scale: number;
  /** Saved settings have been read from storage. */
  ready: boolean;
};
const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Settings>;
        setSettings((s) => ({ ...s, ...saved, reminders: { ...NO_REMINDERS, ...saved.reminders } }));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => setSpeechRate(settings.readRate), [settings.readRate]);
  useEffect(() => setChosenVoices(settings.voices), [settings.voices]);

  const update = (patch: Partial<Settings>) =>
    setSettings((s) => {
      const next = { ...s, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });

  return (
    <SettingsContext.Provider
      value={{
        settings,
        update,
        language: languageByCode(settings.language),
        setLanguage: (code) => update({ language: code }),
        scale: TEXT_SCALE[settings.textSize],
        ready,
      }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}

export const useLanguage = useSettings;
