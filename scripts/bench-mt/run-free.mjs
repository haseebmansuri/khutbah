// The free public translator the app falls back on (app/server/free-translate.mjs: Google's
// widget endpoint, no key, plus the app's wording fixes), on the real khutbah sentences and the
// fixed `small` part of the test set. Same row format as the other runs, for score.py.
//   node run-free.mjs   -> out/free-google.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const { freeTranslate } = await import(pathToFileURL(join(HERE, '..', '..', 'app', 'server', 'free-translate.mjs')).href);
const items = JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8')).filter((it) => it.domain === 'real' || it.small);

const rows = [];
let n = 0;
for (const it of items) {
  for (const lang of Object.keys(it.refs)) {
    const t = Date.now();
    const hyp = (await freeTranslate(it.ar, lang, 'Arabic')) ?? '';
    rows.push({ id: it.id, lang, hyp, ms: Date.now() - t });
    if (++n % 40 === 0) console.log(`${n} translated`);
    await new Promise((r) => setTimeout(r, 150)); // gentle on the free service
  }
}
writeFileSync(join(HERE, 'out', 'free-google.json'), JSON.stringify({ system: 'free translator (Google widget endpoint) + app wording fixes', rows }, null, 1));
const empty = rows.filter((r) => !r.hyp).length;
console.log(`free: ${rows.length - empty}/${rows.length} translated, median ${rows.map((r) => r.ms).sort((a, b) => a - b)[rows.length >> 1]} ms`);
