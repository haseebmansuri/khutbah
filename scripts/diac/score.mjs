// Scoring for diacritized Arabic against a vowelled gold text.
//
// Both texts are read as words (runs of Arabic letters with their marks).
// For every Arabic letter the set of harakat attached to it is compared
// (fatha, damma, kasra, sukun, shadda, the three tanween; order ignored).
// Dagger alif, Qur'anic pause marks and tatweel are not compared: the model
// cannot write them. Letters themselves are compared position by position,
// so the hypothesis must have the same letter count per word (letters may
// differ only by the folding the input went through: أ vs ا etc.).
//
// DER   = letters whose marks differ / letters (letters with no mark in the
//         gold count too: an extra mark is an error).
// noCE  = the same without each word's case-ending letter: its last letter,
//         and the one before it when the word ends in ا (tanween -an, plural -uu).
// WER   = words with any letter's marks different / words.
// wrongShown = words where some letter shows a mark that is not the gold's
//         (a letter left bare is not counted: with a confidence threshold the
//         decoder leaves unsure letters unmarked); bare = letters left without
//         the mark the gold has.

const LETTER = /[ء-غف-يٱ]/;
const HARAKA = /[\u064B-\u0652]/;
const IGNORED = /[\u0610-\u061A\u0653-\u065F\u0670\u06D6-\u06ED\u0640]/;

/** Words of `s` as arrays of { ch, marks } (marks sorted). */
export function parseWords(s) {
  const words = [];
  let cur = null;
  for (const ch of s.normalize('NFC')) {
    if (LETTER.test(ch)) {
      if (!cur) { cur = []; words.push(cur); }
      cur.push({ ch, marks: '' });
    } else if (HARAKA.test(ch)) {
      if (cur && cur.length) cur[cur.length - 1].marks += ch;
    } else if (IGNORED.test(ch)) {
      // not compared
    } else {
      cur = null;
    }
  }
  for (const w of words) for (const l of w) l.marks = [...new Set(l.marks)].sort().join('');
  return words;
}

// Marks in Buckwalter notation for the confusion list (F N K tanween, a u i vowels, ~ shadda, o sukun, - none).
const BW = { '\u064B': 'F', '\u064C': 'N', '\u064D': 'K', '\u064E': 'a', '\u064F': 'u', '\u0650': 'i', '\u0651': '~', '\u0652': 'o' };
const bw = (m) => (m ? [...m].map((c) => BW[c]).join('') : '-');

const ceIndexes = (w) => {
  const n = w.length;
  const s = new Set([n - 1]);
  if (n >= 2 && w[n - 1].ch === 'ا') s.add(n - 2);
  return s;
};

export function newTotals() {
  return { sentences: 0, misaligned: 0, letters: 0, letterErr: 0, lettersNoCE: 0, letterErrNoCE: 0, words: 0, wordErr: 0, wordErrNoCE: 0, wordWrongShown: 0, bare: 0, confusions: new Map() };
}

/**
 * Add one sentence to the totals. Returns null if the letters could not be
 * aligned (different word or letter counts), else this sentence's error words.
 */
export function scoreSentence(gold, hyp, t) {
  t.sentences++;
  const g = parseWords(gold);
  const h = parseWords(hyp);
  if (g.length !== h.length || g.some((w, i) => w.length !== h[i].length)) {
    t.misaligned++;
    return null;
  }
  const errs = [];
  g.forEach((gw, i) => {
    const hw = h[i];
    const ce = ceIndexes(gw);
    let bad = false, badNoCE = false, wrongShown = false;
    gw.forEach((gl, k) => {
      const wrong = gl.marks !== hw[k].marks;
      if (wrong && hw[k].marks) wrongShown = true;
      if (wrong && !hw[k].marks) t.bare++;
      t.letters++;
      if (wrong) t.letterErr++;
      if (!ce.has(k)) {
        t.lettersNoCE++;
        if (wrong) t.letterErrNoCE++;
      }
      if (wrong) {
        bad = true;
        if (!ce.has(k)) badNoCE = true;
        const key = `${bw(gl.marks)}→${bw(hw[k].marks)}`;
        t.confusions.set(key, (t.confusions.get(key) ?? 0) + 1);
      }
    });
    t.words++;
    if (bad) { t.wordErr++; errs.push(i); }
    if (badNoCE) t.wordErrNoCE++;
    if (wrongShown) t.wordWrongShown++;
  });
  return errs;
}

export function summary(t) {
  const pct = (a, b) => (b ? (100 * a) / b : NaN);
  return {
    sentences: t.sentences,
    misaligned: t.misaligned,
    letters: t.letters,
    words: t.words,
    DER: pct(t.letterErr, t.letters),
    DER_noCE: pct(t.letterErrNoCE, t.lettersNoCE),
    WER: pct(t.wordErr, t.words),
    WER_noCE: pct(t.wordErrNoCE, t.words),
    wrongShownWords: pct(t.wordWrongShown, t.words),
    rightWords: 100 - pct(t.wordErr, t.words),
    bareLetters: pct(t.bare, t.letters),
    topConfusions: [...t.confusions].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`),
  };
}
