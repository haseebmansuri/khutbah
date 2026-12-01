// Arabic normalisation for cache keys: the same rules as normalizeArabic() in
// app/src/lib/data.ts, so a sentence heard with or without diacritics, or with
// different alif/ya/ta-marbuta spellings, finds the same stored translation.
// The harakat class is built from code points: written as raw marks, its ranges once got
// reordered and removed every letter, so every Arabic sentence shared one cache key.
const range = (a, b = a) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`;
// U+0610-061A Qur'anic signs, U+064B-065F harakat, U+0670 dagger alif, U+06D6-06ED small marks, U+0640 tatweel.
const MARKS = new RegExp(`[${range(0x610, 0x61a)}${range(0x64b, 0x65f)}${range(0x670)}${range(0x6d6, 0x6ed)}${range(0x640)}]`, 'g');

export function normalizeArabic(t) {
  return String(t)
    .replace(MARKS, '')
    .replace(/[إأآٱا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^ء-ي ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cache key for spoken text in any language: Arabic normalised, others lower-cased and trimmed. */
export const textKey = (text, from) => (from === 'Arabic' ? normalizeArabic(text) : String(text).toLowerCase().replace(/\s+/g, ' ').trim());
