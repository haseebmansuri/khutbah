// On-device Arabic diacritizer (full harakat) for the imam's own words, web only.
//
// Model: CATT-EO (Abjad AI, Apache-2.0; single-file int8 ONNX re-export by
// TigreGotico), 21.6 MB, served next to the app's data and kept in Cache
// Storage after the first use. It runs in onnxruntime-web, single-threaded
// WASM (GitHub Pages sends no COOP/COEP headers), loaded from the CDN at run
// time inside a Web Worker made from a Blob URL, so Metro never bundles it and
// the UI thread never blocks.
//
// Pipeline (scripts/diac/eval.mjs measures exactly this):
//   1. restoreSpelling: hamza / madda / ta marbuta the speech recogniser left
//      out (اشهد ان → أشهد أن), from a lexicon learnt from the app's Qur'an
//      and hadith text (data/models/tashkeel-lex.json, 0.56 MB, 130 KB
//      gzipped; without it the text is vowelled as written);
//   2. encode → model → decode (encode.ts);
//   3. checkWords (check.ts): a word whose letters changed beyond those
//      restorations is shown as the input's plain word.
import { Platform } from 'react-native';

import { checkWords } from './check';
import { decode, encode, predict, restoreSpelling, type Lexicon, type Prediction } from './encode';

export const ORT_VERSION = '1.31.1';
const ORT_DIR = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
export const MODEL_FILE = 'catt_eo.int8.onnx';
const LEXICON_FILE = 'tashkeel-lex.json';
const CACHE = 'khutbah-tashkeel-v1';
/** After a failed start (offline, CDN blocked) or a crash, wait this long before trying again. */
const RETRY_MS = 60_000;
/** A single sentence takes ~0.1 s (0.3 s at most) in Chrome; give up on a run after this. */
const RUN_TIMEOUT_MS = 15_000;

const dataUrl = (file: string) => {
  const base = (process.env.EXPO_PUBLIC_DATA_URL ?? '/data/').replace(/\/?$/, '/');
  // Absolute: the worker's own base URL is its blob: URL.
  return new URL(`${base}models/${file}`, globalThis.location?.href).href;
};

// The worker: loads ort (ort.wasm.min.js: the WASM backend only, 52 KB, plus
// its 14.5 MB .wasm from the same CDN folder; one thread), the model (Cache
// Storage first), then answers { id, ids } with { id, logits }, one run at a time.
const WORKER_SOURCE = `
importScripts(${JSON.stringify(`${ORT_DIR}ort.wasm.min.js`)});
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = ${JSON.stringify(ORT_DIR)};
let session = null;
let queue = Promise.resolve();
async function modelBytes(url) {
  let cache = null;
  try { cache = await caches.open(${JSON.stringify(CACHE)}); } catch (e) {}
  const hit = cache && (await cache.match(url));
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok) throw new Error('model: HTTP ' + res.status);
  if (cache) { try { await cache.put(url, res.clone()); } catch (e) {} }
  return res.arrayBuffer();
}
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    modelBytes(m.modelUrl)
      .then((buf) => ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }))
      .then((s) => { session = s; self.postMessage({ type: 'ready' }); })
      .catch((err) => self.postMessage({ type: 'init-error', message: String(err && err.message || err) }));
    return;
  }
  queue = queue.then(async () => {
    try {
      const L = m.ids.length;
      const src = new ort.Tensor('int64', BigInt64Array.from(m.ids, (x) => BigInt(x)), [1, L]);
      const mask = new ort.Tensor('bool', new Uint8Array(L * L).fill(1), [1, 1, L, L]);
      const out = await session.run({ src, src_mask: mask });
      const logits = out[session.outputNames[0]].data;
      self.postMessage({ type: 'logits', id: m.id, logits }, [logits.buffer]);
    } catch (err) {
      self.postMessage({ type: 'run-error', id: m.id, message: String(err && err.message || err) });
    }
  });
};
`;

