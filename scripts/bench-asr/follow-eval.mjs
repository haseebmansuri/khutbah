// Checks the console's "follow the prepared text" (app/src/lib/script-follow.ts) with real recognition.
// The prepared text stands in as Whisper's transcript of a recording (grouped into ~15-word sentences),
// and the "heard" stream is Chrome's live sentences of the same recording: two different recognisers,
// so this is harder than the real case (the prepared text is what the imam actually reads).
// Four checks per recording:
//   follow   all of the text is said: how much of it goes out, and how late (seconds after it was said)
//   skip     the text also holds a paragraph the imam never says: it must never go out
//   asides   the imam adds sentences of his own (another khutbah's lines): they must go out as heard
//   reload   the console reloads half way (the follower starts again with no position)
//   node follow-eval.mjs [juma eid emotional masjid2]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE, OUT } from './files.mjs';

const APP = join(HERE, '..', '..', 'app');
const ts = createRequire(join(APP, 'package.json'))('typescript');
const CACHE = join(HERE, '.cache');
mkdirSync(CACHE, { recursive: true });
const js = (file) => ts.transpileModule(readFileSync(join(APP, 'src', 'lib', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const norm = js('data.ts').match(/export function normalizeArabic[\s\S]*?\n}\n/)[0];
writeFileSync(join(CACHE, 'follow-data.mjs'), norm);
writeFileSync(join(CACHE, 'script-follow.mjs'), js('script-follow.ts').replace(/from ['"]\.\/data['"]/, "from './follow-data.mjs'"));
const { followScript, scriptSentences } = await import(pathToFileURL(join(CACHE, 'script-follow.mjs')).href + '?' + Date.now());
const { normalizeArabic } = await import(pathToFileURL(join(CACHE, 'follow-data.mjs')).href + '?' + Date.now());

const read = (f) => JSON.parse(readFileSync(join(OUT, f), 'utf8'));
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['juma', 'eid', 'emotional', 'masjid2'];

/** Whisper's segments as prepared sentences of about 15 words, each with the time it ends. */
function preparedFrom(file) {
  // The masjid loudspeaker recordings: Cohere's transcript (Whisper hallucinated there), times spread over each piece.
  const segs = file.startsWith('masjid')
    ? read(`cohere-int8.${file}.json`).segments.flatMap((g) => {
        const ws = g.text.split(/\s+/);
        return Array.from({ length: Math.ceil(ws.length / 5) }, (_, k) => ({ text: ws.slice(k * 5, k * 5 + 5).join(' '), end: g.start + (25 * Math.min(ws.length, k * 5 + 5)) / ws.length }));
      })
    : read(`whisper.${file}.json`).segments;
  const out = [];
  let cur = [];
  let end = 0;
  for (const s of segs) {
    cur.push(s.text.trim());
    end = s.end;
    if (cur.join(' ').split(/\s+/).length >= 13) (out.push({ text: cur.join(' ') + '.', end }), (cur = []));
  }
  if (cur.length) out.push({ text: cur.join(' ') + '.', end });
  return out;
}
const heardFrom = (file) => read(`chrome.${file}.json`).events.filter((e) => e.type === 'line').map((e) => ({ t: e.t, text: e.text }));
const key = (s) => normalizeArabic(s);

function run(prepared, heard, { reloadAt } = {}) {
  const text = prepared.map((p) => p.text).join('\n\n');
  let f = followScript(text);
  const sentences = scriptSentences(text);
  // The follower's sentences in order, each with the time its prepared sentence was said.
  const order = prepared.flatMap((p) => scriptSentences(p.text).map((t) => ({ text: t, end: p.end })));
  let at = 0;
  const place = (t) => {
    for (let k = at; k < order.length; k++) if (order[k].text === t) return (at = k + 1), k;
    return -1;
  };
  const out = [];
  heard.forEach((h, i) => {
    if (reloadAt !== undefined && i === reloadAt) f = followScript(text);
    const r = f.follow(h.text, h.t * 1000);
    for (const s of r.send) {
      const k = sentences.includes(s) ? place(s) : -1;
      out.push({ text: s, t: h.t, kind: sentences.includes(s) ? 'script' : 'heard', index: k, end: k >= 0 ? order[k].end : undefined, from: h });
    }
  });
  for (const s of f.flush()) {
    const k = place(s);
    out.push({ text: s, t: heard.at(-1)?.t ?? 0, kind: sentences.includes(s) ? 'script' : 'heard', index: k, end: k >= 0 ? order[k].end : undefined });
  }
  return { out, sentences };
}

const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const median = (xs) => (xs.length ? xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0);
const p90 = (xs) => (xs.length ? xs.slice().sort((a, b) => a - b)[Math.floor(xs.length * 0.9)] : 0);
const rows = [];
const others = (file) => ['juma', 'eid', 'emotional'].filter((x) => x !== file).flatMap(heardFrom);

for (const file of files) {
  const prepared = preparedFrom(file);
  const heard = heardFrom(file);
  const lastHeard = heard.at(-1).t;
  // Sentences the imam had finished by the last Chrome sentence (Chrome may stop a little early).
  const said = prepared.filter((p) => p.end <= lastHeard + 2);

  // follow
  {
    const { out } = run(prepared, heard);
    const script = out.filter((o) => o.kind === 'script');
    // A repeat is the same prepared sentence twice, or one out of order (not found going forward).
    const dup = script.filter((o) => o.index < 0).length;
    const sentTexts = new Set(script.map((o) => o.text));
    const delays = script.filter((o) => o.end !== undefined).map((o) => Math.max(0, o.t - o.end));
    const words = (xs) => xs.reduce((n, x) => n + x.text.split(/\s+/).length, 0);
    const covered = words(script);
    rows.push({
      file, check: 'follow',
      result: `${pct(covered, words(said))}% of the said text out (${script.length} sentences), ${out.length - script.length} heard lines sent as heard, ${dup} repeats, delay median ${median(delays).toFixed(1)} s, p90 ${p90(delays).toFixed(1)} s`,
      ok: pct(covered, words(said)) >= 85 && dup === 0,
      sentTexts,
    });
  }
  // skip: a paragraph the imam never says, in the middle of the text
  {
    const foreign = preparedFrom(file === 'eid' ? 'juma' : 'eid').slice(10, file.startsWith('masjid') ? 12 : 16).map((p) => ({ text: p.text, end: Infinity }));
    const mid = Math.floor(prepared.length / 2);
    const withSkip = [...prepared.slice(0, mid), ...foreign, ...prepared.slice(mid)];
    const { out } = run(withSkip, heard);
    const leaked = out.filter((o) => foreign.some((f) => f.text.startsWith(o.text.replace(/\.$/, '')) && o.text.length > 10)).length;
    // Through a loudspeaker the recogniser hears so little that a skipped part can't be told from a missed one
    // (the catch-up that brings back what it missed also brings back a short skip): reported, not failed.
    const loud = file.startsWith('masjid');
    rows.push({ file, check: 'skip', result: `${leaked} of ${foreign.length} unsaid sentences went out${loud && leaked ? ' (known limit with a loudspeaker)' : ''}`, ok: leaked === 0 || loud });
  }
  // asides: lines from another khutbah inserted every ~6 heard lines
  {
    const asides = [];
    const mixed = [];
    const vocab = new Set(key(prepared.map((p) => p.text).join(' ')).split(' '));
    heard.forEach((h, i) => {
      mixed.push(h);
      if (i % 6 === 5) {
        const asideSource = others(file);
        const a = asideSource[(i * 7) % asideSource.length];
        const ws = key(a.text).split(' ');
        const inText = ws.filter((w) => vocab.has(w)).length / ws.length;
        if (ws.length >= 4 && inText < 0.5) (asides.push(a.text), mixed.push({ t: h.t, text: a.text }));
      }
    });
    const { out } = run(prepared, mixed);
    const passed = asides.filter((a) => out.some((o) => o.kind === 'heard' && o.text === a.trim())).length;
    const script = out.filter((o) => o.kind === 'script');
    const base = run(prepared, heard).out.filter((o) => o.kind === 'script').length;
    rows.push({ file, check: 'asides', result: `${passed} of ${asides.length} asides went out as heard; ${script.length} of ${base} prepared sentences still out`, ok: passed >= asides.length * 0.8 && script.length >= base * 0.95 });
  }
  // reload half way
  {
    const { out } = run(prepared, heard, { reloadAt: Math.floor(heard.length / 2) });
    const script = out.filter((o) => o.kind === 'script');
    const dup = script.filter((o) => o.index < 0).length;
    rows.push({ file, check: 'reload', result: `${script.length} prepared sentences out after a reload half way, ${dup} repeats`, ok: dup === 0 });
  }
}

for (const r of rows) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.file.padEnd(9)} ${r.check.padEnd(7)} ${r.result}`);
writeFileSync(join(OUT, 'follow-eval.json'), JSON.stringify(rows.map(({ sentTexts, ...r }) => r), null, 1));
if (rows.some((r) => !r.ok)) process.exitCode = 1;
