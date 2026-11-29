// Paid streaming providers. Without --yes this only prints the cost estimate.
//   node paid.mjs                       estimate for all providers and files
//   node paid.mjs --yes soniox juma     run (after the owner has approved the cost)
// Providers: soniox, speechmatics, gemini. Files: juma, eid, emotional.
// Keys: SONIOX_API_KEY, SPEECHMATICS_API_KEY, GEMINI_API_KEY in app/.env.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILES, OUT } from './files.mjs';
import { key, redact } from './providers/common.mjs';
import { gemini } from './providers/gemini.mjs';
import { soniox } from './providers/soniox.mjs';
import { speechmatics } from './providers/speechmatics.mjs';

// List prices per hour of streamed audio, checked 2026-11-28 (see README for sources).
export const PROVIDERS = {
  soniox: { run: soniox, env: 'SONIOX_API_KEY', perHour: 0.12, note: 'stt-rt-v6, $0.12/h' },
  speechmatics: { run: speechmatics, env: 'SPEECHMATICS_API_KEY', perHour: 0.8, note: 'enhanced, $0.80/h (new accounts get $100 free credit)' },
  gemini: { run: gemini, env: 'GEMINI_API_KEY', perHour: 0.54, note: 'gemini-3.5-transcribe-live, ~$0.54/h at 25 audio tokens/s (free tier listed as free)' },
};
const LANG = { juma: 'ar', eid: 'ar', emotional: process.env.EMOTIONAL_LANG ?? 'ar' };

const args = process.argv.slice(2);
const yes = args.includes('--yes');
const names = args.filter((a) => PROVIDERS[a]);
const ids = args.filter((a) => FILES.some((f) => f.id === a));
const provs = names.length ? names : Object.keys(PROVIDERS);
const files = FILES.filter((f) => !ids.length || ids.includes(f.id));
const minutes = (id) => JSON.parse(readFileSync(join(OUT, `${id}.vad.json`))).duration / 60;

let total = 0;
console.log('Cost estimate (list prices, streamed in real time):');
for (const p of provs) {
  const mins = files.reduce((n, f) => n + minutes(f.id), 0);
  const cost = (mins / 60) * PROVIDERS[p].perHour;
  total += cost;
  console.log(`  ${p.padEnd(13)} ${mins.toFixed(1)} min  $${cost.toFixed(3)}   ${PROVIDERS[p].note}   key: ${key(PROVIDERS[p].env) ? 'present' : 'MISSING'}`);
}
console.log(`  total        $${total.toFixed(2)}   wall time ≈ ${files.reduce((n, f) => n + minutes(f.id), 0).toFixed(0)} min per provider`);

if (!yes) {
  console.log('\nNothing was sent. Re-run with --yes once the cost is approved.');
  process.exit(0);
}
for (const p of provs) {
  for (const f of files) {
    if (!key(PROVIDERS[p].env)) {
      console.log(`skip ${p}: ${PROVIDERS[p].env} missing in app/.env`);
      break;
    }
    console.log(`${p} ${f.id}: streaming ${minutes(f.id).toFixed(1)} min…`);
    try {
      const r = await PROVIDERS[p].run(f.id, LANG[f.id]);
      console.log(`${p} ${f.id}: ${r.skipped ?? 'done'}`);
    } catch (e) {
      console.log(`${p} ${f.id}: failed: ${redact(e.message)}`);
    }
  }
}
