import { data, normalizeArabic } from './data';
import { matchVerses, verseText, type VerseHit } from './verse-match';

// Decides, sentence by sentence, whether the imam is reciting the Qur'an,
// quoting a verse inside his own words, continuing a verse he paused in, or
// neither. Recited verses are "snapped" to the verified Uthmani text, so the
// Arabic paragraph shows the mushaf wording instead of the speech-to-text
// spelling. Used by the Listen screen and by scripts/bench-asr (same code).

export type Verse = { key: string; surah: number; ayah: number; surahName: string; ar: string; uthmani: string; aligned: boolean; tr: Record<string, string> };
/** A piece of the Arabic paragraph: the imam's words as heard, or verified Qur'an text. */
export type Piece = { text: string; quran?: true; key?: string };
/**
 * The previous sentence, for verses split over a pause, and the surahs recited
 * in the last few sentences, so a phrase that occurs in several surahs is read
 * as part of the passage the imam is in.
 */
export type Prior = { ar: string; lang: string; verseKeys: Set<string>; recentSurahs?: Set<string> } | null;
export type Detection =
  | { kind: 'none' }
  /**
   * A verse quoted inside the imam's own sentence: translate the sentence; the
   * verse is listed after the khutbah. `pieces` snaps the quoted part to the
   * verified text when most of the verse was said.
   */
  | { kind: 'quoted'; verses: Verse[]; pieces?: Piece[] }
  /** The sentence is recitation: show the verified text; translate with the verses in `fresh` (not shown before). */
  | { kind: 'recited'; verses: Verse[]; fresh: Verse[]; pieces: Piece[] }
  /** The imam paused inside a verse already shown: show its next words, add no translation. */
  | { kind: 'continues'; verses: Verse[]; pieces: Piece[] }
  /**
   * A verse that began in the previous sentence (which matched nothing alone).
   * Both halves are snapped; a sentence that is mostly the verse shows the
   * verse's translation (once), one that also holds the imam's own words is
   * still translated as a sentence.
   */
  | { kind: 'completes'; verses: Verse[]; pieces: Piece[]; prevPieces: Piece[]; prevMostly: boolean; curMostly: boolean };

// "ال" and the conjunction "و" before it vary most in recognition (same rule as verse-match.ts).
const stem = (w: string) => w.replace(/^و(?=ال)/, '').replace(/^ال/, '');
const tokens = (s: string) => s.split(/\s+/).filter(Boolean);
const stemsOf = (s: string) => tokens(normalizeArabic(s)).map(stem);

/** Share of the heard words that appear in these verses. */
export function heardCoverage(heard: string, verses: { ar: string }[]) {
  const inVerse = new Set(verses.flatMap((v) => stemsOf(v.ar)));
  const words = stemsOf(heard);
  return words.length ? words.filter((w) => inVerse.has(w)).length / words.length : 0;
}

// Khutbah formulas that share words with verses but are not recitation. A run
// of 3+ consecutive formula words is ignored for matching only when it
// contains one of the formula's own words ("anchors"), so a real recitation
// such as 16:98 "فاستعذ بالله من الشيطان الرجيم" or 3:58 still matches.
const FORMULAS: { words: string; anchors: string[] }[] = [
  // Khutbat al-hajah: "من يهده الله فلا مضل له ومن يضلل فلا هادي له" is not 7:186 / 39:23.
  { words: 'من يهده الله فلا مضل له ومن يضلل فلا هادي له', anchors: ['يهده', 'مضل'] },
  { words: 'اعوذ بالله من الشيطان الرجيم', anchors: ['اعوذ'] },
  { words: 'بسم الله الرحمن الرحيم', anchors: ['بسم'] },
  { words: 'الله اكبر الله اكبر لا اله الا الله والله اكبر الله اكبر ولله الحمد', anchors: ['اكبر'] },
  { words: 'بارك الله لي ولكم في القران العظيم ونفعني واياكم بما فيه من الايات والذكر الحكيم', anchors: ['بارك', 'ونفعني', 'فيه'] },
  { words: 'بارك الله لنا ولكم في القران العظيم ونفعنا واياكم بالايات والذكر الحكيم', anchors: ['بارك', 'ونفعنا', 'بالايات'] },
  { words: 'اقول قولي هذا واستغفر الله لي ولكم ولسائر المسلمين فاستغفروه انه هو الغفور الرحيم', anchors: ['قولي', 'فاستغفروه'] },
  { words: 'من يطع الله ورسوله فقد رشد ومن يعصهما فقد غوى', anchors: ['رشد', 'يعصهما', 'غوى'] },
];
const FORMULA_STEMS = FORMULAS.map((f) => ({ words: stemsOf(f.words), anchors: new Set(f.anchors.map((a) => stem(normalizeArabic(a)))) }));

