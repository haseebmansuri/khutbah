// "Accuracy now": what the app translates today with no paid key. The on-device phrasebook
// (the app's own code, transpiled) translates known formulas; every other sentence stays
// untranslated (empty), as on the Listen screen and in a mosque broadcast without a model.
//   node run-baseline.mjs   -> out/baseline.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const { phrasebookTranslate } = await import(pathToFileURL(join(HERE, '..', 'bench-asr', 'appmatch.mjs')).href);
const items = JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8'));

const out = [];
for (const it of items) {
  const tr = phrasebookTranslate(it.ar) ?? {};
  for (const lang of Object.keys(it.refs)) out.push({ id: it.id, lang, hyp: tr[lang] ?? '', ms: 0 });
}
writeFileSync(join(HERE, 'out', 'baseline.json'), JSON.stringify({ system: 'baseline (app today, free: phrasebook only)', rows: out }, null, 1));
const done = out.filter((r) => r.hyp).length;
console.log(`baseline: ${done}/${out.length} translations produced (the rest stay Arabic-only)`);
