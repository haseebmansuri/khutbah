// How much of each transcript the on-device phrasebook translates, with every match printed for checking.
//   node phrase-eval.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { phrasebookTranslate } from './appmatch.mjs';
import { OUT } from './files.mjs';
const sources = [];
for (const file of ['juma', 'eid', 'emotional']) {
  const w = join(OUT, `whisper.${file}.json`);
  if (existsSync(w)) sources.push({ name: `whisper ${file}`, s: JSON.parse(readFileSync(w, 'utf8')).segments.map((x) => x.text) });
  for (const size of ['phone', 'wide']) {
    const e = join(OUT, `e2e.${file}.${size}.json`);
    if (existsSync(e)) sources.push({ name: `app ${file}`, s: JSON.parse(readFileSync(e, 'utf8')).arabic.replace(/…/g, '').split(/(?<=[.؟!])\s+/).map((x) => x.replace(/[.؟!]$/, '').trim()).filter(Boolean) });
  }
}
for (const src of sources) {
  const hits = src.s.map((ar) => [ar, phrasebookTranslate(ar)]).filter(([, t]) => t);
  const words = src.s.reduce((n, x) => n + x.split(/\s+/).length, 0);
  const hitWords = hits.reduce((n, [x]) => n + x.split(/\s+/).length, 0);
  console.log(`\n== ${src.name}: ${hits.length}/${src.s.length} sentences, ${((100 * hitWords) / words).toFixed(0)}% of words translated by the phrasebook`);
  if (process.argv.includes('-v')) for (const [ar, t] of hits) console.log(`  ${ar}\n    -> ${t.en}`);
}
