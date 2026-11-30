// Evaluates the CATT-EO diacritizer (int8 ONNX, one CPU thread) on vowelled
// gold text, with the app's own pre/post-processing (app/src/lib/tashkeel).
//
//   npm install                       (in this folder; onnxruntime-node)
//   node eval.mjs                     all gold sets, plain and folded input
//   node eval.mjs --sets khutbah --show 5
//   node eval.mjs --model models/catt_eo.onnx    (another ONNX file)
//
// Gold sets (input = gold with its marks removed):
//   khutbah     TASHKEEL map of the app's phrasebook (fixed khutbah formulas),
//               read from the main working copy (KHUTBAH_PHRASEBOOK overrides)
//   quran       300 random ayat of the Simple (not Uthmani) text in app/public/data/quran
//   sadeed-ca   200 random sentences of the classical half of SadeedDiac-25 (Fadel test set)
//   sadeed-msa  200 random sentences of its MSA half (CC BY-NC-SA 4.0; fetched into data/, not committed)
// "folded" input is written the way Chrome's speech recogniser writes Arabic
// (checked on its khutbah transcripts in scripts/bench-asr/out): no marks,
// no punctuation, أ/إ/آ → ا, final ة → ه, final ى → ي.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ort from 'onnxruntime-node';
import { encode, predict, decode, stripMarks, restoreSpelling } from '../../app/src/lib/tashkeel/encode.ts';
import { checkWords } from '../../app/src/lib/tashkeel/check.ts';
import { newTotals, scoreSentence, summary, parseWords } from './score.mjs';
import { buildLexicon, corpus } from './lexicon.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const MODEL = join(HERE, arg('model', 'models/catt_eo.int8.onnx'));
const SETS = arg('sets', 'khutbah,quran,sadeed-ca,sadeed-msa').split(',');
const SHOW = Number(arg('show', '0'));
const PHRASEBOOK = process.env.KHUTBAH_PHRASEBOOK ?? 'C:/dev/khutbah-app/app/src/lib/content/phrasebook.ts';

