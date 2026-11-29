// Phase B check: runs the app's detectVerses() sentence by sentence (with the
// previous sentence as context, as the Listen screen does) over each engine's
// transcript, and compares the verses it would show against the verses
// expected for that recording (see score.mjs). Also prints every verse it
// shows that is not expected, with the sentence, for checking by hand.
//   node detect-eval.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectVerses } from './appmatch.mjs';
import { OUT } from './files.mjs';

const results = JSON.parse(readFileSync(join(OUT, 'results.json'), 'utf8'));
const expectedFor = (file) => new Set(results.filter((r) => r.file === file).flatMap((r) => r.verses.expectedKeys ?? []));
const read = (f) => JSON.parse(readFileSync(join(OUT, f), 'utf8'));

// Sentence sequences per engine and file.
const sources = [];
for (const file of ['juma', 'eid', 'emotional']) {
  if (existsSync(join(OUT, `chrome.${file}.json`))) sources.push({ engine: 'chrome (old line logic)', file, sentences: read(`chrome.${file}.json`).events.filter((e) => e.type === 'line').map((e) => e.text) });
  if (existsSync(join(OUT, `whisper.${file}.json`))) sources.push({ engine: 'whisper', file, sentences: read(`whisper.${file}.json`).segments.map((s) => s.text) });
}

const rows = [];
// The real Listen screen (chrome/e2e-listen.mjs): its Arabic paragraph already shows recited verses in the
// Uthmani text, so instead of re-detecting, score the verse references it actually displayed.
for (const file of ['juma', 'eid', 'emotional'])
  for (const size of ['phone', 'wide']) {
    const f = join(OUT, `e2e.${file}.${size}.json`);
    if (!existsSync(f)) continue;
    const expected = expectedFor(file);
    const shown = new Set((read(`e2e.${file}.${size}.json`).translation.match(/\((\d+:\d+)\)/g) ?? []).map((x) => x.slice(1, -1)));
    rows.push({ engine: `app screen (${size})`, file, expected: expected.size, found: [...expected].filter((k) => shown.has(k)).length, missed: [...expected].filter((k) => !shown.has(k)), notExpected: [...shown].filter((k) => !expected.has(k)), kinds: { shown: shown.size } });
  }
const extras = [];
for (const src of sources) {
  const expected = expectedFor(src.file);
  const found = new Set();
  const kinds = {};
  let prev = null;
  let recent = [];
  for (const ar of src.sentences) {
    // Same as the Listen screen: surahs of the three sentences before the previous one.
    const recentSurahs = new Set(recent.slice(-4, -1).flatMap((keys) => [...keys].map((k) => k.split(':')[0])));
    const d = await detectVerses(ar, prev && { ...prev, recentSurahs });
    kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
    const mine = { ar, lang: 'ar', verseKeys: new Set() };
    recent = [...recent.slice(-3), mine.verseKeys];
    if (d.kind !== 'none') {
      for (const v of d.verses) {
        mine.verseKeys.add(v.key);
        if (!found.has(v.key) && !expected.has(v.key)) extras.push({ engine: src.engine, file: src.file, verse: v.key, kind: d.kind, heard: ar, mushaf: v.ar });
        found.add(v.key);
      }
      if (d.kind === 'completes') d.verses.forEach((v) => prev?.verseKeys.add(v.key));
    }
    prev = mine;
  }
  const hit = [...expected].filter((k) => found.has(k));
  rows.push({ engine: src.engine, file: src.file, expected: expected.size, found: hit.length, missed: [...expected].filter((k) => !found.has(k)), notExpected: [...found].filter((k) => !expected.has(k)), kinds });
}
writeFileSync(join(OUT, 'detect-eval.json'), JSON.stringify({ rows, extras }, null, 1));
for (const r of rows) console.log(`${r.engine.padEnd(24)} ${r.file.padEnd(10)} found ${r.found}/${r.expected}  missed ${JSON.stringify(r.missed)}  not expected ${JSON.stringify(r.notExpected)}  ${JSON.stringify(r.kinds)}`);
console.log('\nShown but not expected (check by hand):');
for (const e of extras) console.log(`  ${e.engine} ${e.file} ${e.verse} [${e.kind}]\n    heard:  ${e.heard}\n    mushaf: ${e.mushaf}`);
