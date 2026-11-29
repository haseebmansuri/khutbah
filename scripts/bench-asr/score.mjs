// Scores every provider run in out/ and writes out/results.json + out/results.md.
//   node score.mjs
// Metrics per provider and file:
//   firstInterim     seconds from the first speech in the file to the first words on screen
//   onsetToInterim   per speech run: seconds from the imam starting to talk to new words (median)
//   finalAfterEnd    per closed line: seconds from the end of the speech before it to the line (median, p90)
//   verses           app matcher (per line, as the Listen screen does) vs verses expected (see below)
//   wer              only on reference segments whose file says "STATUS: CORRECTED"
// Verses expected: any verse of 4+ words that appears, within 25% word edit
// distance, in the full transcript of ANY provider, checked against the mushaf
// text in public/data. Short verses are left out (too ambiguous to verify).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchVerses, normalizeArabic } from './appmatch.mjs';
import { FILES, HERE, OUT } from './files.mjs';

const REFS = join(HERE, 'refs');
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
const pct = (a, q) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : null);
const r2 = (x) => (x === null || x === undefined ? null : +x.toFixed(2));
const stem = (w) => w.replace(/^و(?=ال)/, '').replace(/^ال/, '');
const words = (t) => normalizeArabic(t).split(' ').filter(Boolean);

// ---- load runs -------------------------------------------------------------
function loadRun(file) {
  const j = read(file);
  if (j.provider === 'whisper') {
    // Batch: every segment is a "line"; time = segment end (no live latency).
    const lines = j.segments.map((s) => ({ t: s.end, start: s.start, text: s.text, words: s.words }));
    return { ...j, lines, interims: [], batch: true };
  }
  const ev = j.events ?? [];
  // Word times for engines without them (Chrome): a word is placed when it
  // first showed up in the interim text of its line, minus the typical
  // first-words delay; words never seen as interim fall back to line close - 1.3 s.
  const lines = [];
  let group = [];
  for (const e of ev) {
    if (e.type === 'interim') group.push({ t: e.t, n: words(e.text).length });
    if (e.type === 'line') {
      const ws = words(e.text);
      const timed = ws.map((w, k) => {
        const first = group.find((g) => g.n > k);
        return [first ? Math.max(0, first.t - 0.9) : e.t - 1.3, w];
      });
      lines.push({ t: e.t, text: e.text, why: e.why, timed });
      group = [];
    }
  }
  return {
    ...j,
    lines,
    interims: ev.filter((e) => e.type === 'interim'),
    tokens: ev.filter((e) => e.type === 'token'),
    errors: ev.filter((e) => e.type === 'error'),
    restarts: ev.find((e) => e.type === 'done')?.restarts,
    tokenFetchMs: j.tokenFetchMs ?? ev.find((e) => e.type === 'session')?.tokenFetchMs ?? null,
    connectMs: ev.find((e) => e.type === 'connect')?.ms ?? ev.find((e) => e.type === 'session')?.connectMs ?? null,
  };
}

// ---- latency -----------------------------------------------------------------
function latency(run, vad) {
  if (run.batch) return { firstInterim: null, onsetToInterim: null, finalAfterEnd: null, finalP90: null };
  const sp = vad.speech;
  const first = run.interims[0]?.t ?? run.lines[0]?.t ?? null;
  const onset = [];
  for (const [s, e] of sp) {
    if (e - s < 0.6) continue;
    const hit = run.interims.find((i) => i.t > s && i.t <= s + 6);
    if (hit) onset.push(hit.t - s);
  }
  const after = [];
  for (const l of run.lines) {
    if (l.why === 'max-words') continue;
    // The pause that closed this line: the last speech end before it.
    let end = null;
    for (const [, e] of sp) if (e <= l.t) end = e;
    if (end !== null && l.t - end <= 6) after.push(l.t - end);
  }
  return { firstInterim: first === null ? null : r2(first - vad.firstSpeech), onsetToInterim: r2(median(onset)), finalAfterEnd: r2(median(after)), finalP90: r2(pct(after, 0.9)), linesTimed: after.length };
}

