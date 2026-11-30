// Pre- and post-processing for the CATT-EO Arabic diacritizer (Abjad AI,
// Apache-2.0; single-file ONNX re-export by TigreGotico, catt_eo.int8.onnx).
// Plain TypeScript with no imports: the app (index.ts) and the evaluation
// tool (scripts/diac/eval.mjs, run by Node with type stripping) share it.
//
// Model I/O (read from the ONNX file, matches the reference code):
//   src      int64 [1, L]        letter ids, NO <BOS>/<EOS> (the reference
//                                 tokenizer adds them, then the EO model
//                                 drops them: input_ids[:, 1:-1])
//   src_mask bool  [1, 1, L, L]  all true for a single unpadded sentence
//   output   f32   [1, L, 18]    tag logits per position
// Vocabularies (tashkeel_tokenizer_onnx.py, abjadai/catt): letters are
// Buckwalter characters, tags are 15 tashkeel tags after <PAD>/<BOS>/<EOS>.
// The text is first reduced the way the reference remove_non_arabic() does:
// only the 36 Arabic letters and single spaces reach the model; everything
// else (punctuation, digits, Latin) acts as a word break and is kept in place
// in the output, which is always the input's own letters plus marks.

/** Harakat and other marks that are removed before encoding (and ignored when letters are compared). */
export const MARKS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export const stripMarks = (s: string): string => s.replace(MARKS_RE, '');

/** The model's input vocabulary: <PAD> <BOS> <EOS>, space, 36 Buckwalter letters, <MASK>. */
export const LETTERS: readonly string[] = [
  '<PAD>', '<BOS>', '<EOS>',
  ' ', '$', '&', "'", '*', '<', '>', 'A', 'D', 'E', 'H', 'S', 'T', 'Y', 'Z',
  'b', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'q', 'r', 's', 't',
  'v', 'w', 'x', 'y', 'z', '|', '}',
  '<MASK>',
];

/** The model's output tags (index = logit position). */
export const TAGS: readonly string[] = [
  '<PAD>', '<BOS>', '<EOS>',
  '<NT>', '<SD>', '<SDD>', '<SF>', '<SFF>', '<SK>', '<SKK>', 'F', 'K', 'N', 'a', 'i', 'o', 'u', '~',
];
export const N_TAGS = TAGS.length; // 18

const FATHATAN = '\u064B', DAMMATAN = '\u064C', KASRATAN = '\u064D';
const FATHA = '\u064E', DAMMA = '\u064F', KASRA = '\u0650', SHADDA = '\u0651', SUKUN = '\u0652';

/** Marks written for each tag, in Unicode canonical order (vowel before shadda, as NFC text has it). */
export const TAG_MARKS: readonly string[] = [
  '', '', '',
  '', DAMMA + SHADDA, DAMMATAN + SHADDA, FATHA + SHADDA, FATHATAN + SHADDA, KASRA + SHADDA, KASRATAN + SHADDA,
  FATHATAN, KASRATAN, DAMMATAN, FATHA, KASRA, SUKUN, DAMMA, SHADDA,
];

// Arabic letter -> Buckwalter character (bw2ar.py). ٱ is read as ا (as the
// reference clean_text does); Persian ی/ک, which some keyboards produce, as ي/ك.
const AR2BW: Record<string, string> = {
  'ء': "'", 'آ': '|', 'أ': '>', 'ؤ': '&', 'إ': '<', 'ئ': '}', 'ا': 'A', 'ب': 'b', 'ة': 'p', 'ت': 't',
  'ث': 'v', 'ج': 'j', 'ح': 'H', 'خ': 'x', 'د': 'd', 'ذ': '*', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': '$',
  'ص': 'S', 'ض': 'D', 'ط': 'T', 'ظ': 'Z', 'ع': 'E', 'غ': 'g', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l',
  'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ى': 'Y', 'ي': 'y',
  'ٱ': 'A', 'ی': 'y', 'ک': 'k',
};
const LETTER_ID: Record<string, number> = Object.fromEntries(LETTERS.map((c, i) => [c, i]));
const SPACE_ID = LETTER_ID[' '];

