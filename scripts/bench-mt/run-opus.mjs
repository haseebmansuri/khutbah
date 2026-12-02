// opus-mt (Helsinki-NLP; CC-BY-4.0 / Apache-2.0) through transformers.js: the same ONNX
// models and library that would run inside the app, on the phone, for free and offline.
// Arabic -> English directly; Hindi via English (opus-mt-en-hi). Urdu via English is added
// by `python run-ct2.py opus-ur` (there is no ONNX en-ur model).
//   node run-opus.mjs [split=test]   -> out/opus-mt.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { HERE } from './common.mjs';

env.cacheDir = join(HERE, 'models', 'transformers-cache');
const SPLIT = process.argv[2] ?? 'test';
const items = JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8')).filter(
  (it) => SPLIT === 'all' || (SPLIT === 'real' ? it.domain === 'real' : SPLIT === 'small' ? it.small && it.domain !== 'formula' : it.split === SPLIT),
);
const file = join(HERE, 'out', 'opus-mt.json');
const run = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { system: 'opus-mt (CC-BY/Apache, in-browser size; ur and hi via English)', rows: [] };
const done = new Set(run.rows.map((r) => `${r.id}|${r.lang}`));

const arEn = await pipeline('translation', 'Xenova/opus-mt-ar-en', { dtype: 'q8' });
const enHi = await pipeline('translation', 'Xenova/opus-mt-en-hi', { dtype: 'q8' });
const opts = { num_beams: 4, max_new_tokens: 400 };

let n = 0;
for (const it of items) {
  if (done.has(`${it.id}|en-pivot`)) continue;
  const t = Date.now();
  const [{ translation_text: en }] = await arEn(it.ar, opts);
  const msEn = Date.now() - t;
  run.rows.push({ id: it.id, lang: 'en-pivot', hyp: en, ms: msEn });
  if (it.refs.en) run.rows.push({ id: it.id, lang: 'en', hyp: en, ms: msEn });
  if (it.refs.hi) {
    const t2 = Date.now();
    const [{ translation_text: hi }] = await enHi(en, opts);
    run.rows.push({ id: it.id, lang: 'hi', hyp: hi, ms: msEn + Date.now() - t2 });
  }
  writeFileSync(file, JSON.stringify(run, null, 1));
  if (++n % 20 === 0) console.log(`  ${n} done, ${msEn} ms  ${en.slice(0, 100)}`);
}
console.log(`opus-mt: ${n} sentences`);