type Pending = { resolve: (logits: Float32Array) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let failedAt = 0;
let nextId = 1;
const pending = new Map<number, Pending>();
let lexicon: Promise<Lexicon | null> | null = null;

/** Drop the worker (failed start, crash, stuck run): pending runs fail, the next call starts afresh after RETRY_MS. */
function reset(e: Error) {
  worker?.terminate();
  worker = null;
  ready = null;
  failedAt = Date.now();
  pending.forEach((p) => p.reject(e));
  pending.clear();
}

function start(): Promise<void> {
  if (ready) return ready;
  if (Date.now() - failedAt < RETRY_MS) return Promise.reject(new Error('diacritizer unavailable'));
  ready = new Promise<void>((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    const w = new Worker(url);
    worker = w;
    w.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'ready') resolve();
      else if (m.type === 'init-error') reject(new Error(m.message));
      else {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.type === 'logits') p?.resolve(m.logits);
        else p?.reject(new Error(m.message));
      }
    };
    w.onerror = (e: ErrorEvent) => {
      const err = new Error(e.message || 'diacritizer worker failed');
      reject(err);
      reset(err);
    };
    w.postMessage({ type: 'init', modelUrl: dataUrl(MODEL_FILE) });
  });
  const mine = ready;
  mine.catch((e: Error) => {
    if (ready === mine) reset(e);
  });
  return mine;
}

function run(ids: number[]): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    if (!worker) return reject(new Error('diacritizer not started'));
    const id = nextId++;
    const timer = setTimeout(() => reset(new Error('diacritizer timed out')), RUN_TIMEOUT_MS);
    pending.set(id, {
      resolve: (l) => { clearTimeout(timer); resolve(l); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    worker.postMessage({ type: 'run', id, ids });
  });
}

async function cachedJson<T>(url: string): Promise<T> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
  } catch {}
  const hit = cache && (await cache.match(url));
  if (hit) return hit.json();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (cache) await cache.put(url, res.clone()).catch(() => {});
  return res.json();
}

function loadLexicon(): Promise<Lexicon | null> {
  if (!lexicon) {
    lexicon = cachedJson<Lexicon>(dataUrl(LEXICON_FILE)).catch(() => {
      lexicon = null; // try again next time; meanwhile no spelling restoration
      return null;
    });
  }
  return lexicon;
}

const supported = () => Platform.OS === 'web' && typeof Worker !== 'undefined' && typeof Blob !== 'undefined';

/**
 * Start downloading ort, the model (21.6 MB, once; then from Cache Storage)
 * and the lexicon. Resolves true when the diacritizer is ready.
 */
export async function prepareDiacritizer(): Promise<boolean> {
  if (!supported()) return false;
  try {
    await Promise.all([start(), loadLexicon()]);
    return true;
  } catch {
    return false;
  }
}

export type DiacritizeOptions = {
  /**
   * Leave a letter unmarked when the model's probability for its marks is
   * below this (0 = full harakat on every letter, the default). 0.9 roughly
   * halves the words shown with a wrong mark, at the cost of bare letters.
   */
  minProb?: number;
};

/**
 * The text with full harakat (fatha, kasra, damma, sukun, shadda, tanween),
 * hamza and ta marbuta restored where the speech recogniser left them out.
 * Every other letter is the input's own. Null when not available (not web,
 * no network on first use, model failed).
 */
export async function diacritize(text: string, opts: DiacritizeOptions = {}): Promise<string | null> {
  if (!supported()) return null;
  if (!/[ء-ي]/.test(text)) return text;
  try {
    await start();
    const lex = await loadLexicon();
    const chunks = encode(lex ? restoreSpelling(text, lex) : text);
    const preds: Prediction[] = [];
    for (const c of chunks) preds.push(c.ids.length ? predict(await run(c.ids), c.ids.length) : { tags: [], probs: [] });
    const vowelled = decode(chunks, preds, { minProb: opts.minProb ?? 0, lex });
    return checkWords(text, vowelled).text;
  } catch {
    return null;
  }
}