/** True for a character the model reads as a letter. */
export const isModelLetter = (ch: string): boolean => ch in AR2BW;

export type Encoded = {
  /** The input with marks and tatweel removed (NFC): the output is this text plus marks. */
  base: string;
  /** Model input ids (letters and single spaces). */
  ids: number[];
  /** For each id, the index in `base` of its letter (-1 for a space). */
  pos: number[];
};

/** Longest model input per run; longer text is split at word breaks (the model was trained with 1024). */
export const MAX_IDS = 400;

/**
 * Encode text for the model. Returns one chunk per run of at most MAX_IDS
 * ids (split at spaces); all chunks share the same `base`.
 */
export function encode(text: string): Encoded[] {
  const base = stripMarks(text.normalize('NFC'));
  const chunks: Encoded[] = [];
  let ids: number[] = [];
  let pos: number[] = [];
  let lastSpace = -1; // index in ids of the last space
  const flush = (upTo: number) => {
    // ids[0..upTo) become a chunk; the rest (after the space at upTo) starts the next one.
    const a = ids.slice(0, upTo), p = pos.slice(0, upTo);
    while (a.length && a[a.length - 1] === SPACE_ID) { a.pop(); p.pop(); }
    if (a.length) chunks.push({ base, ids: a, pos: p });
    ids = ids.slice(upTo + 1);
    pos = pos.slice(upTo + 1);
    lastSpace = ids.lastIndexOf(SPACE_ID);
  };
  for (let i = 0; i < base.length; i++) {
    const bw = AR2BW[base[i]];
    if (bw) {
      ids.push(LETTER_ID[bw]);
      pos.push(i);
    } else if (ids.length && ids[ids.length - 1] !== SPACE_ID) {
      lastSpace = ids.length;
      ids.push(SPACE_ID);
      pos.push(-1);
    }
    if (ids.length > MAX_IDS) flush(lastSpace > 0 ? lastSpace : ids.length);
  }
  flush(ids.length);
  if (!chunks.length) chunks.push({ base, ids: [], pos: [] });
  return chunks;
}

/** The model's choice per position: best tag and its probability. */
export type Prediction = { tags: number[]; probs: number[] };

/** Best tag for each position from the logits [L, 18] (<PAD>/<BOS>/<EOS> are never chosen), with its softmax probability. */
export function predict(logits: ArrayLike<number>, length: number): Prediction {
  const tags: number[] = [];
  const probs: number[] = [];
  for (let j = 0; j < length; j++) {
    let best = 3;
    let bestV = -Infinity;
    for (let t = 3; t < N_TAGS; t++) {
      const v = logits[j * N_TAGS + t];
      if (v > bestV) { bestV = v; best = t; }
    }
    let sum = 0;
    for (let t = 3; t < N_TAGS; t++) sum += Math.exp(logits[j * N_TAGS + t] - bestV);
    tags.push(best);
    probs.push(1 / sum);
  }
  return { tags, probs };
}

/**
 * Marks for each letter of `base` (index -> marks) from one chunk's tags,
 * with the model's spelling slips fixed the way Arabic orthography allows:
 *  - a bare alif never carries a vowel itself: tanween fath on it moves to
 *    the letter before (مُحَمَّدًا), any other mark on it is dropped; آ (the
 *    madda already says hamza + long a) takes none either;
 *  - إ always has kasra (the model, like its training text, often leaves it out);
 *  - alif maqsura (ى) and ta marbuta (ة) take no sukun or shadda.
 * A letter whose tag has probability below `minProb` is left without marks.
 */
