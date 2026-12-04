// How much of the imam's own speech is left untranslated: runs the app's detectVerses() over each
// recording's sentences (as the Listen screen does) and, for every sentence shown as recitation
// (recited / continues / completes-mostly), counts the words that are NOT part of the verse.
// Those words get no translation unless the app translates them separately.
//   node leftover-eval.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectVerses } from './appmatch.mjs';
import { OUT } from './files.mjs';

const read = (f) => JSON.parse(readFileSync(join(OUT, f), 'utf8'));
const sources = [];
for (const file of ['juma', 'eid', 'emotional']) {
  if (existsSync(join(OUT, `chrome.${file}.json`))) sources.push({ engine: 'chrome', file, sentences: read(`chrome.${file}.json`).events.filter((e) => e.type === 'line').map((e) => e.text) });
  if (existsSync(join(OUT, `whisper.${file}.json`))) sources.push({ engine: 'whisper', file, sentences: read(`whisper.${file}.json`).segments.map((s) => s.text) });
}

const words = (s) => s.split(/\s+/).filter(Boolean);
for (const src of sources) {
  let prev = null;
  const recent = [];
  let total = 0, recitedSentences = 0, leftWords = 0;
  const examples = [];
  for (const ar of src.sentences) {
    total += words(ar).length;
    const recentSurahs = new Set(recent.slice(-4, -1).flatMap((keys) => [...keys].map((k) => k.split(':')[0])));
    const mine = { ar, lang: 'ar', verseKeys: new Set() };
    const d = await detectVerses(ar, prev && { ...prev, recentSurahs });
    if (d.kind !== 'none') d.verses.forEach((v) => mine.verseKeys.add(v.key));
    const locked = d.kind === 'recited' || d.kind === 'continues' || (d.kind === 'completes' && d.curMostly);
    if (locked) {
      recitedSentences++;
      const rest = (d.pieces ?? []).filter((p) => !p.quran).map((p) => p.text).join(' ');
      const n = words(rest).length;
      leftWords += n;
      if (n >= 3 && examples.length < 6) examples.push(`${d.kind}: [${n}] ${rest}`);
    }
    prev = mine;
    recent.push(mine.verseKeys);
  }
  console.log(`\n${src.engine} ${src.file}: ${src.sentences.length} sentences, ${total} words; ${recitedSentences} shown as recitation; ${leftWords} of the imam's own words in them get no translation`);
  for (const e of examples) console.log('   ', e);
}
