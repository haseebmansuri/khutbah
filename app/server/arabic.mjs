// Arabic normalisation for cache keys: the same rules as normalizeArabic() in
// app/src/lib/data.ts, so a sentence heard with or without diacritics, or with
// different alif/ya/ta-marbuta spellings, finds the same stored translation.
export function normalizeArabic(t) {
  return String(t)
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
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
