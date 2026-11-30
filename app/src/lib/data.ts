import { Platform } from 'react-native';
import { useEffect, useState } from 'react';

// The full Qur'an and hadith books are static JSON built by
// scripts/build_data.py into public/data. The web app serves them next to
// itself. Phones read them from EXPO_PUBLIC_DATA_URL (host the same folder on
// any static host); without it they fall back to the public fawazahmed0 CDN.

export type SurahInfo = { n: number; name: string; meaning: string; ar: string; type: string; ayahs: number };
export type SurahData = { fields: string[]; verses: string[][] };
export type HadithSection = { id: number; name: string; count: number; first: number; last: number };
export type HadithBook = { key: string; title: string; langs: string[]; sections: HadithSection[]; count: number };
export type Hadith = { n: number; grades: string[]; ar?: string; en?: string; ur?: string; bn?: string };

declare const window: { __KB?: string; location?: { origin: string } } | undefined;

function base(): string | null {
  if (process.env.EXPO_PUBLIC_DATA_URL) return process.env.EXPO_PUBLIC_DATA_URL.replace(/\/?$/, '/');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.__KB ?? '/'}data/`;
  return null;
}

const cache = new Map<string, Promise<unknown>>();

function getJson<T>(url: string): Promise<T> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p as Promise<T>;
}

// --- CDN fallback (phones without EXPO_PUBLIC_DATA_URL) ---------------------
const QAPI = 'https://raw.githubusercontent.com/fawazahmed0/quran-api/1';
const HAPI = 'https://raw.githubusercontent.com/fawazahmed0/hadith-api/1';
const QURAN_COM = 'https://api.quran.com/api/v4';
const FIELDS = ['ar', 'translit', 'en', 'ur', 'hi', 'bn', 'ml', 'ta'];
const EDITIONS = ['ara-quransimple', 'ara-quran-la4', 'eng-muftitaqiusmani', 'urd-muhammadtaqiusm', 'hin-muhammadfarooqk', 'ben-muhiuddinkhan', 'mal-abdulhameedmada', 'tam-janturstfoundat'];

type CdnInfo = { chapters: { chapter: number; name: string; englishname: string; arabicname: string; revelation: string; verses: unknown[] }[] };

async function cdnSurahs(): Promise<SurahInfo[]> {
  const info = await getJson<CdnInfo>(`${QAPI}/info.json`);
  return info.chapters.map((c) => ({ n: c.chapter, name: c.name, meaning: c.englishname, ar: c.arabicname, type: c.revelation, ayahs: c.verses.length }));
}

async function cdnSurah(n: number): Promise<SurahData> {
  const eds = await Promise.all(EDITIONS.map((e) => getJson<{ chapter: { text: string }[] }>(`${QAPI}/editions/${e}/${n}.json`)));
  const verses = eds[0].chapter.map((_, i) => eds.map((e, j) => (j === 2 ? e.chapter[i].text.replace(/ X([) ])/g, ' (AS)$1') : e.chapter[i].text).trim()));
  return { fields: FIELDS, verses };
}

// ---------------------------------------------------------------------------

/** Word by word for one surah: per ayah, [arabic, transliteration, meaning] (arabic is '' where it could not be aligned). */
export type SurahWords = Record<string, [string, string, string][]>;

/** Tafsir shown per translation language. Roman Urdu readers get the English one. */
export const TAFSIR: Record<string, { lang: string; edition: string; name: string; author: string }> = {
  en: { lang: 'en', edition: 'en-tafsir-al-mukhtasar', name: 'Al-Mukhtasar', author: 'Tafsir Center for Quranic Studies' },
  'ur-Latn': { lang: 'en', edition: 'en-tafsir-al-mukhtasar', name: 'Al-Mukhtasar', author: 'Tafsir Center for Quranic Studies' },
  hi: { lang: 'hi', edition: 'hindi-mokhtasar', name: 'Al-Mukhtasar (हिन्दी)', author: 'Tafsir Center for Quranic Studies' },
  bn: { lang: 'bn', edition: 'bengali-mokhtasar', name: 'Al-Mukhtasar (বাংলা)', author: 'Tafsir Center for Quranic Studies' },
  ml: { lang: 'ml', edition: 'malayalam-mokhtasar', name: 'Al-Mukhtasar (മലയാളം)', author: 'Tafsir Center for Quranic Studies' },
  ta: { lang: 'ta', edition: 'tamil-mokhtasar', name: 'Al-Mukhtasar (தமிழ்)', author: 'Tafsir Center for Quranic Studies' },
  ur: { lang: 'ur', edition: 'tafseer-ibn-e-kaseer-urdu', name: 'تفسیر ابن کثیر', author: 'Hafiz Ibn Kathir' },
};
const TAFSIR_CDN = 'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir';

/** Word by word for a surah from the Quran.com API (Uthmani word, transliteration, English meaning). */
async function quranComWords(n: number): Promise<SurahWords> {
  type Page = { verses: { verse_key: string; words: { char_type_name: string; text_uthmani: string; transliteration?: { text: string | null }; translation?: { text: string | null } }[] }[]; pagination: { next_page: number | null } };
  const out: SurahWords = {};
  for (let page = 1; page < 10; page++) {
    const r = await getJson<Page>(`${QURAN_COM}/verses/by_chapter/${n}?words=true&per_page=50&page=${page}&word_fields=text_uthmani`);
    for (const v of r.verses) out[v.verse_key.split(':')[1]] = v.words.filter((w) => w.char_type_name === 'word').map((w) => [w.text_uthmani, w.transliteration?.text ?? '', w.translation?.text ?? '']);
    if (!r.pagination.next_page) break;
  }
  return out;
}

// Word by word and tafsir come grouped (about 320 ayat per file), built by scripts/fetch_study.mjs.
// study/index.json maps surah -> group and lists the tafsir languages bundled; the older
// scripts/build_study.py writes just the surah -> group array, with every language.
type StudyIndex = { groups: number[]; tafsir: string[] };
let studyIndex: Promise<StudyIndex | null> | undefined;

/** The study index, or null where the files aren't built. Asked once, so a missing index costs one request, not one per verse. */
function study(b: string): Promise<StudyIndex | null> {
  studyIndex ??= getJson<StudyIndex | number[]>(`${b}study/index.json`).then(
    (i) => (Array.isArray(i) ? { groups: i, tafsir: Object.values(TAFSIR).map((t) => t.lang) } : i),
    () => {
      // A failed request (a weak connection) is asked again next time, not remembered as "not built".
      studyIndex = undefined;
      return null;
    },
  );
  return studyIndex;
}

export const data = {
  words: async (n: number) => {
    const b = base();
    const s = b ? await study(b) : null;
    if (s) {
      try {
        const group = await getJson<Record<string, SurahWords>>(`${b}study/wbw-${s.groups[n]}.json`);
        return group[String(n)] ?? {};
      } catch {
        /* this file didn't load: use Quran.com */
      }
    }
    return quranComWords(n);
  },
  /** Tafsir for a surah, indexed by ayah number (index 0 unused). */
  tafsir: async (langCode: string, n: number): Promise<string[]> => {
    const t = TAFSIR[langCode] ?? TAFSIR.en;
    const b = base();
    const s = b ? await study(b) : null;
    if (s?.tafsir.includes(t.lang)) {
      try {
        const group = await getJson<Record<string, string[]>>(`${b}study/tafsir-${t.lang}-${s.groups[n]}.json`);
        return group[String(n)] ?? [];
      } catch {
        /* this file didn't load: use the tafsir CDN */
      }
    }
    const rows = await getJson<{ ayah: number; text: string }[]>(`${TAFSIR_CDN}/${t.edition}/${n}.json`);
    const out = [''];
    rows.forEach((r) => (out[r.ayah] = r.text));
    return out;
  },
  surahs: () => {
    const b = base();
    return b ? getJson<SurahInfo[]>(`${b}quran/index.json`) : cdnSurahs();
  },
  surah: (n: number) => {
    const b = base();
    return b ? getJson<SurahData>(`${b}quran/${n}.json`) : cdnSurah(n);
  },
  /** The verified Uthmani text of a surah (Tanzil, via scripts/fetch_uthmani.mjs), one string per ayah. */
  uthmani: async (n: number): Promise<string[]> => {
    const b = base();
    if (b) return getJson<string[]>(`${b}quran-uthmani/${n}.json`);
    const r = await getJson<{ verses: { verse_key: string; text_uthmani: string }[] }>(`${QURAN_COM}/quran/verses/uthmani?chapter_number=${n}`);
    return r.verses.map((v) => v.text_uthmani);
  },
  /** Ayat whose Uthmani words line up one-to-one with the Simple text ("s:a" -> 1). */
  uthmaniAlign: () => {
    const b = base();
    return b ? getJson<Record<string, 1>>(`${b}quran-uthmani/align.json`) : Promise.resolve({} as Record<string, 1>);
  },
  quranSearch: () => {
    const b = base();
    if (!b) return Promise.reject(new Error('Verse search needs EXPO_PUBLIC_DATA_URL on phones'));
    return getJson<[number, number, string][]>(`${b}quran/search.json`);
  },
  hadithBooks: () => {
    const b = base();
    if (!b) return Promise.reject(new Error('Hadith books need EXPO_PUBLIC_DATA_URL on phones'));
    return getJson<HadithBook[]>(`${b}hadith/index.json`);
  },
  hadithSection: (book: string, section: number) => {
    const b = base();
    if (!b) return Promise.reject(new Error(`See ${HAPI}`));
    return getJson<Hadith[]>(`${b}hadith/${book}/${section}.json`);
  },
};

/** Loads async data with loading and error state. */
export function useData<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ value?: T; error?: string; loading: boolean }>({ loading: true });
  useEffect(() => {
    let live = true;
    setState({ loading: true });
    load().then(
      (value) => live && setState({ value, loading: false }),
      (e: Error) => live && setState({ error: e.message, loading: false }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** Recitation audio for one ayah (Mishary Alafasy, everyayah.com). */
export function ayahAudioUrl(surah: number, ayah: number) {
  const p = (x: number) => String(x).padStart(3, '0');
  return `https://everyayah.com/data/Alafasy_128kbps/${p(surah)}${p(ayah)}.mp3`;
}

/** Normalised Arabic used for matching speech to verses (same rules as build_data.py). */
export function normalizeArabic(t: string) {
  return t
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[إأآٱا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^ء-ي ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
