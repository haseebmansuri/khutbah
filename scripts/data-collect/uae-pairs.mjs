// Sentence pairs from the UAE Awqaf khutbahs (Arabic with its official English and Urdu).
// 1. Repairs the Arabic PDF text: the PDF font maps some letters to harakat (في -> ِف, لا -> َل,
//    ح/خ/ج -> sukun); each damaged word becomes the spelling the khutbah corpus uses most.
// 2. Splits both sides into sentences and aligns them: each Arabic sentence is machine-translated
//    (free translator) and matched to the official sentence it resembles most, in order (bleualign).
//   node --max-old-space-size=7000 uae-pairs.mjs   -> data/uae/pairs.jsonl { date, ar, en?, ur? }
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { freeTranslate } from '../../app/server/free-translate.mjs';
import { normalizeArabic } from '../../app/server/arabic.mjs';
import { khutbahTexts } from './lm-correct.mjs';
import { DATA } from './polite.mjs';

const DIR = join(DATA, 'uae');
const MARK = /[ً-ْ]/;
// What each mark may stand for in these PDFs ('' = a real harakah, dropped).
const OPTIONS = { 'َ': ['ا', 'ى', 'لا', 'م', ''], 'ِ': ['ي', 'ى', ''], 'ْ': ['ح', 'خ', 'ج', 'أ', ''], 'ُ': ['ح', 'م', 'ج', 'خ', ''], 'ّ': ['', 'ي'] };

async function vocabulary() {
  const counts = new Map();
  for (const t of await khutbahTexts())
    for (const w of t.replace(/[ً-ٰٟـ]/g, '').split(/[^ء-ي]+/)) if (w) counts.set(w, (counts.get(w) ?? 0) + 1);
  return counts;
}

function repairWord(word, vocab) {
  if (!MARK.test(word)) return word;
  let variants = [''];
  for (const ch of word) {
    const opts = OPTIONS[ch] ?? (MARK.test(ch) ? [''] : [ch]);
    variants = variants.flatMap((v) => opts.map((o) => v + o));
    if (variants.length > 4000) break;
  }
  let best = word.replace(/[ً-ْ]/g, ''), n = vocab.get(best) ?? 0;
  for (const v of variants) {
    const c = vocab.get(v) ?? 0;
    if (c > n) [best, n] = [v, c];
  }
  return best;
}

export function cleanArabic(text, vocab) {
  return text
    .replace(/[‪-‮‎‏]/g, '')
    .replace(/ـ/g, '')
    .split(/(\s+)/)
    .map((w) => {
      const m = /^([^ء-ْ]*)([ء-ْ]+)([^ء-ْ]*)$/.exec(w);
      return m ? m[1] + repairWord(m[2], vocab) + m[3] : w;
    })
    .join('');
}

// Header lines on every page (state, date, ministry) and footnote markers.
const BOILER = /(دولة الإمارات|الهيئة العامة|الجمعة:|الموافق:|United Arab Emirates|General Authority|Awqaf|^\s*\d+\s*$|Friday|متحدہ عرب|جنرل اتھارٹی)/;
export function sentences(text) {
  return text
    .split(/\n\s*\n|(?<=[.!?؟۔])\s+|\n(?=[A-Zء-ي؀-ۿ])/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 12 && !BOILER.test(s));
}

/** chrF-like similarity of two English strings (character 3-grams, F1). */
function sim(a, b) {
  const grams = (s) => {
    const t = s.toLowerCase().replace(/[^a-z؀-ۿ ]/g, '');
    const m = new Map();
    for (let i = 0; i + 3 <= t.length; i++) m.set(t.slice(i, i + 3), (m.get(t.slice(i, i + 3)) ?? 0) + 1);
    return m;
  };
  const A = grams(a), B = grams(b);
  let common = 0, na = 0, nb = 0;
  for (const [g, n] of A) (na += n, (common += Math.min(n, B.get(g) ?? 0)));
  for (const n of B.values()) nb += n;
  return na && nb ? (2 * common) / (na + nb) : 0;
}

/** Monotonic alignment (dynamic programming) of machine translations to official sentences; 1-1 and 1-2 links. */
function align(mt, off) {
  const n = mt.length, m = off.length;
  const S = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(-1e9));
  const back = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  S[0][0] = 0;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      if (S[i][j] < -1e8) continue;
      const step = (ni, nj, s, link) => {
        if (ni <= n && nj <= m && S[i][j] + s > S[ni][nj]) (S[ni][nj] = S[i][j] + s), (back[ni][nj] = [i, j, link]);
      };
      step(i + 1, j, 0, null);
      step(i, j + 1, 0, null);
      if (i < n && j < m) step(i + 1, j + 1, sim(mt[i], off[j]) - 0.15, [i, [j]]);
      if (i < n && j + 1 < m) step(i + 1, j + 2, sim(mt[i], off[j] + ' ' + off[j + 1]) - 0.2, [i, [j, j + 1]]);
    }
  const links = [];
  let i = n, j = m;
  while (back[i][j]) {
    const [pi, pj, link] = back[i][j];
    if (link) links.push(link);
    [i, j] = [pi, pj];
  }
  return links.reverse();
}

const vocab = await vocabulary();
console.log(`vocabulary: ${vocab.size} words`);
const out = [];
const dates = readdirSync(DIR).filter((f) => f.endsWith('.ar.txt')).map((f) => f.slice(0, 10));
for (const date of dates) {
  const ar = sentences(cleanArabic(readFileSync(join(DIR, `${date}.ar.txt`), 'utf8'), vocab));
  const rows = ar.map((a) => ({ date, ar: a }));
  for (const lang of ['en', 'ur']) {
    const f = join(DIR, `${date}.${lang}.txt`);
    if (!existsSync(f)) continue;
    const off = sentences(readFileSync(f, 'utf8').replace(/[‪-‮]/g, ''));
    // Many Urdu PDFs lose the spaces between words; such text would teach the model to run words together.
    const tokens = off.join(' ').split(/\s+/);
    if (tokens.join('').length / Math.max(1, tokens.length) > 7) continue;
    const mt = [];
    for (const a of ar) mt.push((await freeTranslate(a, lang)) ?? '');
    for (const [i, js] of align(mt, off)) {
      const text = js.map((j) => off[j]).join(' ');
      if (sim(mt[i], text) >= 0.35) rows[i][lang] = text;
    }
  }
  out.push(...rows.filter((r) => r.en || r.ur));
  console.log(`${date}: ${ar.length} Arabic sentences, ${rows.filter((r) => r.en).length} with English, ${rows.filter((r) => r.ur).length} with Urdu`);
}
writeFileSync(join(DIR, 'pairs.jsonl'), out.map((r) => JSON.stringify(r)).join('\n') + '\n');
console.log(`pairs: ${out.length}`);
void normalizeArabic;