// ---- verses ------------------------------------------------------------------
const SEARCH = read(join(HERE, '..', '..', 'app', 'public', 'data', 'quran', 'search.json'));
const VERSE_WORDS = SEARCH.map(([, , t]) => t.split(' ').map(stem));

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Longest common subsequence of verse words in a window; returns the count and the window positions used. */
function lcs(a, b) {
  const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]);
  const used = [];
  for (let i = a.length, j = b.length; i > 0 && j > 0; ) {
    if (a[i - 1] === b[j - 1]) {
      used.push(j - 1);
      i--;
      j--;
    } else if (d[i - 1][j] >= d[i][j - 1]) i--;
    else j--;
  }
  return { n: d[a.length][b.length], used };
}

/**
 * Verses heard in a transcript, checked against the mushaf text: a 4-word
 * verse must appear exactly; a longer verse needs at least 60% of its words
 * (and 4 or more) in order inside a window of 1.5x its length. Speech
 * recognition drops words more often than it invents them, so missing words
 * cost less than wrong ones. When two verses claim the same heard words
 * (shared openings like "يا أيها الذين آمنوا"), only the better-covered verse
 * counts, so a recited 33:70 does not also "expect" 9:119.
 */
function strictVerses(text) {
  const tw = words(text).map(stem);
  const pos = new Map();
  for (let i = 0; i + 1 < tw.length; i++) {
    const p = tw[i] + ' ' + tw[i + 1];
    pos.set(p, [...(pos.get(p) ?? []), i]);
  }
  const cands = [];
  VERSE_WORDS.forEach((vw, vi) => {
    const n = vw.length;
    if (n < 4) return;
    const starts = new Set();
    for (let k = 0; k + 1 < n; k++) for (const i of pos.get(vw[k] + ' ' + vw[k + 1]) ?? []) starts.add(Math.max(0, i - k));
    const need = n === 4 ? 4 : Math.max(4, Math.ceil(n * 0.6));
    for (const s of starts) {
      const from = Math.max(0, s - 2);
      const m = lcs(vw, tw.slice(from, s + Math.ceil(n * 1.5)));
      if (m.n >= need) cands.push({ key: `${SEARCH[vi][0]}:${SEARCH[vi][1]}`, cover: m.n / n, used: new Set(m.used.map((u) => u + from)) });
    }
  });
  // Best coverage first; a candidate whose heard words are mostly claimed already is dropped.
  cands.sort((a, b) => b.cover - a.cover || b.used.size - a.used.size);
  const claimed = new Set();
  const found = new Set();
  for (const c of cands) {
    if (found.has(c.key)) continue;
    const overlap = [...c.used].filter((u) => claimed.has(u)).length;
    if (overlap / c.used.size >= 0.5) continue;
    found.add(c.key);
    c.used.forEach((u) => claimed.add(u));
  }
  return found;
}

async function appVerses(run) {
  const found = new Set();
  for (const l of run.lines) for (const h of await matchVerses(l.text)) found.add(`${h.surah}:${h.ayah}`);
  return found;
}

