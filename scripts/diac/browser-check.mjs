// Proves the app module (app/src/lib/tashkeel/index.ts) in a real headless
// Chrome: the worker loads onnxruntime-web from the CDN, the model and the
// lexicon from /data/models/ (served like GitHub Pages: no COOP/COEP), and
// the output equals this tool's Node pipeline. Times cold start, first and
// warm calls, and a reload that must read the model from Cache Storage.
//   node browser-check.mjs        (needs Google Chrome; playwright-core from
//                                  PLAYWRIGHT_CORE or scripts/bench-asr)
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import ort from 'onnxruntime-node';
import { encode, predict, decode, restoreSpelling } from '../../app/src/lib/tashkeel/encode.ts';
import { checkWords } from '../../app/src/lib/tashkeel/check.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const PW = process.env.PLAYWRIGHT_CORE ?? 'C:/dev/khutbah-app/scripts/bench-asr/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(PW).href);

// Chrome speech-recogniser style input (no hamza on alif, ة as ه).
const LINES = [
  'ان الحمد لله نحمده ونستعينه ونستغفره',
  'واشهد ان لا اله الا الله وحده لا شريك له',
  'بارك الله لنا ولكم في القران العظيم ونفعنا واياكم بالايات والذكر الحكيم',
];
// The imam's own words, as Chrome wrote them in the bench khutbahs (warm timing only).
const MORE = [
  'الحمد لله الذي خلق كل شيء فاحسن خلقه',
  'وكان عليه الصلاه والسلام يعود المريض ويتبع الجنازه',
  'من حسن معاشرته صلى الله عليه وسلم',
  'وكان عليه الصلاه والسلام طويل الصمت',
  'اللهم اجعل في قلوبهم الايمان والحكمه',
  'اللهم اصلحنا واصلح ولاه امورنا',
];

// 1. Bundle the module for the browser, as Metro would (react-native -> Platform.OS 'web').
const bundle = await esbuild.build({
  entryPoints: [join(ROOT, 'app/src/lib/tashkeel/index.ts')],
  bundle: true,
  format: 'iife',
  globalName: 'Tashkeel',
  write: false,
  tsconfigRaw: '{}',
  define: { 'process.env.EXPO_PUBLIC_DATA_URL': '"/data/"' },
  plugins: [{
    name: 'rn-stub',
    setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: 'rn', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const Platform = { OS: "web" };', loader: 'js' }));
    },
  }],
});
const js = bundle.outputFiles[0].text;

// 2. A static server like GitHub Pages (no COOP/COEP), counting model downloads.
const served = [];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.onnx': 'application/octet-stream' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  served.push(path);
  if (path === '/' || path === '\\') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta charset="utf-8"><title>tashkeel</title><script src="/tashkeel.js"></script>');
  if (path.endsWith('tashkeel.js')) return res.writeHead(200, { 'content-type': 'text/javascript' }).end(js);
  const file = join(ROOT, 'app/public', path);
  if (!existsSync(file) || statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const origin = `http://localhost:${server.address().port}`;

// 3. Expected output from the Node pipeline (same encode/decode, onnxruntime-node).
const lex = JSON.parse(readFileSync(join(ROOT, 'app/public/data/models/tashkeel-lex.json'), 'utf8'));
const session = await ort.InferenceSession.create(join(ROOT, 'app/public/data/models/catt_eo.int8.onnx'), { intraOpNumThreads: 1 });
async function nodeDiacritize(text) {
  const chunks = encode(restoreSpelling(text, lex));
  const preds = [];
  for (const c of chunks) {
    const L = c.ids.length;
    const out = await session.run({ src: new ort.Tensor('int64', BigInt64Array.from(c.ids, BigInt), [1, L]), src_mask: new ort.Tensor('bool', new Uint8Array(L * L).fill(1), [1, 1, L, L]) });
    preds.push(predict(out[session.outputNames[0]].data, L));
  }
  return checkWords(text, decode(chunks, preds, { lex })).text;
}

// 4. Chrome.
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext();
const cdn = [];
context.on('request', (r) => { if (r.url().includes('cdn.jsdelivr.net')) cdn.push(r.url()); });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
let ok = true;
for (const pass of ['cold', 'reload']) {
  const before = served.filter((p) => p.endsWith('.onnx')).length;
  await page.goto(origin);
  const r = await page.evaluate(async ({ lines, more }) => {
    const t0 = performance.now();
    const ready = await Tashkeel.prepareDiacritizer();
    const tReady = performance.now() - t0;
    const out = [];
    for (const l of lines) {
      const t = performance.now();
      out.push({ text: await Tashkeel.diacritize(l), ms: performance.now() - t });
    }
    const warm = [];
    for (const l of [...lines, ...more]) {
      const t = performance.now();
      await Tashkeel.diacritize(l);
      warm.push(performance.now() - t);
    }
    return { ready, tReady, out, warm, isolated: globalThis.crossOriginIsolated, cached: (await caches.keys()).join(',') };
  }, { lines: LINES, more: MORE });
  const downloads = served.filter((p) => p.endsWith('.onnx')).length - before;
  const sorted = r.warm.slice().sort((a, b) => a - b);
  console.log(`\n== ${pass}: ready=${r.ready} in ${r.tReady.toFixed(0)} ms; model downloads ${downloads}; crossOriginIsolated=${r.isolated}; caches [${r.cached}]`);
  console.log(`   warm per sentence: median ${sorted[Math.floor(sorted.length / 2)].toFixed(1)} ms, max ${sorted[sorted.length - 1].toFixed(1)} ms (${sorted.length} sentences)`);
  for (let i = 0; i < LINES.length; i++) {
    const want = await nodeDiacritize(LINES[i]);
    const same = r.out[i].text === want;
    ok &&= same;
    console.log(`   ${r.out[i].ms.toFixed(1)} ms  ${same ? 'same as Node' : 'DIFFERENT from Node'}\n     in:  ${LINES[i]}\n     out: ${r.out[i].text}${same ? '' : `\n     node: ${want}`}`);
  }
  if (pass === 'reload' && downloads !== 0) { ok = false; console.log('   the model was downloaded again: Cache Storage not used'); }
}
console.log(`\nort from CDN: ${[...new Set(cdn.map((u) => u.split('/').pop()))].join(', ')}`);
await browser.close();
server.close();
console.log(ok ? '\nBROWSER CHECK OK' : '\nBROWSER CHECK FAILED');
process.exit(ok ? 0 : 1);