/** For each heard word, whether it belongs to a khutbah formula rather than possible recitation. */
export function formulaMask(heardStems: string[]): boolean[] {
  const mask = heardStems.map(() => false);
  for (const f of FORMULA_STEMS) {
    // Longest common runs ending at (i, j).
    const run = heardStems.map(() => new Array<number>(f.words.length).fill(0));
    for (let i = 0; i < heardStems.length; i++)
      for (let j = 0; j < f.words.length; j++) if (heardStems[i] === f.words[j]) run[i][j] = (i && j ? run[i - 1][j - 1] : 0) + 1;
    for (let i = heardStems.length - 1; i >= 0; i--)
      for (let j = f.words.length - 1; j >= 0; j--) {
        const n = run[i][j];
        // Only maximal runs (not extended further on the right).
        if (n < 3 || (i + 1 < heardStems.length && j + 1 < f.words.length && run[i + 1][j + 1] === n + 1)) continue;
        const span = heardStems.slice(i - n + 1, i + 1);
        if (span.some((w) => f.anchors.has(w))) for (let k = i - n + 1; k <= i; k++) mask[k] = true;
      }
  }
  return mask;
}

/**
 * The heard sentence without khutbah formulas, for matching. The end of the
 * previous sentence is read too, because a pause can split a formula from its
 * anchor ("…فاستغفروه" | "إنه هو الغفور الرحيم").
 */
function withoutFormulas(ar: string, prevAr = '') {
  const before = tokens(normalizeArabic(prevAr)).slice(-8);
  const words = tokens(normalizeArabic(ar));
  const mask = formulaMask([...before, ...words].map(stem)).slice(before.length);
  return words.filter((_, i) => !mask[i]).join(' ');
}

