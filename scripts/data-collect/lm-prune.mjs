// How small can the khutbah word model get and still help? Prunes the counts, re-runs the
// correction on the three recordings, and writes the model the app would load.
//   node --max-old-space-size=7000 lm-prune.mjs [uniMin=3] [ngramMin=3] [threshold=20]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { normalizeArabic } from '../../app/server/arabic.mjs';
import { buildLM, khutbahTexts, makeCorrector } from './lm-correct.mjs';
import { DATA } from './polite.mjs';

const [UNI, NG, T] = [Number(process.argv[2] ?? 3), Number(process.argv[3] ?? 3), Number(process.argv[4] ?? 20)];
const full = buildLM(await khutbahTexts());
const keep = (m, min) => new Map([...m].filter(([, n]) => n >= min));
const uni = keep(full.uni, UNI);
const lm = { uni, bi: keep(full.bi, NG), tri: keep(full.tri, NG), total: full.total };
console.log(`pruned: ${uni.size} words, ${lm.bi.size} bigrams, ${lm.tri.size} trigrams`);

// The file the app would fetch: words by frequency, n-grams as word indexes.
const words = [...uni.keys()].sort((a, b) => uni.get(b) - uni.get(a));
const id = new Map(words.map((w, i) => [w, i]));
const ng = (m) => [...m].filter(([k]) => k.split(' ').every((w) => id.has(w))).map(([k, n]) => [...k.split(' ').map((w) => id.get(w)), n]);
const model = { total: full.total, words, counts: words.map((w) => uni.get(w)), bi: ng(lm.bi).flat(), tri: ng(lm.tri).flat() };
const json = JSON.stringify(model);
writeFileSync(join(DATA, 'khutbah-lm.json'), json);
console.log(`model ${(json.length / 1e6).toFixed(1)} MB, gzip ${(gzipSync(json).length / 1e6).toFixed(1)} MB`);

const BENCH = join(DATA, '..', '..', 'bench-asr', 'out');
const correct = makeCorrector(lm, { threshold: T, rareBelow: 2 });
let changes = 0;
for (const id of ['juma', 'eid', 'emotional']) {
  const chrome = JSON.parse(readFileSync(join(BENCH, `chrome.${id}.json`), 'utf8')).events.filter((e) => e.type === 'line').map((e) => e.text);
  for (const l of chrome) for (const c of correct(l).changes) (changes++, console.log(`${id}: ${c.from} -> ${c.to} (${c.gain})`));
}
console.log(`changes: ${changes}`);
void normalizeArabic;
