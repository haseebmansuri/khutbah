// Research: can a word language model built from thousands of written khutbahs fix the words
// Chrome mishears? Builds unigram/bigram/trigram counts from the collected khutbahs, proposes a
// replacement for a heard word only when a corpus word within a small spelling distance fits the
// neighbours far better, and scores Chrome's transcripts against Whisper's before and after.
//   node lm-correct.mjs [threshold=6]      prints every change with Whisper's word at that spot
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { normalizeArabic } from '../../app/server/arabic.mjs';
import { DATA } from './polite.mjs';

const BENCH = join(DATA, '..', '..', 'bench-asr', 'out');
const T = Number(process.argv[2] ?? 6);

/** Every collected khutbah text: khutabaa.com and the khutbahs among the Alukah articles. */
export async function khutbahTexts() {
  // Read line by line: the Alukah file (900 MB) is larger than one JavaScript string can hold.
  const lines = async (f, keep) => {
    const out = [];
    if (!existsSync(join(DATA, f))) return out;
    for await (const l of createInterface({ input: createReadStream(join(DATA, f), 'utf8'), crlfDelay: Infinity })) {
      if (!l) continue;
      const a = JSON.parse(l);
      if (keep(a)) out.push(a.text);
    }
    return out;
  };
  return [...(await lines('khutabaa/khutbahs.jsonl', () => true)), ...(await lines('alukah/articles.jsonl', (a) => a.khutbah))];
}

// ---- the language model ----
export function buildLM(texts) {
  const uni = new Map(), bi = new Map(), tri = new Map();
  let total = 0;
  const inc = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const text of texts)
    for (const sentence of text.split(/[.!؟?\n:؛]+/)) {
      const w = normalizeArabic(sentence).split(' ').filter(Boolean);
      for (let i = 0; i < w.length; i++) {
        inc(uni, w[i]);
        total++;
        if (i >= 1) inc(bi, w[i - 1] + ' ' + w[i]);
        if (i >= 2) inc(tri, w[i - 2] + ' ' + w[i - 1] + ' ' + w[i]);
      }
    }
  return { uni, bi, tri, total };
}

/** Stupid-backoff log score of word c after a, b (either may be null). */
function score(lm, a, b, c) {
  if (a && b) {
    const t = lm.tri.get(`${a} ${b} ${c}`);
    if (t) return Math.log(t / (lm.bi.get(`${a} ${b}`) ?? 1));
  }
  if (b) {
    const t = lm.bi.get(`${b} ${c}`);
    if (t) return Math.log(0.4) + Math.log(t / (lm.uni.get(b) ?? 1));
  }
  return Math.log(0.16) + Math.log(((lm.uni.get(c) ?? 0) + 0.1) / lm.total);
}

/** Context score of word c at position i in w: how well it follows its left words and leads into the right ones. */
function fit(lm, w, i, c) {
  const a = w[i - 2] ?? null, b = w[i - 1] ?? null, d = w[i + 1], e = w[i + 2];
  let s = score(lm, a, b, c);
  if (d) s += score(lm, b, c, d);
  if (e) s += score(lm, c, d, e);
  return s;
}

function edits(word, max) {
  // Deletion neighbourhood (SymSpell): a word and every string made by deleting up to `max` letters.
  let level = new Set([word]);
  const all = new Set([word]);
  for (let k = 0; k < max; k++) {
    const next = new Set();
    for (const x of level) for (let i = 0; i < x.length; i++) next.add(x.slice(0, i) + x.slice(i + 1));
    next.forEach((x) => all.add(x));
    level = next;
  }
  return all;
}

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export function makeCorrector(lm, { minCount = 5, threshold = T, rareBelow = Number(process.env.RARE_BELOW ?? 2) } = {}) {
  const index = new Map();
  for (const [word, n] of lm.uni) {
    if (n < minCount || word.length < 3) continue;
    for (const del of edits(word, word.length <= 4 ? 1 : 2)) {
      if (!index.has(del)) index.set(del, []);
      index.get(del).push(word);
    }
  }
  return (sentence) => {
    const w = normalizeArabic(sentence).split(' ').filter(Boolean);
    const changes = [];
    for (let i = 0; i < w.length; i++) {
      const heard = w[i];
      if (heard.length < 3) continue;
      // Only a word the khutbahs almost never use is a suspect: a real word is left alone.
      if ((lm.uni.get(heard) ?? 0) >= rareBelow) continue;
      const max = heard.length <= 4 ? 1 : 2;
      const cands = new Set();
      for (const del of edits(heard, max)) for (const c of index.get(del) ?? []) if (c !== heard && lev(c, heard) <= max) cands.add(c);
      if (!cands.size) continue;
      const base = fit(lm, w, i, heard);
      let best = null;
      for (const c of cands) {
        const s = fit(lm, w, i, c);
        if (!best || s > best.s) best = { c, s };
      }
      if (best && best.s - base >= threshold) {
        changes.push({ i, from: heard, to: best.c, gain: +(best.s - base).toFixed(1) });
        w[i] = best.c;
      }
    }
    return { words: w, changes };
  };
}

// ---- evaluation against Whisper ----
function align(ref, hyp) {
  // Levenshtein alignment; returns the ref word aligned to each hyp position (or null), and the edit count.
  const n = ref.length, m = hyp.length;
  const d = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
  const at = new Array(m).fill(null);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1)) at[--j] = ref[--i];
    else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return { at, edits: d[n][m] };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const texts = await khutbahTexts();
  const lm = buildLM(texts);
  console.log(`corpus: ${texts.length} khutbahs, ${lm.total} words, ${lm.uni.size} distinct`);
  const correct = makeCorrector(lm);
  let before = 0, after = 0, refWords = 0, right = 0, wrong = 0;
  for (const id of ['juma', 'eid', 'emotional']) {
    const chrome = JSON.parse(readFileSync(join(BENCH, `chrome.${id}.json`), 'utf8')).events.filter((e) => e.type === 'line').map((e) => e.text);
    const whisper = normalizeArabic(JSON.parse(readFileSync(join(BENCH, `whisper.${id}.json`), 'utf8')).segments.map((s) => s.text).join(' ')).split(' ').filter(Boolean);
    const heard = chrome.flatMap((l) => normalizeArabic(l).split(' ').filter(Boolean));
    const fixedLines = chrome.map((l) => correct(l));
    const fixed = fixedLines.flatMap((r) => r.words);
    const a = align(whisper, heard), b = align(whisper, fixed);
    before += a.edits;
    after += b.edits;
    refWords += whisper.length;
    let offset = 0;
    for (const r of fixedLines) {
      for (const c of r.changes) {
        const w = b.at[offset + c.i];
        const ok = w === c.to;
        if (ok) right++;
        else if (a.at[offset + c.i] === c.from) wrong++;
        console.log(`${id}: ${c.from} -> ${c.to} (gain ${c.gain}) whisper: ${w ?? '—'} ${ok ? 'AGREES' : a.at[offset + c.i] === c.from ? 'WORSE' : ''}`);
      }
      offset += r.words.length;
    }
  }
  console.log(`\nWER vs Whisper: before ${(before / refWords).toFixed(4)}, after ${(after / refWords).toFixed(4)}; changes agreeing with Whisper ${right}, breaking a word Whisper agreed with ${wrong}`);
}