/** Share of the verse's words heard, in order (speech recognition drops more words than it invents). */
function verseCoverage(heard: string, v: { ar: string }) {
  const verse = stemsOf(v.ar);
  return verse.length ? alignWords(stemsOf(heard), verse).length / verse.length : 0;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const ayahMark = (n: number) => `۝${String(n).replace(/\d/g, (d) => AR_DIGITS[+d])}`;

let alignMap: Promise<Record<string, 1>> | null = null;
const aligned = () => (alignMap ??= data.uthmaniAlign().catch(() => ({}) as Record<string, 1>));

async function versesFor(hits: VerseHit[]): Promise<Verse[]> {
  const [index, align] = await Promise.all([data.surahs(), aligned()]);
  return Promise.all(
    hits.map(async (h) => {
      const key = `${h.surah}:${h.ayah}`;
      const t = await verseText(h.surah, h.ayah);
      const uthmani = await data.uthmani(h.surah).then((u) => u[h.ayah - 1] ?? '', () => '');
      return { key, surah: h.surah, ayah: h.ayah, surahName: index[h.surah - 1]?.name ?? '', ar: t.ar, tr: t.tr, uthmani, aligned: !!uthmani && !!align[key] };
    }),
  );
}

/** LCS alignment of heard words to verse words: pairs [heardIndex, verseWordIndex]. */
function alignWords(heard: string[], verse: string[]): [number, number][] {
  const d = Array.from({ length: heard.length + 1 }, () => new Array<number>(verse.length + 1).fill(0));
  for (let i = 1; i <= heard.length; i++)
    for (let j = 1; j <= verse.length; j++) d[i][j] = heard[i - 1] === verse[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]);
  const pairs: [number, number][] = [];
  for (let i = heard.length, j = verse.length; i > 0 && j > 0; ) {
    if (heard[i - 1] === verse[j - 1]) {
      pairs.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (d[i - 1][j] >= d[i][j - 1]) i--;
    else j--;
  }
  return pairs.reverse();
}

/**
 * Words the imam added inside the stretch that matches the verse (a paraphrase, not a quotation):
 * the heard stretch is longer than the verse stretch it lines up with. A misheard word (one heard
 * word in place of one verse word) keeps both the same length, so it still counts as the verse.
 */
function insertions(heardAr: string, v: Verse) {
  const pairs = alignWords(
    tokens(heardAr).map((w) => stem(normalizeArabic(w))),
    tokens(v.ar).map((w) => stem(normalizeArabic(w))),
  );
  if (!pairs.length) return 0;
  const [first, last] = [pairs[0], pairs[pairs.length - 1]];
  return Math.max(0, last[0] - first[0] - (last[1] - first[1]));
}

/**
 * The Arabic paragraph's pieces for a sentence: the imam's own words before
 * and after stay as heard; the recited part is replaced by the verified text
 * (Uthmani when its words line up with what was heard, else the verified Simple
 * text of the same span), each finished ayah closed with its number.
 */
export function piecesFor(heardAr: string, verses: Verse[]): Piece[] {
  const heard = tokens(heardAr);
  const heardStems = heard.map((w) => stem(normalizeArabic(w)));
  const all: { v: Verse; j: number }[] = [];
  verses.forEach((v) => tokens(v.ar).forEach((_, j) => all.push({ v, j })));
  const verseStems = verses.flatMap((v) => tokens(v.ar).map((w) => stem(normalizeArabic(w))));
  const pairs = alignWords(heardStems, verseStems);
  if (!pairs.length) return [{ text: heardAr }];
  const first = pairs[0][0];
  const last = pairs[pairs.length - 1][0];
  const out: Piece[] = [];
  if (first > 0) out.push({ text: heard.slice(0, first).join(' ') });
  for (const v of verses) {
    const hit = pairs.filter(([, g]) => all[g].v === v).map(([, g]) => all[g].j);
    if (!hit.length) continue;
    const simple = tokens(v.ar);
    let lo = Math.min(...hit);
    let hi = Math.max(...hit);
    // Most of the verse heard, or heard from (near) its start to (near) its end: show it whole.
    if (hit.length / simple.length >= 0.7 || (lo <= 1 && hi >= simple.length - 2)) {
      lo = 0;
      hi = simple.length - 1;
    }
    const whole = lo === 0 && hi === simple.length - 1;
    const words = whole && v.uthmani ? tokens(v.uthmani) : (v.aligned ? tokens(v.uthmani) : simple).slice(lo, hi + 1);
    out.push({ text: words.join(' ') + (hi === simple.length - 1 ? ` ${ayahMark(v.ayah)}` : ''), quran: true, key: v.key });
  }
  if (last < heard.length - 1) out.push({ text: heard.slice(last + 1).join(' ') });
  return out;
}

export async function detectVerses(ar: string, prev: Prior): Promise<Detection> {
  const own = withoutFormulas(ar, prev?.ar);
  const prevOwn = prev?.lang === 'ar' ? withoutFormulas(prev.ar) : '';
  let hits = tokens(own).length >= 3 ? await matchVerses(own) : [];
  let found = hits.length ? await versesFor(hits) : [];
  let withPrev = false;
  if (prev?.lang === 'ar' && own) {
    const prevSurahs = new Set([...prev.verseKeys].map((k) => k.split(':')[0]));
    prev.recentSurahs?.forEach((s) => prevSurahs.add(s));
    const inPrevSurah = (h: VerseHit) => prevSurahs.has(String(h.surah));
    // A strong match alone (most of a verse said) stands; context only settles short phrases.
    const strong = found.some((v) => verseCoverage(own, v) >= 0.6);
    // Read together with the previous sentence when nothing matched alone (a pause split a verse),
    // or when the imam is reciting a surah and this short phrase also occurs elsewhere: it belongs to his surah.
    if (!hits.length || (prevSurahs.size > 0 && !hits.some(inPrevSurah) && !strong)) {
      const both = await matchVerses(`${prevOwn} ${own}`);
      const ctx = prevSurahs.size ? both.filter(inPrevSurah) : both;
      if (ctx.length) {
        hits = ctx;
        found = await versesFor(ctx);
        withPrev = true;
      }
    }
  }
  if (!hits.length) return { kind: 'none' };
  // A weak match that explains little of what was heard is not a quotation
  // (e.g. "الحمد لله الذي خلق كل شيء…" is not 6:1).
  const heardText = withPrev ? `${prevOwn} ${own}` : own;
  let verses = found.filter((v) => verseCoverage(heardText, v) >= 0.5 || heardCoverage(heardText, [v]) >= 0.7);
  // How much of THIS sentence is the verse. A match found only with the previous sentence's help,
  // when this sentence's own words are mostly not in the verse, is the imam's own speech after it.
  const ownShare = heardCoverage(own, verses);
  // It continues the verse when this sentence is mostly verse, or carries a good part of it
  // (the rest being, say, a du'a that follows the verse).
  if (withPrev && ownShare < 0.6 && !verses.some((v) => verseCoverage(own, v) >= 0.3)) verses = [];
  if (!verses.length) return { kind: 'none' };
  const fresh = prev ? verses.filter((v) => !prev.verseKeys.has(v.key)) : verses;
  if (!fresh.length && ownShare >= 0.6) return { kind: 'continues', verses, pieces: piecesFor(ar, verses) };
  if (withPrev && prev && prev.verseKeys.size === 0) {
    return { kind: 'completes', verses, pieces: piecesFor(ar, verses), prevPieces: piecesFor(prev.ar, verses), prevMostly: heardCoverage(prevOwn, verses) >= 0.75, curMostly: ownShare >= 0.75 };
  }
  if (ownShare >= 0.75) return { kind: 'recited', verses, fresh, pieces: piecesFor(ar, verses) };
  const quoted = fresh.length ? fresh : verses;
  // Snap the quotation inside the imam's sentence when most of each verse was said, word for word.
  // A paraphrase ("يوم لا ينفع فيه مال" for "يوم لا ينفع مال") stays as he said it: the verse is
  // still shown in the translation and after the khutbah, but his words aren't changed.
  const snap = quoted.filter((v) => verseCoverage(own, v) >= 0.5 && insertions(ar, v) === 0);
  return { kind: 'quoted', verses: quoted, pieces: snap.length ? piecesFor(ar, snap) : undefined };
}
