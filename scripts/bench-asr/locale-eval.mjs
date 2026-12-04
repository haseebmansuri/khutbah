// Which Arabic locale Chrome's speech recognition hears a khutbah best with.
// Scores each run in out/locale/<lang>.<file>.json (chrome/run.mjs with CHROME_LANG=…) against
// Whisper large-v3-turbo's transcript of the same file (WER ≈ 0.05–0.11 against the drafts, the
// best transcript we have), as a word error rate over the whole file. Relative, not absolute:
// it ranks the locales; it is not the true WER.
//   node locale-eval.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeArabic } from './appmatch.mjs';
import { OUT } from './files.mjs';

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

const dir = join(OUT, 'locale');
const runs = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
const rows = [];
for (const f of runs) {
  const [tagged, file] = f.replace(/\.json$/, '').split('.');
  const lang = tagged.split('~')[0]; // ar-SA~2: a repeat run of ar-SA, pooled with it
  const ref = join(OUT, `whisper.${file}.json`);
  if (!existsSync(ref)) continue;
  const refWords = JSON.parse(readFileSync(ref, 'utf8')).segments.flatMap((s) => words(s.text));
  const ev = JSON.parse(readFileSync(join(dir, f), 'utf8')).events;
  const hyp = ev.filter((e) => e.type === 'line').flatMap((e) => words(e.text));
  const errors = ev.filter((e) => e.type === 'error').length;
  rows.push({ lang, file, words: hyp.length, refWords: refWords.length, wer: +(editDistance(refWords, hyp) / refWords.length).toFixed(3), errors });
}
rows.sort((a, b) => a.file.localeCompare(b.file) || a.wer - b.wer);
console.table(rows);
const byLang = {};
for (const r of rows) (byLang[r.lang] ??= []).push(r);
console.log('\nPooled over files (lower is better):');
for (const [lang, rs] of Object.entries(byLang)) {
  const err = rs.reduce((n, r) => n + r.wer * r.refWords, 0);
  const tot = rs.reduce((n, r) => n + r.refWords, 0);
  console.log(`  ${lang}: ${(err / tot).toFixed(3)} over ${rs.map((r) => r.file).join(', ')}`);
}