export function marksFor(chunk: Encoded, pred: Prediction, minProb = 0): Map<number, string> {
  const out = new Map<number, string>();
  const { base, ids, pos } = chunk;
  for (let j = 0; j < ids.length; j++) {
    if (ids[j] === SPACE_ID || pos[j] < 0) continue;
    const m = TAG_MARKS[pred.tags[j]];
    const ch = base[pos[j]];
    if (ch === 'إ') {
      out.set(pos[j], m === KASRATAN ? m : KASRA);
      continue;
    }
    if (!m || ch === 'آ' || pred.probs[j] < minProb) continue;
    if (ch === 'ا' || ch === 'ٱ') {
      if (m === FATHATAN && j > 0 && ids[j - 1] !== SPACE_ID && pos[j - 1] >= 0) {
        const prev = out.get(pos[j - 1]) ?? '';
        if (!/[\u064B-\u064D]/.test(prev)) out.set(pos[j - 1], prev.replace(/[\u064E\u064F\u0650\u0652]/g, '') + FATHATAN);
      }
      continue;
    }
    if ((ch === 'ى' || ch === 'ة') && (m === SUKUN || m === SHADDA)) continue;
    out.set(pos[j], m);
  }
  return out;
}

const AR_LETTER = /[ء-يٱ]/;

/** Index runs of Arabic letters in `base` (the words). */
function wordsOf(base: string): number[][] {
  const words: number[][] = [];
  let cur: number[] | null = null;
  for (let i = 0; i < base.length; i++) {
    if (AR_LETTER.test(base[i])) {
      if (!cur) words.push((cur = []));
      cur.push(i);
    } else cur = null;
  }
  return words;
}

/**
 * Two sukuns may not meet across words: a word ending in sukun before the
 * article's hamzat al-wasl (ال…) takes a helping vowel, as written in any
 * vowelled text: مِنَ الْ… (fatha), عَلَيْكُمُ / رَحِمَكُمُ الْ… (damma after the
 * plural pronoun -كم -هم -تم), kasra otherwise (عَنِ الْ…، لَمِ، أَوِ).
 * Words such as الا / الى / الم (possibly إلا، إلى، ألم) do not count as ال….
 */
function helpingVowels(base: string, marks: Map<number, string>): void {
  const words = wordsOf(base);
  for (let k = 0; k + 1 < words.length; k++) {
    const w = words[k], nx = words[k + 1];
    // Only a space between the words (punctuation is a pause).
    if (base.slice(w[w.length - 1] + 1, nx[0]).trim() !== '') continue;
    if (nx.length < 4 || base[nx[0]] !== 'ا' || base[nx[1]] !== 'ل') continue;
    const last = w[w.length - 1];
    if (marks.get(last) !== SUKUN) continue;
    const ch = base[last];
    const before = w.length > 1 ? marks.get(w[w.length - 2]) ?? '' : '';
    if (ch === 'ا' || ch === 'ى' || (ch === 'و' && before === DAMMA) || (ch === 'ي' && before === KASRA)) continue;
    const letters = w.map((i) => base[i]).join('');
    let v = KASRA;
    if (letters === 'من' || letters === 'ومن' || letters === 'فمن') v = marks.get(w[w.length - 2]) === KASRA ? FATHA : KASRA;
    else if (ch === 'م' && w.length >= 2 && 'كهت'.includes(base[w[w.length - 2]]) && /[\u064F\u0650]/.test(before)) v = DAMMA;
    marks.set(last, v);
  }
}

/** Write the marks into `base`: each letter is followed by its marks, in canonical order. */
export function applyMarks(base: string, marks: Map<number, string>): string {
  let s = '';
  for (let i = 0; i < base.length; i++) {
    s += base[i];
    const m = marks.get(i);
    if (m) s += m.includes(SHADDA) ? m.replace(SHADDA, '') + SHADDA : m;
  }
  return s;
}

const DEFINITE = /^([وفبك]?ال|[وف]?لل)/;

/**
 * A speech recogniser writes ta marbuta as ه. A word the lexicon does not
 * know whose final ه follows a fatha is read as ة when the vowels say so:
 * the word has the article (a pronoun ه never follows ال…: الْمَذْكُورَه →
 * الْمَذْكُورَة) or its ه took tanween (a pronoun never does: حَقِيقَهٌ → حَقِيقَةٌ).
 * Words with a real ه in that position (اللَّه، إِلَهٌ، سَفَهٌ) are in lex.h.
 * Returns `base` with those letters changed (same length).
 */
