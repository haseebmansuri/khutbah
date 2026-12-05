// Scores Cohere Transcribe Arabic (run on Kaggle: kaggle/kernel/run.py -> out/cohere.json)
// against the same reference drafts and Whisper transcripts as Chrome and Whisper.
//   node cohere-score.mjs
// Run `node score.mjs` first: Chrome's and Whisper's numbers come from out/results.json.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeArabic } from './appmatch.mjs';
import { HERE, OUT } from './files.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const words = (t) => normalizeArabic(t).split(' ').filter(Boolean);
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const r2 = (x) => +x.toFixed(3);

const cohere = read(join(OUT, 'cohere.json'));
const results = read(join(OUT, 'results.json'));
const REFS = join(HERE, 'refs');
const rows = [];
for (const id of ['juma', 'eid', 'emotional']) {
  // 1. Against the reference drafts (9 clips, about 100 s each). Drafts lean towards Whisper.
  let err = 0, n = 0;
  for (const f of readdirSync(REFS).filter((f) => f.startsWith(id + '.'))) {
    const raw = readFileSync(join(REFS, f), 'utf8');
    const ref = words(raw.split('\n').filter((l) => !l.startsWith('#')).join(' ').replace(/\[[^\]]*\]/g, ' '));
    const hyp = words(cohere.files[f.replace('.txt', '.mp3')]?.text ?? '');
    err += editDistance(ref, hyp);
    n += ref.length;
  }
  // 2. Whole file against Whisper's transcript (Chrome is scored the same way, for comparison).
  const whisper = words(read(join(OUT, `whisper.${id}.json`)).segments.map((s) => s.text).join(' '));
  const chrome = words(read(join(OUT, `chrome.${id}.json`)).events.filter((e) => e.type === 'line').map((e) => e.text).join(' '));
  const full = cohere.files[`${id}.16k.wav`];
  const coh = words(full.text);
  const byP = (p) => results.find((r) => r.provider === p && r.file === id)?.werVsDraft ?? null;
  rows.push({
    file: id,
    vsDraft: { cohere: r2(err / n), whisper: byP('whisper'), chrome: byP('chrome') },
    vsWhisper: { cohere: r2(editDistance(whisper, coh) / whisper.length), chrome: r2(editDistance(whisper, chrome) / whisper.length) },
    words: { cohere: coh.length, whisper: whisper.length, chrome: chrome.length },
    speed: `${full.duration}s audio in ${full.seconds}s`,
  });
}
console.table(rows.map((r) => ({ file: r.file, 'draft: Cohere': r.vsDraft.cohere, 'draft: Whisper': r.vsDraft.whisper, 'draft: Chrome': r.vsDraft.chrome, 'vs Whisper: Cohere': r.vsWhisper.cohere, 'vs Whisper: Chrome': r.vsWhisper.chrome, speed: r.speed })));
console.log('5 s chunk (ms):', cohere.chunk5sMs);
writeFileSync(join(OUT, 'cohere-score.json'), JSON.stringify({ rows, chunk5sMs: cohere.chunk5sMs }, null, 1));
