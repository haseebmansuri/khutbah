import { PHRASES } from './content/phrasebook';
import { normalizeArabic } from './data';

// Translates a sentence made (almost) entirely of known khutbah formulas, on
// the device. The sentence is covered left to right by formulas, each allowed
// a recognition slip or two (a dropped or misheard word); the formulas'
// translations are joined in order. A sentence with real content of its own
// (more than 15% of its words outside any formula) is left to the translator.

const stem = (w: string) => w.replace(/^و(?=ال)/, '').replace(/^ال/, '').replace(/^و/, '');
const stemsOf = (s: string) => normalizeArabic(s).split(' ').filter(Boolean).map(stem);
const ENTRIES = PHRASES.map((p) => ({ ...p, words: stemsOf(p.ar) }));

function lcs(a: string[], b: string[]) {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return prev[b.length];
}

/** Translations of `ar` from the phrasebook (by language code), or null when it isn't made of known formulas. */
export function phrasebookTranslate(ar: string): Record<string, string> | null {
  const h = stemsOf(ar);
  if (!h.length) return null;
  // best[i]: fewest uncovered words for h[0..i), and the phrases used.
  const best: { miss: number; used: number[] }[] = [{ miss: 0, used: [] }];
  for (let i = 1; i <= h.length; i++) best[i] = { miss: Infinity, used: [] };
  for (let i = 0; i < h.length; i++) {
    const here = best[i];
    if (here.miss === Infinity) continue;
    if (here.miss + 1 < best[i + 1].miss) best[i + 1] = { miss: here.miss + 1, used: here.used };
    ENTRIES.forEach((e, k) => {
      const n = e.words.length;
      for (let len = Math.max(1, n - 2); len <= n + 2 && i + len <= h.length; len++) {
        const common = lcs(h.slice(i, i + len), e.words);
        // The whole formula (one dropped word allowed in a long one), and nearly nothing else, in
        // this stretch: the translation must not say more than the imam did.
        const need = n <= 5 ? n : n - 1;
        if (common < need || common < len * 0.8) continue;
        const miss = here.miss + (len - common);
        if (miss < best[i + len].miss) best[i + len] = { miss, used: [...here.used, k] };
      }
    });
  }
  const end = best[h.length];
  if (!end.used.length || end.miss > h.length * 0.15) return null;
  const langs = new Set(end.used.flatMap((k) => Object.keys(PHRASES[k].tr)));
  const out: Record<string, string> = {};
  for (const lang of langs) {
    if (end.used.every((k) => PHRASES[k].tr[lang])) out[lang] = end.used.map((k) => PHRASES[k].tr[lang]).join(' ');
  }
  return Object.keys(out).length ? out : null;
}