function taMarbuta(base: string, marks: Map<number, string>, lex: Lexicon): string {
  const chars = base.split('');
  for (const w of wordsOf(base)) {
    const last = w[w.length - 1];
    if (w.length < 3 || base[last] !== 'ه') continue;
    const before = marks.get(w[w.length - 2]) ?? '';
    if (!before.includes(FATHA) || base[w[w.length - 2]] === 'ا') continue;
    const word = w.map((i) => base[i]).join('');
    const key = foldKey(word);
    if (lex.h.includes(key) || lex.w[key]) continue;
    const tanween = /[\u064B-\u064D]/.test(marks.get(last) ?? '');
    if (tanween || DEFINITE.test(word)) chars[last] = 'ة';
  }
  return chars.join('');
}

/** Decoding options: `minProb` leaves letters the model is unsure of unmarked; `lex` enables the ta marbuta repair. */
export type DecodeOptions = { minProb?: number; lex?: Lexicon | null };

/** Decode all chunks' predictions into the vowelled text (the chunks' `base` plus marks). */
export function decode(chunks: Encoded[], preds: Prediction[], opts: DecodeOptions = {}): string {
  const all = new Map<number, string>();
  chunks.forEach((c, k) => marksFor(c, preds[k], opts.minProb ?? 0).forEach((m, i) => all.set(i, m)));
  let base = chunks[0]?.base ?? '';
  helpingVowels(base, all);
  if (opts.lex) base = taMarbuta(base, all, opts.lex);
  return applyMarks(base, all);
}

// ---- spelling restoration (speech-recogniser text) ----------------------------

/** Spelling-restoration lexicon (built by scripts/diac/build-lexicon.mjs). */
export type Lexicon = {
  v: number;
  /** folded word -> usual spelling */
  w: Record<string, string>;
  /** "previous key|key" -> [spelling after that word, how often (%)] */
  b: Record<string, [string, number]>;
  /** "key|next key" -> [spelling before that word, how often (%)] */
  n: Record<string, [string, number]>;
  /** words whose final ه follows a fatha yet is a real ه (اللَّه، إِلَهٌ): never read as ة */
  h: string[];
};

/** Lexicon key: أ إ آ ٱ → ا and a final ة → ه, as a speech recogniser writes them. */
export const foldKey = (w: string): string => w.replace(/[أإآٱ]/g, 'ا').replace(/ة$/, 'ه');

/**
 * Restore hamza, madda and ta marbuta that a speech recogniser leaves out
 * (اشهد ان → أشهد أن, الصلاه → الصلاة), word by word from the lexicon and its
 * neighbours. Only a bare ا, a final ه and a final ي can change, each into one
 * letter, so the text keeps its length and every other letter.
 */
export function restoreSpelling(text: string, lex: Lexicon): string {
  const base = stripMarks(text.normalize('NFC'));
  const words = wordsOf(base);
  const keys = words.map((w) => foldKey(w.map((i) => base[i]).join('')));
  const chars = base.split('');
  words.forEach((w, k) => {
    const joined = (a: number, b: number) => base.slice(words[a][words[a].length - 1] + 1, words[b][0]).trim() === '';
    const before = k > 0 && joined(k - 1, k) ? lex.b[`${keys[k - 1]}|${keys[k]}`] : undefined;
    const after = k + 1 < words.length && joined(k, k + 1) ? lex.n[`${keys[k]}|${keys[k + 1]}`] : undefined;
    const ctx = before && after ? (after[1] > before[1] ? after : before) : before ?? after;
    const target = ctx ? ctx[0] : lex.w[keys[k]];
    if (!target || target.length !== w.length) return;
    w.forEach((i, p) => {
      const x = base[i], y = target[p];
      if (x === y) return;
      const last = p === w.length - 1;
      if ((x === 'ا' && 'أإآ'.includes(y)) || (last && x === 'ه' && y === 'ة') || (last && x === 'ي' && y === 'ى')) chars[i] = y;
    });
  });
  return chars.join('');
}
