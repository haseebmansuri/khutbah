// Few-shot examples for the translator: the verified translations (Qur'an, hadith, phrasebook)
// that share the most words with the sentence being translated (IDF-weighted word overlap).
// For a fair test, nothing from the test split is ever used, and neither is any text that is
// nearly the same as the sentence itself (a repeated verse would hand the model the answer).
// In the app, such a near-copy is a real win (the imam quoting a known hadith), so the
// benchmark understates this method slightly.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clean, DATA, HERE, matchKey, read, words } from './common.mjs';

const MAX_WORDS = 40;
const testIds = new Set(JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8')).filter((it) => it.split === 'test').map((it) => it.id));
let pools = null;

function build() {
  const pools = { en: [], ur: [], hi: [], 'ur-Latn': [] };
  const push = (lang, id, ar, tr) => {
    if (testIds.has(id) || !tr) return;
    const key = matchKey(ar);
    const n = words(key);
    if (n < 3 || n > MAX_WORDS) return;
    pools[lang].push({ id, ar: key, tr: clean(tr), set: new Set(key.split(' ')) });
  };
  for (let s = 1; s <= 114; s++) {
    const q = read(`quran/${s}.json`);
    const at = Object.fromEntries(q.fields.map((k, i) => [k, i]));
    q.verses.forEach((v, i) => {
      for (const l of ['en', 'ur', 'hi']) push(l, `q${s}:${i + 1}`, v[at.ar], v[at[l]]);
    });
  }
  for (const book of ['nawawi', 'qudsi', 'dehlawi', 'bukhari', 'muslim']) {
    for (const f of readdirSync(join(DATA, 'hadith', book))) {
      for (const h of read(`hadith/${book}/${f}`)) {
        // Bukhari and Muslim's English leaves out the chain of narrators, so only their Urdu is used.
        if (['nawawi', 'qudsi', 'dehlawi'].includes(book)) push('en', `${book}-${h.n}`, h.ar, h.en);
        if (h.ur) push('ur', `${book}-${h.n}`, h.ar, h.ur);
      }
    }
  }
  // Real khutbah prose with its official translation (UAE Awqaf, scripts/data-collect/uae-pairs.mjs).
  if (process.env.UAE_PAIRS)
    readFileSync(process.env.UAE_PAIRS, 'utf8').split('\n').filter(Boolean).forEach((l, i) => {
      const p = JSON.parse(l);
      for (const lang of ['en', 'ur']) if (p[lang]) push(lang, `uae-${p.date}-${i}`, p.ar, p[lang]);
    });
  const items = JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8'));
  for (const it of items) if (it.domain === 'formula') for (const [l, tr] of Object.entries(it.refs)) push(l, it.id, it.ar, tr);
  // Document frequency per language, for IDF weights.
  for (const pool of Object.values(pools)) {
    const df = new Map();
    for (const e of pool) for (const w of e.set) df.set(w, (df.get(w) ?? 0) + 1);
    pool.idf = (w) => Math.log((pool.length + 1) / ((df.get(w) ?? 0) + 1));
  }
  return pools;
}

/**
 * The same n examples for every sentence in `lang` (from the dev split: short formulas and one
 * hadith). Because they never change, the server can reuse its cached work for this prompt
 * start, so they cost almost nothing per sentence, unlike retrieved examples.
 */
export function staticExamples(lang, n) {
  const dev = JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8')).filter((it) => it.split === 'dev' && it.refs[lang]);
  const short = (it) => words(it.ar) <= 25;
  const formulas = dev.filter((it) => it.domain === 'formula' && words(it.ar) >= 4);
  const prose = dev.filter((it) => it.domain === 'hadith' && short(it));
  const pick = [...formulas.slice(0, n - (prose.length ? 1 : 0)), ...prose.slice(0, 1)].slice(0, n);
  return pick.map((it) => ({ ar: it.ar, tr: it.refs[lang] }));
}

/** Up to k examples [{ar, tr}] for the sentence `it` into `lang`, most similar first. */
export function examplesFor(it, lang, k) {
  pools ??= build();
  const pool = pools[lang];
  const q = new Set(matchKey(it.ar).split(' '));
  const qWeight = [...q].reduce((a, w) => a + pool.idf(w), 0) || 1;
  const scored = [];
  for (const e of pool) {
    if (e.id === it.id) continue;
    let common = 0;
    let shared = 0;
    for (const w of e.set) if (q.has(w)) (common += pool.idf(w), shared++);
    if (!shared) continue;
    // A near-copy of the sentence would give the answer away.
    if (shared / Math.max(q.size, e.set.size) >= 0.7) continue;
    scored.push({ e, s: common / Math.sqrt(qWeight * [...e.set].reduce((a, w) => a + pool.idf(w), 0)) });
  }
  scored.sort((a, b) => b.s - a.s);
  // Most similar last, nearest to the sentence in the prompt.
  return scored.slice(0, k).reverse().map(({ e }) => ({ ar: e.ar, tr: e.tr }));
}
