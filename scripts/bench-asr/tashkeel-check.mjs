// Checks every vowelled phrasebook formula: with the harakat removed it must
// spell exactly the letters of its plain key, every key must have one, and the
// vowelled text must actually carry harakat.
//   node tashkeel-check.mjs
import { normalizeArabic } from './appmatch.mjs';
const { PHRASES, TASHKEEL } = await import(new URL('./.cache/content/phrasebook.mjs', import.meta.url).href);
const strip = (s) => normalizeArabic(s.replace(/[،:]/g, ' '));
let bad = 0;
for (const p of PHRASES) {
  const d = TASHKEEL[p.ar];
  if (!d) { console.log(`MISSING  ${p.ar}`); bad++; continue; }
  const a = strip(p.ar), b = strip(d);
  if (a !== b) { console.log(`LETTERS DIFFER\n  key:      ${a}\n  vowelled: ${b}`); bad++; }
  const marks = (d.match(/[ً-ْ]/g) ?? []).length;
  const letters = (d.match(/[ء-ي]/g) ?? []).length;
  if (marks < letters * 0.5) { console.log(`TOO FEW HARAKAT (${marks}/${letters})  ${d}`); bad++; }
}
for (const k of Object.keys(TASHKEEL)) if (!PHRASES.some((p) => p.ar === k)) { console.log(`ORPHAN   ${k}`); bad++; }
console.log(`${PHRASES.length} formulas, ${bad ? bad + ' problem(s)' : 'all vowelled texts match their letters'}`);
process.exit(bad ? 1 : 0);
