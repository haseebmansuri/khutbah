// Builds the word-by-word and tafseer files the Qur'an study panel reads, so the
// web app does not need api.quran.com or GitHub for them. It fetches from the
// same free sources the app falls back to online (no API key):
//   word by word  api.quran.com v4: Uthmani word, transliteration, English meaning
//   tafseer       spa5k/tafsir_api on GitHub, one edition per app language
// Usage:
//   node scripts/fetch_study.mjs                     word by word + the default tafseer languages
//   node scripts/fetch_study.mjs --langs en,hi,ur    choose the tafseer languages
//   node scripts/fetch_study.mjs --max-mb 40         refuse to write more than this (default 40)
// Sizes (Nov 2026): word by word 3.4 MB; Al-Mukhtasar en 1.7, hi 4.4, bn 4.3, ml 5.7,
// ta 5.0 MB; Urdu Ibn Kathir 47.5 MB. Urdu is left out by default to keep the web
// build small, so Urdu readers get their tafseer online.
// Downloads are cached in <tmp>/khutbah-study-cache, so a rerun only regroups.
// Output, grouped about 320 ayat per file (same grouping as build_study.py):
//   app/public/data/study/index.json  {"groups": [0, <group of surah 1>, ...], "tafsir": ["en", ...]}
//   app/public/data/study/wbw-<g>.json            {"<surah>": {"<ayah>": [[arabic, transliteration, meaning], ...]}}
//   app/public/data/study/tafsir-<lang>-<g>.json  {"<surah>": ["", text for ayah 1, ...]}
// "tafsir" lists the languages bundled; the app fetches any other one online.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'app', 'public', 'data');
const OUT = join(DATA, 'study');
const CACHE = join(tmpdir(), 'khutbah-study-cache');
const QURAN_COM = 'https://api.quran.com/api/v4';
const TAFSIR_CDN = 'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir';
// Keep in step with TAFSIR in app/src/lib/data.ts (lang -> edition).
const TAFSIR = {
  en: 'en-tafsir-al-mukhtasar',
  hi: 'hindi-mokhtasar',
  bn: 'bengali-mokhtasar',
  ml: 'malayalam-mokhtasar',
  ta: 'tamil-mokhtasar',
  ur: 'tafseer-ibn-e-kaseer-urdu',
};
const GROUP_AYAT = 320;

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const langs = (arg('langs') ?? 'en,hi,bn,ml,ta').split(',').filter((l) => TAFSIR[l]);
const maxBytes = Number(arg('max-mb') ?? 40) * 1024 * 1024;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Fetches JSON once and keeps it in the cache; retries a few times when the server is busy. */
async function cached(name, url) {
  const file = join(CACHE, name);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  for (let tries = 1; ; tries++) {
    const r = await fetch(url, { headers: { accept: 'application/json' } });
    if (r.ok) {
      const text = await r.text();
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
      return JSON.parse(text);
    }
    if (tries >= 5 || (r.status < 500 && r.status !== 429)) throw new Error(`HTTP ${r.status} for ${url}`);
    await sleep(1000 * tries);
  }
}

/** Runs jobs a few at a time, to be gentle with the free servers. */
async function pool(jobs, size = 4) {
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  }));
  return out;
}

const SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

// Surah -> group, filling each group up to about GROUP_AYAT ayat (index 0 unused).
function groups() {
  const index = JSON.parse(readFileSync(join(DATA, 'quran', 'index.json'), 'utf8'));
  const out = [0];
  let g = 0, size = 0;
  for (const s of index) {
    if (size && size + s.ayahs > GROUP_AYAT) [g, size] = [g + 1, 0];
    out.push(g);
    size += s.ayahs;
  }
  return out;
}

/** Word by word for one surah, the same fields the app reads from Quran.com online. */
async function words(n) {
  const out = {};
  for (let page = 1; page < 20; page++) {
    const url = `${QURAN_COM}/verses/by_chapter/${n}?words=true&per_page=50&page=${page}&word_fields=text_uthmani`;
    const r = await cached(`wbw/${n}-${page}.json`, url);
    for (const v of r.verses) {
      out[v.verse_key.split(':')[1]] = v.words
        .filter((w) => w.char_type_name === 'word')
        .map((w) => [w.text_uthmani, w.transliteration?.text ?? '', w.translation?.text ?? '']);
    }
    if (!r.pagination.next_page) break;
  }
  return out;
}

// Stray replacement characters and extra blank lines come from the source files.
const clean = (t) => (t ?? '').replace(/�|\r/g, '').replace(/\n{3,}/g, '\n\n').trim();

/** Tafseer for one surah: index = ayah number, '' where an ayah is explained with its neighbour. */
async function tafsir(lang, n) {
  let rows = await cached(`tafsir/${TAFSIR[lang]}/${n}.json`, `${TAFSIR_CDN}/${TAFSIR[lang]}/${n}.json`);
  if (!Array.isArray(rows)) rows = rows.ayahs ?? rows.data ?? [];
  const out = [''];
  for (const r of rows) out[r.ayah] = clean(r.text);
  return Array.from(out, (x) => x ?? '');
}

const GROUP = groups();
const files = new Map();
const put = (name, n, value) => {
  const file = `${name}-${GROUP[n]}.json`;
  if (!files.has(file)) files.set(file, {});
  files.get(file)[String(n)] = value;
};

console.log('word by word (api.quran.com)...');
(await pool(SURAHS.map((n) => () => words(n)))).forEach((w, i) => put('wbw', i + 1, w));
for (const lang of langs) {
  console.log(`tafseer ${lang} (${TAFSIR[lang]})...`);
  (await pool(SURAHS.map((n) => () => tafsir(lang, n)))).forEach((t, i) => put(`tafsir-${lang}`, i + 1, t));
}

const index = JSON.stringify({ groups: GROUP, tafsir: langs });
const bodies = [...files].map(([file, obj]) => [file, JSON.stringify(obj)]);
const mb = (b) => (b / 1024 / 1024).toFixed(1);
const sizeOf = (prefix) => bodies.filter(([f]) => f.startsWith(prefix)).reduce((s, [, b]) => s + Buffer.byteLength(b), 0);
console.log(`word by word: ${mb(sizeOf('wbw-'))} MB`);
for (const lang of langs) console.log(`tafseer ${lang}: ${mb(sizeOf(`tafsir-${lang}-`))} MB`);
const total = sizeOf('') + Buffer.byteLength(index);
if (total > maxBytes) {
  console.error(`Not written: ${mb(total)} MB is over --max-mb. Try fewer --langs.`);
  process.exit(1);
}

// Start clean so no file from an older grouping is left behind.
if (existsSync(OUT)) for (const f of readdirSync(OUT)) if (/^(index|wbw-\d+|tafsir-[\w-]+-\d+)\.json$/.test(f)) rmSync(join(OUT, f));
mkdirSync(OUT, { recursive: true });
for (const [file, body] of bodies) writeFileSync(join(OUT, file), body);
writeFileSync(join(OUT, 'index.json'), index);
console.log(`wrote ${files.size + 1} files, ${mb(total)} MB, into ${OUT}`);
