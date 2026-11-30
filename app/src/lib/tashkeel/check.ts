// Guard for the diacritizer's output: it may add harakat, never change what
// the imam said. Word by word, the output's letters (marks removed) must be
// the input's letters; the only changes allowed are spelling restorations
// that do not change the word:
//   - a bare alif ا written as أ إ آ ٱ (hamza / madda / wasla),
//   - a final ه written as ة (ta marbuta),
//   - a final ي written as ى or the reverse (alif maqsura).
// Any other difference (a letter added, dropped or swapped) and that word is
// shown as the input's plain letters. No imports: shared with scripts/diac.

const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const ARABIC_LETTER = /[ء-يٱ]/;
const HAMZA_ALIFS = 'أإآٱ';

const lettersOf = (w: string) => w.normalize('NFC').replace(MARKS, '');

/** True when `out` (vowelled) spells the same word as `inp` (plain), allowing only the restorations above. */
export function sameWord(inp: string, out: string): boolean {
  const a = lettersOf(inp);
  const b = lettersOf(out);
  if (a === b) return true;
  if (a.length !== b.length) return false;
  let last = -1;
  for (let i = a.length - 1; i >= 0; i--) if (ARABIC_LETTER.test(a[i])) { last = i; break; }
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (x === 'ا' && HAMZA_ALIFS.includes(y)) continue;
    if (i === last && ((x === 'ه' && y === 'ة') || (x === 'ي' && y === 'ى') || (x === 'ى' && y === 'ي'))) continue;
    return false;
  }
  return true;
}

/**
 * Keep each vowelled word of `output` only if it spells the matching word of
 * `input`; otherwise use the input word. The input's spacing is kept. If the
 * word counts differ, the input is returned as it is.
 */
export function checkWords(input: string, output: string): { text: string; fallbacks: number } {
  const inParts = input.split(/(\s+)/);
  const outWords = output.split(/\s+/).filter(Boolean);
  const inWords = inParts.filter((p, i) => i % 2 === 0 && p !== '');
  if (inWords.length !== outWords.length) return { text: input, fallbacks: inWords.length };
  let k = 0;
  let fallbacks = 0;
  const text = inParts
    .map((p, i) => {
      if (i % 2 === 1 || p === '') return p;
      const o = outWords[k++];
      if (sameWord(p, o)) return o;
      fallbacks++;
      return p;
    })
    .join('');
  return { text, fallbacks };
}
