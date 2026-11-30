// Loads the app's OWN verse code (app/src/lib/verse-match.ts, verse-detect.ts)
// and normalizeArabic (app/src/lib/data.ts) by transpiling them with the app's
// TypeScript, with the data loaders pointed at public/data. So the benchmark
// scores exactly what the Listen screen would detect at the current commit.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE } from './files.mjs';

const APP = join(HERE, '..', '..', 'app');
const require = createRequire(join(APP, 'package.json'));
const ts = require('typescript');
const CACHE = join(HERE, '.cache');
mkdirSync(CACHE, { recursive: true });

const js = (file) => ts.transpileModule(readFileSync(join(APP, 'src', 'lib', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;

const dataJs = js('data.ts');
const norm = dataJs.match(/export function normalizeArabic[\s\S]*?\n}\n/);
if (!norm) throw new Error('normalizeArabic not found in data.ts');
const DATA = join(APP, 'public', 'data').replace(/\\/g, '/');
writeFileSync(
  join(CACHE, 'data.mjs'),
  `import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(${JSON.stringify(DATA)} + '/' + p, 'utf8'));
export const data = {
  quranSearch: async () => read('quran/search.json'),
  surahs: async () => read('quran/index.json'),
  surah: async (n) => read('quran/' + n + '.json'),
  uthmani: async (n) => read('quran-uthmani/' + n + '.json'),
  uthmaniAlign: async () => read('quran-uthmani/align.json'),
};
${norm[0]}`,
);
writeFileSync(join(CACHE, 'verse-match.mjs'), js('verse-match.ts').replace(/from ['"]\.\/data['"]/, "from './data.mjs'"));
writeFileSync(join(CACHE, 'verse-detect.mjs'), js('verse-detect.ts').replace(/from ['"]\.\/data['"]/, "from './data.mjs'").replace(/from ['"]\.\/verse-match['"]/, "from './verse-match.mjs'"));

mkdirSync(join(CACHE, 'content'), { recursive: true });
writeFileSync(join(CACHE, 'content', 'phrasebook.mjs'), js('content/phrasebook.ts'));
writeFileSync(join(CACHE, 'phrasebook.mjs'), js('phrasebook.ts').replace(/from ['"]\.\/data['"]/, "from './data.mjs'").replace(/from ['"]\.\/content\/phrasebook['"]/, "from './content/phrasebook.mjs'"));

writeFileSync(join(CACHE, 'khutbah-end.mjs'), js('khutbah-end.ts').replace(/from ['"]\.\/data['"]/, "from './data.mjs'"));

export const { matchVerses, verseText } = await import(pathToFileURL(join(CACHE, 'verse-match.mjs')).href);
export const { normalizeArabic, data } = await import(pathToFileURL(join(CACHE, 'data.mjs')).href);
export const { detectVerses, formulaMask, piecesFor } = await import(pathToFileURL(join(CACHE, 'verse-detect.mjs')).href);
export const { phrasebookTranslate, phrasebookMatch } = await import(pathToFileURL(join(CACHE, 'phrasebook.mjs')).href);
export const { endSignal, END_SILENCE_MS, MIN_KHUTBAH_MS } = await import(pathToFileURL(join(CACHE, 'khutbah-end.mjs')).href);