// ---- WER on corrected reference segments ----------------------------------------
function refSegments(id) {
  if (!existsSync(REFS)) return [];
  return readdirSync(REFS)
    .filter((f) => f.startsWith(id + '.') && f.endsWith('.txt'))
    .map((f) => {
      const raw = readFileSync(join(REFS, f), 'utf8');
      const win = raw.match(/^#\s*window:\s*([\d.]+)\s*-\s*([\d.]+)/m);
      const status = raw.match(/^#\s*STATUS:\s*(\w+)/m)?.[1] ?? 'DRAFT';
      const body = raw.split('\n').filter((l) => !l.startsWith('#')).join(' ');
      return { file: f, start: +win[1], end: +win[2], status, words: words(body.replace(/\[[^\]]*\]/g, ' ')) };
    });
}

function hypWords(run, start, end) {
  if (run.batch) return run.lines.flatMap((l) => l.words.filter(([s, e]) => (s + e) / 2 >= start && (s + e) / 2 < end).map((w) => w[2])).flatMap(words);
  if (run.tokens?.length && run.tokens[0].start !== undefined) return run.tokens.filter((t) => t.start >= start && t.start < end).map((t) => t.text).join('').split(' ').flatMap(words);
  return run.lines.flatMap((l) => (l.timed ?? []).filter(([t]) => t >= start && t < end).map(([, w]) => w));
}

function wer(ref, hyp) {
  return ref.length ? editDistance(ref, hyp) / ref.length : null;
}

// ---- main --------------------------------------------------------------------
const runs = readdirSync(OUT).filter((f) => /^(chrome|whisper|soniox|speechmatics|gemini)\.(juma|eid|emotional)\.json$/.test(f)).map((f) => loadRun(join(OUT, f)));
const results = [];
for (const f of FILES) {
  const vadFile = join(OUT, `${f.id}.vad.json`);
  if (!existsSync(vadFile)) continue;
  const vad = read(vadFile);
  const mine = runs.filter((r) => r.file === f.id);
  if (!mine.length) continue;
  const expected = new Set();
  const strictBy = {};
  for (const r of mine) {
    strictBy[r.provider] = strictVerses(r.lines.map((l) => l.text).join(' '));
    strictBy[r.provider].forEach((v) => expected.add(v));
  }
  const refs = refSegments(f.id);
  for (const r of mine) {
    const app = await appVerses(r);
    const hit = [...app].filter((v) => expected.has(v));
    const extra = [...app].filter((v) => !expected.has(v));
    const corrected = refs.filter((s) => s.status === 'CORRECTED');
    const werVals = corrected.map((s) => ({ seg: s.file, wer: wer(s.words, hypWords(r, s.start, s.end)) }));
    const pooledRef = corrected.reduce((n, s) => n + s.words.length, 0);
    const pooledErr = corrected.reduce((n, s) => n + editDistance(s.words, hypWords(r, s.start, s.end)), 0);
    results.push({
      provider: r.provider,
      file: f.id,
      duration: vad.duration,
      ...latency(r, vad),
      lines: r.lines.length,
      closedBy: r.lines.reduce((m, l) => ((m[l.why ?? 'segment'] = (m[l.why ?? 'segment'] ?? 0) + 1), m), {}),
      restarts: r.restarts ?? null,
      errors: r.errors?.length ?? 0,
      tokenFetchMs: r.tokenFetchMs ?? null,
      connectMs: r.connectMs ?? null,
      rtf: r.rtf ?? null,
      chunk5sMs: r.chunk5sMs ? median(r.chunk5sMs) : null,
      language: r.language ?? r.lang ?? null,
      verses: { expected: expected.size, expectedKeys: [...expected], foundByApp: hit.length, missed: [...expected].filter((v) => !app.has(v)), unverified: extra, heardStrict: strictBy[r.provider].size },
      wer: pooledRef ? { pooled: r2(pooledErr / pooledRef), segments: werVals, refWords: pooledRef } : { pending: refs.length ? `${refs.length} segment(s) still DRAFT` : 'no reference segments yet' },
      // Indicative only: the drafts were built from these same engines, so this favours them (Whisper most).
      werVsDraft: (() => {
        const d = refs.filter((x) => x.status !== 'CORRECTED');
        const n = d.reduce((k, x) => k + x.words.length, 0);
        return n ? r2(d.reduce((k, x) => k + editDistance(x.words, hypWords(r, x.start, x.end)), 0) / n) : null;
      })(),
      transcriptWords: r.lines.reduce((n, l) => n + words(l.text).length, 0),
    });
  }
}
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));

const fmt = (x, unit = 's') => (x === null || x === undefined ? '—' : `${x}${unit}`);
const md = ['| Provider | File | First words | Words after imam starts (median) | Line after pause (median / p90) | Verses found / expected | WER (corrected) | WER vs draft (provisional) | Words heard | Notes |', '|---|---|---|---|---|---|---|---|---|---|'];
for (const r of results) {
  const notes = [r.rtf !== null && `RTF ${r.rtf}, 5 s chunk ${r.chunk5sMs} ms`, r.restarts !== null && `${r.restarts} restarts`, r.errors && `${r.errors} errors`, r.tokenFetchMs !== null && `token ${r.tokenFetchMs} ms`, r.language && `lang ${r.language}`].filter(Boolean).join('; ');
  md.push(`| ${r.provider} | ${r.file} | ${fmt(r.firstInterim)} | ${fmt(r.onsetToInterim)} | ${r.finalAfterEnd === null ? 'batch' : `${r.finalAfterEnd}s / ${r.finalP90}s`} | ${r.verses.foundByApp} / ${r.verses.expected}${r.verses.unverified.length ? ` (+${r.verses.unverified.length} unverified)` : ''} | ${r.wer.pooled ?? r.wer.pending} | ${r.werVsDraft ?? '—'} | ${r.transcriptWords} | ${notes} |`);
}
writeFileSync(join(OUT, 'results.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
