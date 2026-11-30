// Spelling-restoration lexicon for speech-recogniser Arabic. Chrome writes
// أ/إ/آ as a bare ا and ة as ه; the diacritizer was trained on properly
// spelled text, and a bare alif hides the hamza's vowel. The lexicon maps a
// folded word to its usual spelling, learnt from the vowelled Qur'an (Simple)
// and hadith text the app already ships (app/public/data).
//
// Format { v, w: { key: word }, b: { "prev key|key": [word, share%] }, n: { "key|next key": [word, share%] } }
// keys are folded (أإآٱ → ا, final ة → ه; ي/ى kept apart, since Chrome keeps ى).
// w holds only words whose usual spelling differs from the key. b/n hold the
// spelling next to a given neighbour, for words spelt more than one way
// (ان: أن after أشهد, إن before الله); the more certain neighbour wins.
// h lists words whose final ه follows a fatha and yet is a real ه, with the
// article or with tanween (اللَّه، الْإِلَه، إِلَهٌ): the decoder never reads them as ة.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { foldKey, stripMarks } from '../../app/src/lib/tashkeel/encode.ts';

const WORD = /[ء-يٱ]+/g;

/** All vowelled texts the app ships: Qur'an Simple ayat and hadith (Arabic). */
export function corpus(root) {
  const texts = [];
  const q = join(root, 'app/public/data/quran');
  for (let n = 1; n <= 114; n++) {
    const j = JSON.parse(readFileSync(join(q, `${n}.json`), 'utf8'));
    const k = j.fields.indexOf('ar');
    for (const v of j.verses) texts.push(v[k]);
  }
  const h = join(root, 'app/public/data/hadith');
  for (const book of readdirSync(h)) {
    if (book.endsWith('.json')) continue;
    for (const f of readdirSync(join(h, book))) {
      for (const x of JSON.parse(readFileSync(join(h, book, f), 'utf8'))) if (x.ar) texts.push(x.ar);
    }
  }
  return texts;
}

const bump = (m, key, word) => {
  let c = m.get(key);
  if (!c) m.set(key, (c = new Map()));
  c.set(word, (c.get(word) ?? 0) + 1);
};
const best = (c) => {
  let w = null, n = 0, total = 0;
  for (const [k, v] of c) { total += v; if (v > n) { n = v; w = k; } }
  return { w, n, total, share: n / total };
};

export function buildLexicon(texts, { minCount = 2, minShare = 0.6 } = {}) {
  const uni = new Map(), prev = new Map(), next = new Map();
  const h = new Set();
  const DEFINITE = /^([وفبك]?ال|[وف]?لل)/;
  for (const t of texts) {
    // Real ه after a fatha, read from the vowelled text.
    for (const tok of t.normalize('NFC').split(/[^ء-\u0652\u0670ٱ]+/)) {
      const letters = [...tok.matchAll(/([ء-يٱ])([\u064B-\u0652\u0670]*)/g)];
      const n = letters.length;
      if (n < 3 || letters[n - 1][1] !== 'ه' || letters[n - 2][1] === 'ا' || !letters[n - 2][2].includes('\u064E')) continue;
      const word = letters.map((m) => m[1]).join('').replace(/ٱ/g, 'ا');
      if (DEFINITE.test(word) || /[\u064B-\u064D]/.test(letters[n - 1][2])) h.add(foldKey(word));
    }
    // Sentences: punctuation breaks the context.
    for (const part of stripMarks(t.normalize('NFC')).split(/[.،,؛;:!؟?"«»()\[\]{}\-–]+/)) {
      const words = (part.match(WORD) ?? []).map((w) => w.replace(/ٱ/g, 'ا'));
      const keys = words.map(foldKey);
      words.forEach((w, i) => {
        bump(uni, keys[i], w);
        if (i > 0) bump(prev, `${keys[i - 1]}|${keys[i]}`, w);
        if (i + 1 < words.length) bump(next, `${keys[i]}|${keys[i + 1]}`, w);
      });
    }
  }
  const w = {}, b = {}, n = {};
  const ambiguous = new Set();
  for (const [k, c] of uni) {
    const x = best(c);
    if (x.w !== k && x.n >= minCount && x.share >= minShare) w[k] = x.w;
    if (x.share < 0.95 && x.total >= minCount) ambiguous.add(k);
  }
  // Final ي that the corpus never writes with ي but often with ى (تعالي → تعالى).
  for (const [k, c] of uni) {
    if (!k.endsWith('ى')) continue;
    const y = k.slice(0, -1) + 'ي';
    const x = best(c);
    if (!uni.has(y) && x.n >= 3) w[y] = x.w;
  }
  for (const [m, out] of [[prev, b], [next, n]]) {
    for (const [k, c] of m) {
      const key = m === prev ? k.split('|')[1] : k.split('|')[0];
      const x = best(c);
      const usual = w[key] ?? key;
      if (x.n < minCount || x.share < minShare) continue;
      if (x.w !== usual || ambiguous.has(key)) out[k] = [x.w, Math.round(100 * x.share)];
    }
  }
  return { v: 1, w, b, n, h: [...h].sort() };
}
