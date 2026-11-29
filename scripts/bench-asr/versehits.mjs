// Lists every verse the app's matcher found, with the line that triggered it
// and the mushaf text, so each hit can be classified. Writes out/verse-hits.json.
//   node versehits.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchVerses } from './appmatch.mjs';
import { OUT } from './files.mjs';

const SEARCH = JSON.parse(readFileSync(join(OUT, '..', '..', '..', 'app', 'public', 'data', 'quran', 'search.json'), 'utf8'));
const text = new Map(SEARCH.map(([s, a, t]) => [`${s}:${a}`, t]));
const rows = [];
for (const f of readdirSync(OUT).filter((x) => /^(chrome|whisper|soniox|speechmatics|gemini)\.(juma|eid|emotional)\.json$/.test(x))) {
  const j = JSON.parse(readFileSync(join(OUT, f), 'utf8'));
  const lines = j.provider === 'whisper' ? j.segments.map((s) => ({ t: s.start, text: s.text })) : j.events.filter((e) => e.type === 'line');
  for (const l of lines) for (const h of await matchVerses(l.text)) rows.push({ provider: j.provider, file: j.file, t: l.t, verse: `${h.surah}:${h.ayah}`, score: +h.score.toFixed(2), heard: l.text, mushaf: text.get(`${h.surah}:${h.ayah}`) });
}
writeFileSync(join(OUT, 'verse-hits.json'), JSON.stringify(rows, null, 1));
const seen = new Set();
for (const r of rows) {
  const k = r.file + r.verse;
  if (seen.has(k)) continue;
  seen.add(k);
  const by = rows.filter((x) => x.file === r.file && x.verse === r.verse).map((x) => x.provider);
  console.log(`\n${r.file} ${r.verse} [${[...new Set(by)].join('+')}] score ${r.score} @${r.t}s\n  heard:  ${r.heard}\n  mushaf: ${r.mushaf}`);
}
