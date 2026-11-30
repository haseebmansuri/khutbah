import { PHRASES, TASHKEEL } from './content/phrasebook';
import { normalizeArabic } from './data';

// Translates a sentence made (almost) entirely of known khutbah formulas, on
// the device. The sentence is covered left to right by formulas, each allowed
// a recognition slip or two (a dropped or misheard word); the formulas'
// translations are joined in order. A sentence with real content of its own
// (more than 15% of its words outside any formula) is left to the translator.

const stem = (w: string) => w.replace(/^و(?=ال)/, '').replace(/^ال/, '').replace(/^و/, '');
const wordsOf = (s: string) => normalizeArabic(s).split(' ').filter(Boolean);
const stemsOf = (s: string) => wordsOf(s).map(stem);
// Stems (for matching, so a dropped و or ال still matches) and whole words (to check the imam said it exactly).
const ENTRIES = PHRASES.map((p) => ({ ...p, words: stemsOf(p.ar), whole: wordsOf(p.ar).join(' ') }));

function lcs(a: string[], b: string[]) {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return prev[b.length];
}

/**
 * A sentence made of known formulas: their translations (by language code)
 * and, when the imam said them word for word, their fully vowelled Arabic
 * (`ar`) to show instead of the undiacritized speech-to-text letters.
 */
export function phrasebookMatch(heard: string): { tr: Record<string, string>; ar: string | null } | null {
  const h = stemsOf(heard);
  const said = wordsOf(heard);
  if (!h.length) return null;
  // best[i]: fewest uncovered words for h[0..i), the phrases used, and whether every word matched exactly.
  const best: { miss: number; used: number[]; exact: boolean }[] = [{ miss: 0, used: [], exact: true }];
  for (let i = 1; i <= h.length; i++) best[i] = { miss: Infinity, used: [], exact: false };
  for (let i = 0; i < h.length; i++) {
    const here = best[i];
    if (here.miss === Infinity) continue;
    if (here.miss + 1 < best[i + 1].miss) best[i + 1] = { miss: here.miss + 1, used: here.used, exact: false };
    ENTRIES.forEach((e, k) => {
      const n = e.words.length;
      for (let len = Math.max(1, n - 2); len <= n + 2 && i + len <= h.length; len++) {
        const common = lcs(h.slice(i, i + len), e.words);
        // The whole formula (one dropped word allowed in a long one), and nearly nothing else, in
        // this stretch: the translation must not say more than the imam did.
        const need = n <= 5 ? n : n - 1;
        if (common < need || common < len * 0.8) continue;
        const miss = here.miss + (len - common);
        // Exact: every word as in the formula, prefixes too, so the vowelled text never adds a و or ال the imam didn't say.
        const exact = here.exact && common === n && len === n && said.slice(i, i + len).join(' ') === e.whole;
        if (miss < best[i + len].miss || (miss === best[i + len].miss && exact && !best[i + len].exact)) best[i + len] = { miss, used: [...here.used, k], exact };
      }
    });
  }
  const end = best[h.length];
  if (!end.used.length || end.miss > h.length * 0.15) return null;
  const langs = new Set(end.used.flatMap((k) => Object.keys(PHRASES[k].tr)));
  const tr: Record<string, string> = {};
  for (const lang of langs) {
    if (end.used.every((k) => PHRASES[k].tr[lang])) tr[lang] = end.used.map((k) => PHRASES[k].tr[lang]).join(' ');
  }
  if (!Object.keys(tr).length) return null;
  // The vowelled text replaces what was heard only when it is exactly what was said.
  const vowelled = end.exact && end.miss === 0 ? end.used.map((k) => TASHKEEL[PHRASES[k].ar]).filter(Boolean) : [];
  return { tr, ar: vowelled.length === end.used.length ? vowelled.join(' ') : null };
}

/** Translations of `ar` from the phrasebook (by language code), or null when it isn't made of known formulas. */
export function phrasebookTranslate(ar: string): Record<string, string> | null {
  return phrasebookMatch(ar)?.tr ?? null;
}