// ---- seeded random -----------------------------------------------------------
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function sample(arr, n, seed) {
  const r = rng(seed);
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}
const arabicWords = (s) => parseWords(s).length;
const sentencesOf = (p) => p.split(/(?<=[.!؟?؛])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

// ---- gold sets -----------------------------------------------------------------
function goldKhutbah() {
  const src = readFileSync(PHRASEBOOK, 'utf8');
  const block = src.slice(src.indexOf('export const TASHKEEL'), src.indexOf('};', src.indexOf('export const TASHKEEL')));
  return [...block.matchAll(/^\s*'([^']+)':\s*'([^']+)',\s*$/gm)].map((m) => m[2]);
}
function goldQuran() {
  const dir = join(ROOT, 'app/public/data/quran');
  const all = [];
  for (let n = 1; n <= 114; n++) {
    const j = JSON.parse(readFileSync(join(dir, `${n}.json`), 'utf8'));
    const k = j.fields.indexOf('ar');
    for (const v of j.verses) all.push(v[k]);
  }
  return sample(all, 300, 114);
}
async function sadeedRows() {
  const file = join(HERE, 'data/sadeed.json');
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    const rows = [];
    for (let o = 0; o < 1200; o += 100) {
      const r = await fetch(`https://datasets-server.huggingface.co/rows?dataset=Misraj%2FSadeedDiac-25&config=default&split=train&offset=${o}&length=100`);
      rows.push(...(await r.json()).rows.map((x) => x.row));
    }
    writeFileSync(file, JSON.stringify(rows));
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}
async function goldSadeed(classical) {
  const rows = (await sadeedRows()).filter((r) => r.filename.startsWith('Fadel') === classical);
  const sents = rows.flatMap((r) => sentencesOf(r.output)).filter((s) => { const n = arabicWords(s); return n >= 4 && n <= 60; });
  return sample(sents, 200, classical ? 25 : 26);
}
// ---- input folding (Chrome speech recogniser style) ---------------------------
// keepMaqsura: Chrome (ar-SA) in fact keeps ى (على، تعالى، صلى) in its transcripts.
function fold(s, keepMaqsura = false) {
  let t = stripMarks(s.normalize('NFC'))
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة(?![ء-ي])/g, 'ه');
  if (!keepMaqsura) t = t.replace(/ى(?![ء-ي])/g, 'ي');
  return t
    .replace(/[^ء-ي0-9٠-٩ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const INPUTS = {
  plain: (g) => stripMarks(g.normalize('NFC')),
  folded: (g) => fold(g),
  'folded-keep-ى': (g) => fold(g, true),
};
const MODES = arg('modes', 'plain,folded,folded+lex,folded-keep-ى+lex').split(',');

// The spelling-restoration lexicon, built as the app's is (lexicon.mjs) but
// without the 300 ayat of the Qur'an gold set, so they are not looked up in it.
const quranGold = new Set(goldQuran());
const LEX = buildLexicon(corpus(ROOT).filter((t) => !quranGold.has(t)));

// ---- the diacritizer ---------------------------------------------------------
const session = await ort.InferenceSession.create(MODEL, {
  intraOpNumThreads: 1, interOpNumThreads: 1, executionMode: 'sequential', graphOptimizationLevel: 'all',
});
async function infer(text, lex) {
  const chunks = encode(lex ? restoreSpelling(text, lex) : text);
  const preds = [];
  for (const c of chunks) {
    const L = c.ids.length;
    if (!L) { preds.push({ tags: [], probs: [] }); continue; }
    const src = new ort.Tensor('int64', BigInt64Array.from(c.ids, BigInt), [1, L]);
    const mask = new ort.Tensor('bool', new Uint8Array(L * L).fill(1), [1, 1, L, L]);
    const out = await session.run({ src, src_mask: mask });
    preds.push(predict(out[session.outputNames[0]].data, L));
  }
  return { chunks, preds };
}

// ---- run -------------------------------------------------------------------------
// --minprob 0,0.9: also decode with letters below that confidence left unmarked.
const MINPROBS = arg('minprob', '0').split(',').map(Number);
const loaders = { khutbah: goldKhutbah, quran: goldQuran, 'sadeed-ca': () => goldSadeed(true), 'sadeed-msa': () => goldSadeed(false) };
await infer('بسم الله الرحمن الرحيم'); // warm-up
const results = {};
const pctl = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const pct = (a, b) => +((100 * a) / b).toFixed(1);
for (const set of SETS) {
  const gold = await loaders[set]();
  for (const mode of MODES) {
    const lex = mode.endsWith('+lex') ? LEX : null;
    const per = MINPROBS.map(() => ({ t: newTotals(), exactSent: 0, guardWords: 0, guardFallback: 0, spellWords: 0, spellOk: 0, shown: [] }));
    const times = [];
    let chars = 0;
    for (const g of gold) {
      const input = INPUTS[mode.replace('+lex', '')](g);
      chars += input.length;
      const t0 = performance.now();
      const { chunks, preds } = await infer(input, lex);
      const first = decode(chunks, preds, { minProb: MINPROBS[0], lex });
      times.push(performance.now() - t0); // whole pipeline: restore, encode, model, decode
      MINPROBS.forEach((mp, k) => {
        const r = per[k];
        const hyp = k === 0 ? first : decode(chunks, preds, { minProb: mp, lex });
        if (stripMarks(hyp) === input) r.exactSent++;
        // Spelling: words whose letters are the gold's (hamza, ة, ى restored or kept).
        const gw = parseWords(g), hw = parseWords(hyp);
        gw.forEach((w, i) => { r.spellWords++; if (hw[i] && w.map((l) => l.ch).join('') === hw[i].map((l) => l.ch).join('')) r.spellOk++; });
        const guarded = checkWords(input, hyp);
        r.guardWords += input.split(/\s+/).filter(Boolean).length;
        r.guardFallback += guarded.fallbacks;
        const errs = scoreSentence(g, guarded.text, r.t);
        if (r.shown.length < SHOW) r.shown.push({ input, hyp: guarded.text, gold: g, wrongWords: errs?.length });
      });
    }
    MINPROBS.forEach((mp, k) => {
      const r = per[k];
      const s = summary(r.t);
      s.lettersPreserved = `${r.exactSent}/${gold.length}`;
      s.guardFallbackWords = `${r.guardFallback}/${r.guardWords}`;
      s.spelling = pct(r.spellOk, r.spellWords);
      s.msMedian = +pctl(times, 0.5).toFixed(1);
      s.msP90 = +pctl(times, 0.9).toFixed(1);
      s.charsPerSentence = Math.round(chars / gold.length);
      const name = `${set}/${mode}${mp ? ` p≥${mp}` : ''}`;
      results[name] = s;
      console.log(`\n== ${name}  (${gold.length} sentences, ${s.words} words, ${s.letters} letters)`);
      console.log(`DER ${s.DER.toFixed(2)}%  DER-noCE ${s.DER_noCE.toFixed(2)}%  WER ${s.WER.toFixed(1)}%  WER-noCE ${s.WER_noCE.toFixed(1)}%  misaligned ${s.misaligned}`);
      console.log(`words with a wrong mark shown ${s.wrongShownWords.toFixed(1)}%, fully right ${s.rightWords.toFixed(1)}%, letters left bare though gold has a mark ${s.bareLetters.toFixed(1)}%`);
      console.log(`letters kept ${s.lettersPreserved}; words spelt as gold ${s.spelling}%; guard fallback words ${s.guardFallbackWords}; ${s.msMedian} ms median, ${s.msP90} ms p90 (${s.charsPerSentence} chars)`);
      console.log(`top confusions (gold→hyp): ${s.topConfusions.join(', ')}`);
      for (const x of r.shown) console.log(`  in:   ${x.input}\n  out:  ${x.hyp}\n  gold: ${x.gold}\n  wrong words: ${x.wrongWords}`);
    });
  }
}
mkdirSync(join(HERE, 'out'), { recursive: true });
writeFileSync(join(HERE, 'out/results.json'), JSON.stringify({ model: MODEL, ort: ort.env.versions, results }, null, 1));

// Table for the report.
console.log('\n| set | input | DER | DER noCE | WER | WER noCE | wrong mark shown | letters kept | spelt as gold | median ms | p90 ms |');
console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const [k, s] of Object.entries(results)) {
  const [set, mode] = k.split('/');
  console.log(`| ${set} | ${mode} | ${s.DER.toFixed(2)}% | ${s.DER_noCE.toFixed(2)}% | ${s.WER.toFixed(1)}% | ${s.WER_noCE.toFixed(1)}% | ${s.wrongShownWords.toFixed(1)}% | ${s.lettersPreserved} | ${s.spelling}% | ${s.msMedian} | ${s.msP90} |`);
}
