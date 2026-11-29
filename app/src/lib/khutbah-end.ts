import { normalizeArabic } from './data';

// Recognises how a Friday khutbah ends, so "Listen with my phone" can stop by
// itself and show the summary, lessons and tafseer.
//
// The second khutbah usually closes with 16:90 ("إن الله يأمر بالعدل والإحسان…")
// and "فاذكروا الله العظيم يذكركم… ولذكر الله أكبر والله يعلم ما تصنعون", then the
// iqamah. The FIRST khutbah ends with "أقول قولي هذا وأستغفر الله لي ولكم…" and
// the imam sits for a moment: that is not the end, and is never treated as one.

const words = (s: string) => normalizeArabic(s).split(' ').filter(Boolean).map((w) => w.replace(/^و(?=ال)/, '').replace(/^ال/, ''));
const has = (ws: string[], phrase: string) => {
  const p = words(phrase);
  for (let i = 0; i + p.length <= ws.length; i++) if (p.every((w, j) => ws[i + j] === w)) return true;
  return false;
};

/** The iqamah: the prayer is starting. */
const IQAMAH = ['قد قامت الصلاه', 'قد قامت الصلاة'];
/** Closing words that end the second khutbah on their own. */
const CLOSING = ['والله يعلم ما تصنعون', 'ولذكر الله اكبر والله يعلم'];
/** Closing words that end it when they follow 16:90 ("يأمر بالعدل والإحسان"). */
const AFTER_16_90 = ['اذكروا الله', 'فاذكروني اذكركم', 'يذكركم', 'اقم الصلاه', 'اقيموا الصلاه'];

export type EndSignal = 'none' | 'closing' | 'iqamah';

/**
 * What the newest sentence says about the end of the khutbah. `recent` is the
 * text of the last minute or so (to see whether 16:90 was just recited).
 */
export function endSignal(sentence: string, recent: string): EndSignal {
  const ws = words(sentence);
  if (IQAMAH.some((p) => has(ws, p))) return 'iqamah';
  if (CLOSING.some((p) => has(ws, p))) return 'closing';
  const before = words(`${recent} ${sentence}`);
  if (has(before, 'يامر بالعدل والاحسان') && AFTER_16_90.some((p) => has(ws, p))) return 'closing';
  return 'none';
}

/** Seconds of silence after the closing words before listening stops by itself. */
export const END_SILENCE_MS = 8000;
/** The closing words only count after this much of the khutbah (not a quotation early on). */
export const MIN_KHUTBAH_MS = 2 * 60 * 1000;
