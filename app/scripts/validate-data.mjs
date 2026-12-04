// Checks every dataset the app ships: the Qur'an (Simple, Uthmani, search, alignment),
// word by word and tafsir, the hadith books, the bundled JSON (verses, masjids, demo khutbah)
// and the hand-written content (topics, duas, dhikr, moods, calendar, knowledge, juz).
// Hadith citations to al-Bukhari are checked against the local Bukhari text.
//   node scripts/validate-data.mjs            (from app/)  exit 1 on any error
//   node scripts/validate-data.mjs --verbose  list every warning, not just the first few
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(APP, 'src');
const PUB = join(APP, 'public', 'data');
const VERBOSE = process.argv.includes('--verbose');

// --- report ---------------------------------------------------------------
const report = new Map(); // section -> { errors: [], warns: [], info: [] }
let section = '';
const sec = () => report.get(section) ?? report.set(section, { errors: [], warns: [], info: [] }).get(section);
const begin = (name) => ((section = name), sec());
const err = (m) => sec().errors.push(m);
const warn = (m) => sec().warns.push(m);
const info = (m) => sec().info.push(m);
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// --- reference facts ------------------------------------------------------
// Ayat per surah (Hafs, Kufan count: 6236).
const AYAHS = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];
const JUZ_START = ['1:1', '2:142', '2:253', '3:93', '4:24', '4:148', '5:82', '6:111', '7:88', '8:41', '9:93', '11:6', '12:53', '15:1', '17:1', '18:75', '21:1', '23:1', '25:21', '27:56', '29:46', '33:31', '36:28', '39:32', '41:47', '46:1', '51:31', '58:1', '67:1', '78:1'];
const FIELDS = ['ar', 'translit', 'en', 'ur', 'hi', 'bn', 'ml', 'ta'];

const SCRIPTS = {
  arabic: /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/u,
  latin: /[A-Za-zÀ-ɏʰ-˿Ḁ-ỿ]/u,
  devanagari: /[ऀ-ॿ]/u,
  bengali: /[ঀ-৿]/u,
  malayalam: /[ഀ-ൿ]/u,
  tamil: /[஀-௿]/u,
};
const FIELD_SCRIPT = { ar: 'arabic', translit: 'latin', en: 'latin', ur: 'arabic', hi: 'devanagari', bn: 'bengali', ml: 'malayalam', ta: 'tamil', 'ur-Latn': 'latin' };
/** Share of letters in the expected script (digits, punctuation and spaces ignored). */
function scriptShare(text, script) {
  let hit = 0, all = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    all++;
    if (SCRIPTS[script].test(ch)) hit++;
  }
  return all ? hit / all : 0;
}
function checkScript(where, text, lang, min = 0.85) {
  const s = FIELD_SCRIPT[lang];
  if (!s) return;
  const share = scriptShare(text, s);
  if (share < min) warn(`${where}: ${lang} text is only ${(share * 100).toFixed(0)}% ${s} letters: "${text.slice(0, 60)}"`);
}
const JUNK = [
  [/<\/?[a-z][^>]*>/i, 'HTML tag'],
  [/&(nbsp|amp|quot|lt|gt|#\d+);/i, 'HTML entity'],
  [/�/, 'replacement character (broken encoding)'],
  [/Ã.|Ø.|Ù./, 'mojibake (UTF-8 read as Latin-1)'],
  [/\bundefined\b|\[object Object\]|\bNaN\b/, 'code leftover'],
];
function checkText(where, text, { empty = 'error' } = {}) {
  if (typeof text !== 'string') return err(`${where}: not a string (${typeof text})`);
  if (!text.trim()) return empty === 'error' ? err(`${where}: empty`) : empty === 'warn' ? warn(`${where}: empty`) : undefined;
  if (text !== text.trim()) warn(`${where}: leading/trailing whitespace`);
  for (const [re, what] of JUNK) if (re.test(text)) warn(`${where}: ${what}: "${text.slice(Math.max(0, text.search(re) - 20), text.search(re) + 40)}"`);
}

const DIAC = new RegExp(`[${String.fromCharCode(0x610)}-${String.fromCharCode(0x61a)}${String.fromCharCode(0x64b)}-${String.fromCharCode(0x65f)}${String.fromCharCode(0x670)}${String.fromCharCode(0x6d6)}-${String.fromCharCode(0x6ed)}${String.fromCharCode(0x640)}]`, 'g');
/** Same rules as normalizeArabic in src/lib/data.ts and norm() in scripts/build_data.py. */
const normAr = (t) =>
  t.replace(DIAC, '').replace(/[إأآٱا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^ء-ي ]/g, '').replace(/\s+/g, ' ').trim();
/** Letters only, without the long vowels and hamza seats the two scripts spell differently. */
const skeleton = (t) => normAr(t).replace(/[اويءى ]/g, '');
function bigramDice(a, b) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const grams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) ?? 0) + 1); } return m; };
  const A = grams(a), B = grams(b);
  let common = 0;
  for (const [g, n] of A) common += Math.min(n, B.get(g) ?? 0);
  return (2 * common) / (a.length - 1 + b.length - 1);
}
const parseKey = (k) => { const m = /^(\d+):(\d+)$/.exec(k); return m ? [Number(m[1]), Number(m[2])] : null; };
const validKey = (k) => { const p = parseKey(k); return !!p && p[0] >= 1 && p[0] <= 114 && p[1] >= 1 && p[1] <= AYAHS[p[0] - 1]; };
const dupes = (arr) => [...new Set(arr.filter((x, i) => arr.indexOf(x) !== i))];
const sample = (list, n = 5) => (VERBOSE ? list : list.slice(0, n));

// =========================================================================
// 1. Qur'an: index, per-surah text and translations
// =========================================================================
begin("Qur'an: index + 114 surahs (public/data/quran)");
const index = readJson(join(PUB, 'quran', 'index.json'));
if (index.length !== 114) err(`index has ${index.length} surahs, expected 114`);
const MADANI = ['Medina', 'Madina'];
const MEDINAN = new Set([2, 3, 4, 5, 8, 9, 22, 24, 33, 47, 48, 49, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 76, 98, 99, 110]);
const typeDiff = [];
index.forEach((s, i) => {
  if (s.n !== i + 1) err(`index[${i}].n = ${s.n}, expected ${i + 1}`);
  if (s.ayahs !== AYAHS[i]) err(`surah ${i + 1} (${s.name}): ${s.ayahs} ayat, expected ${AYAHS[i]}`);
  for (const f of ['name', 'meaning', 'ar', 'type']) checkText(`index ${i + 1}.${f}`, s[f]);
  checkScript(`index ${i + 1}.ar`, s.ar ?? '', 'ar');
  if (!['Mecca', ...MADANI].includes(s.type)) err(`surah ${i + 1}: type "${s.type}"`);
  else if (MADANI.includes(s.type) !== MEDINAN.has(i + 1)) typeDiff.push(`${i + 1} ${s.name} (${s.type})`);
});
if (typeDiff.length) info(`Makki/Madani differs from the Tanzil list for ${typeDiff.length} surahs (scholars differ on these): ${typeDiff.join(', ')}`);
const total = index.reduce((a, s) => a + s.ayahs, 0);
info(`${index.length} surahs, ${total} ayat`);

const surahs = []; // surahs[n] = verses rows
const transDup = [];
for (let n = 1; n <= 114; n++) {
  const p = join(PUB, 'quran', `${n}.json`);
  if (!existsSync(p)) { err(`quran/${n}.json missing`); continue; }
  const d = readJson(p);
  if (JSON.stringify(d.fields) !== JSON.stringify(FIELDS)) err(`quran/${n}.json fields ${JSON.stringify(d.fields)}`);
  if (d.verses.length !== AYAHS[n - 1]) err(`quran/${n}.json has ${d.verses.length} verses, expected ${AYAHS[n - 1]}`);
  surahs[n] = d.verses;
  d.verses.forEach((row, i) => {
    const where = `${n}:${i + 1}`;
    if (row.length !== FIELDS.length) return err(`${where}: ${row.length} fields`);
    row.forEach((t, j) => {
      checkText(`${where} ${FIELDS[j]}`, t);
      if (typeof t === 'string' && t.trim()) checkScript(`${where}`, t, FIELDS[j], FIELDS[j] === 'translit' ? 0.95 : 0.8);
    });
    if (i > 0) {
      const prev = d.verses[i - 1];
      for (let j = 2; j < FIELDS.length; j++) if (row[j] === prev[j] && row[0] !== prev[0] && row[j].length > 25) transDup.push(`${where} ${FIELDS[j]}`);
    }
  });
}
const KNOWN_DUP = { '26:206 ta': 'the Jan Trust Tamil text repeats 26:205 for 26:206 in the source and on Quran.com', '94:6 bn': '94:5 and 94:6 say the same thing' };
for (const k of transDup.filter((x) => KNOWN_DUP[x])) info(`${k}: ${KNOWN_DUP[k]} (known, upstream)`);
transDup.splice(0, transDup.length, ...transDup.filter((x) => !KNOWN_DUP[x]));
if (transDup.length) warn(`translation repeats the previous ayah while the Arabic differs (${transDup.length}): ${sample(transDup).join(', ')}`);
const quranFiles = readdirSync(join(PUB, 'quran')).filter((f) => !/^(\d+|index|search)\.json$/.test(f));
if (quranFiles.length) warn(`unexpected files in quran/: ${quranFiles.join(', ')}`);

// =========================================================================
// 2. search.json against the Simple text
// =========================================================================
begin("Qur'an: verse search index (quran/search.json)");
const search = readJson(join(PUB, 'quran', 'search.json'));
if (search.length !== 6236) err(`${search.length} rows, expected 6236`);
const BISM = normAr(surahs[1][0][0]);
let si = 0;
const searchBad = [], searchSpaces = [];
for (let n = 1; n <= 114; n++) for (let a = 1; a <= AYAHS[n - 1]; a++, si++) {
  const row = search[si];
  if (!row || row[0] !== n || row[1] !== a) { err(`row ${si} is ${JSON.stringify(row?.slice(0, 2))}, expected [${n},${a}]`); n = 115; break; }
  let want = normAr(surahs[n]?.[a - 1]?.[0] ?? '');
  if (a === 1 && n !== 1 && n !== 9 && want.startsWith(BISM + ' ')) want = want.slice(BISM.length + 1);
  if (row[2].replace(/ +/g, ' ').trim() !== want) searchBad.push(`${n}:${a}`);
  else if (row[2] !== want) searchSpaces.push(`${n}:${a}`);
}
if (searchSpaces.length) warn(`double spaces (left where pause marks were removed) in ${searchSpaces.length} ayat, e.g. ${sample(searchSpaces).join(', ')}: split(' ') gives empty words`);
if (searchBad.length) err(`normalised text differs from quran/<n>.json for ${searchBad.length} ayat: ${sample(searchBad).join(', ')}`);
const bismInText = [];
for (let n = 2; n <= 114; n++) if (n !== 9 && normAr(surahs[n]?.[0]?.[0] ?? '').startsWith(BISM)) bismInText.push(n);
if (bismInText.length) info(`ayah 1 of ${bismInText.length} surahs starts with the basmalah in the Simple text (stripped for search)`);
info(`${search.length} rows, in order; letters match the Simple text${searchBad.length ? ' except ' + searchBad.length : ''}`);

// =========================================================================
// 3. Uthmani text and alignment
// =========================================================================
begin("Qur'an: Uthmani text + word alignment (public/data/quran-uthmani)");
const uthmani = [];
const realWords = (t) => t.split(/\s+/).filter((w) => /[ء-ي]/.test(w.replace(DIAC, '')));
const align = readJson(join(PUB, 'quran-uthmani', 'align.json'));
const alignWant = {};
const lowSim = [], shifted = [];
for (let n = 1; n <= 114; n++) {
  const p = join(PUB, 'quran-uthmani', `${n}.json`);
  if (!existsSync(p)) { err(`quran-uthmani/${n}.json missing`); continue; }
  const u = readJson(p);
  uthmani[n] = u;
  if (u.length !== AYAHS[n - 1]) err(`surah ${n}: ${u.length} ayat, expected ${AYAHS[n - 1]}`);
  u.forEach((t, i) => {
    const where = `${n}:${i + 1}`;
    checkText(`uthmani ${where}`, t);
    checkScript(`uthmani ${where}`, t, 'ar', 0.95);
    const simple = surahs[n]?.[i]?.[0];
    if (!simple) return;
    const s = normAr(simple);
    if (t.trim().split(/\s+/).length === simple.trim().split(/\s+/).length) alignWant[where] = 1;
    const sim = bigramDice(skeleton(t), skeleton(s));
    if (sim < 0.6) lowSim.push(`${where} (${sim.toFixed(2)})`);
    const next = surahs[n]?.[i + 1]?.[0];
    if (next && bigramDice(skeleton(t), skeleton(next)) > sim + 0.15) shifted.push(where);
  });
}
if (shifted.length) err(`Uthmani ayah reads more like the next Simple ayah (off by one?): ${sample(shifted).join(', ')}`);
if (lowSim.length) warn(`Uthmani and Simple letters differ a lot (${lowSim.length}): ${sample(lowSim).join(', ')}`);
const aKeys = Object.keys(align), wKeys = Object.keys(alignWant);
const extra = aKeys.filter((k) => !alignWant[k]), missing = wKeys.filter((k) => !align[k]);
if (extra.length) err(`align.json marks ${extra.length} ayat whose word counts differ: ${sample(extra).join(', ')}`);
if (missing.length) warn(`align.json misses ${missing.length} ayat whose word counts match: ${sample(missing).join(', ')}`);
if (aKeys.some((k) => !validKey(k))) err(`align.json has invalid keys: ${aKeys.filter((k) => !validKey(k)).slice(0, 5).join(', ')}`);
info(`114 surahs; ${aKeys.length} ayat (${((100 * aKeys.length) / 6236).toFixed(1)}%) aligned word for word; no ayah shifted`);

// =========================================================================
// 4. Study: word by word + tafsir
// =========================================================================
begin('Study: word by word + tafsir (public/data/study)');
const study = readJson(join(PUB, 'study', 'index.json'));
if (!Array.isArray(study.groups) || study.groups.length !== 115) err(`groups has ${study.groups?.length} entries, expected 115 (index 0 unused)`);
const groupOf = new Map();
for (let n = 1; n <= 114; n++) {
  const g = study.groups[n];
  if (!Number.isInteger(g) || g < 0) err(`groups[${n}] = ${g}`);
  else groupOf.set(n, g);
}
const groups = [...new Set(groupOf.values())].sort((a, b) => a - b);
const studyFiles = new Set(readdirSync(join(PUB, 'study')));
const wbwStats = { words: 0, emptyAr: 0, emptyTl: 0, emptyEn: 0, countDiff: [] };
const tafsirStats = {};
for (const kind of ['wbw', ...study.tafsir.map((l) => `tafsir-${l}`)]) {
  for (const g of groups) {
    const f = `${kind}-${g}.json`;
    studyFiles.delete(f);
    if (!existsSync(join(PUB, 'study', f))) { err(`${f} missing`); continue; }
    const d = readJson(join(PUB, 'study', f));
    const want = [...groupOf].filter(([, gg]) => gg === g).map(([n]) => String(n));
    const have = Object.keys(d);
    if (want.join() !== have.sort((a, b) => a - b).join()) err(`${f}: surahs ${have.join(',')}, expected ${want.join(',')}`);
    for (const ns of have) {
      const n = Number(ns);
      if (kind === 'wbw') {
        const ayat = Object.keys(d[ns]).map(Number).sort((a, b) => a - b);
        if (ayat.length !== AYAHS[n - 1] || ayat.some((a, i) => a !== i + 1)) err(`wbw surah ${n}: ayat ${ayat.length}, expected 1..${AYAHS[n - 1]}`);
        for (const a of ayat) {
          const words = d[ns][a];
          if (!Array.isArray(words) || !words.length) { err(`wbw ${n}:${a}: no words`); continue; }
          for (const w of words) {
            if (!Array.isArray(w) || w.length !== 3 || w.some((x) => typeof x !== 'string')) { err(`wbw ${n}:${a}: bad word ${JSON.stringify(w)}`); continue; }
            wbwStats.words++;
            if (!w[0]) wbwStats.emptyAr++;
            if (!w[1]) wbwStats.emptyTl++;
            if (!w[2]) wbwStats.emptyEn++;
            for (const x of w) for (const [re, what] of JUNK) if (re.test(x)) warn(`wbw ${n}:${a}: ${what} in "${x}"`);
          }
          const u = uthmani[n]?.[a - 1];
          if (u && realWords(u).length !== words.length) wbwStats.countDiff.push(`${n}:${a} (${words.length} vs ${realWords(u).length})`);
        }
      } else {
        const lang = kind.slice(7);
        const arr = d[ns];
        const st = (tafsirStats[lang] ??= { ayat: 0, filled: 0, bad: [] });
        if (!Array.isArray(arr)) { err(`${f} surah ${n}: not an array`); continue; }
        if (arr.length !== AYAHS[n - 1] + 1) st.bad.push(`${n} (${arr.length - 1} of ${AYAHS[n - 1]})`);
        for (let a = 1; a <= AYAHS[n - 1]; a++) {
          st.ayat++;
          const t = arr[a];
          if (typeof t === 'string' && t.trim()) {
            st.filled++;
            for (const [re, what] of JUNK) if (re.test(t)) { warn(`tafsir-${lang} ${n}:${a}: ${what}`); break; }
            if (a === 1 || a % 50 === 0) checkScript(`tafsir-${lang} ${n}:${a}`, t, lang, 0.7);
          } else if (t != null && typeof t !== 'string') err(`tafsir-${lang} ${n}:${a}: ${typeof t}`);
        }
      }
    }
  }
}
studyFiles.delete('index.json');
if (studyFiles.size) warn(`unused files in study/: ${[...studyFiles].join(', ')}`);
info(`${groups.length} groups; word by word: ${wbwStats.words} words, ${wbwStats.emptyAr} without Arabic (shown from Uthmani), ${wbwStats.emptyTl} without transliteration, ${wbwStats.emptyEn} without meaning`);
if (wbwStats.emptyTl || wbwStats.emptyEn) warn(`word by word: ${wbwStats.emptyTl} words lack transliteration, ${wbwStats.emptyEn} lack a meaning`);
if (wbwStats.countDiff.length) info(`Quran.com groups words differently from the Uthmani spaces in ${wbwStats.countDiff.length} ayat: ${sample(wbwStats.countDiff).join(', ')}`);
for (const [lang, st] of Object.entries(tafsirStats)) {
  info(`tafsir ${lang}: ${st.filled}/${st.ayat} ayat have text (${((100 * st.filled) / st.ayat).toFixed(1)}%; the rest are covered by a neighbouring ayah's note)`);
  if (st.bad.length) err(`tafsir ${lang}: wrong ayah count for surahs ${sample(st.bad).join(', ')}`);
  if (st.filled / st.ayat < 0.3) warn(`tafsir ${lang}: only ${((100 * st.filled) / st.ayat).toFixed(0)}% of ayat have text`);
}

// =========================================================================
// 5. Hadith books
// =========================================================================
begin('Hadith books (public/data/hadith)');
const books = readJson(join(PUB, 'hadith', 'index.json'));
const bookText = {}; // key -> Map(n -> hadith)
const subNumbers = [];
if (dupes(books.map((b) => b.key)).length) err(`duplicate book keys: ${dupes(books.map((b) => b.key))}`);
for (const b of books) {
  const dir = join(PUB, 'hadith', b.key);
  if (!existsSync(dir)) { err(`${b.key}: folder missing`); continue; }
  const files = new Set(readdirSync(dir));
  const map = new Map();
  bookText[b.key] = map;
  let sum = 0, prevLast = 0;
  const missingLang = Object.fromEntries(b.langs.map((l) => [l, 0]));
  const ids = b.sections.map((s) => s.id);
  if (dupes(ids).length) err(`${b.key}: duplicate section ids ${dupes(ids)}`);
  for (const s of b.sections) {
    sum += s.count;
    checkText(`${b.key} section ${s.id} name`, s.name);
    const f = `${s.id}.json`;
    files.delete(f);
    if (!existsSync(join(dir, f))) { err(`${b.key}/${f} missing`); continue; }
    const list = readJson(join(dir, f));
    if (list.length !== s.count) err(`${b.key}/${f}: ${list.length} hadith, index says ${s.count}`);
    const ns = list.map((h) => h.n);
    if (Math.min(...ns) !== s.first || Math.max(...ns) !== s.last) err(`${b.key}/${f}: numbers ${Math.min(...ns)}–${Math.max(...ns)}, index says ${s.first}–${s.last}`);
    if (s.first <= prevLast) warn(`${b.key} section ${s.id} starts at ${s.first}, before the previous section ended (${prevLast})`);
    prevLast = Math.max(prevLast, s.last);
    for (const h of list) {
      if (typeof h.n !== 'number' || !(h.n > 0)) { err(`${b.key}/${f}: bad number ${h.n}`); continue; }
      if (!Number.isInteger(h.n)) subNumbers.push(`${b.key} ${h.n}`);
      if (map.has(h.n)) err(`${b.key}: hadith ${h.n} appears twice`);
      map.set(h.n, h);
      if (!Array.isArray(h.grades)) err(`${b.key} ${h.n}: grades is not a list`);
      for (const l of b.langs) {
        if (typeof h[l] !== 'string' || !h[l].trim()) { missingLang[l]++; continue; }
        for (const [re, what] of JUNK) if (re.test(h[l])) { warn(`${b.key} ${h.n} ${l}: ${what}`); break; }
      }
      for (const k of Object.keys(h)) if (!['n', 'grades', ...b.langs].includes(k)) warn(`${b.key} ${h.n}: unexpected field ${k}`);
      if (h.ar && h.n % 97 === 0) checkScript(`${b.key} ${h.n}`, h.ar, 'ar');
      if (h.ur && h.n % 97 === 0) checkScript(`${b.key} ${h.n}`, h.ur, 'ur', 0.7);
    }
    if (ns.some((x, i) => i && x <= ns[i - 1])) warn(`${b.key}/${f}: numbers not in ascending order`);
  }
  if (sum !== b.count) err(`${b.key}: sections add up to ${sum}, index count ${b.count}`);
  if (files.size) warn(`${b.key}: files not in the index: ${[...files].join(', ')}`);
  const nums = [...map.keys()].filter(Number.isInteger).sort((a, c) => a - c);
  const gaps = nums.length ? nums[nums.length - 1] - nums[0] + 1 - new Set(nums).size : 0;
  const miss = Object.entries(missingLang).filter(([, c]) => c).map(([l, c]) => `${l} ${c}`);
  info(`${b.key}: ${map.size} hadith in ${b.sections.length} sections, numbers ${nums[0]}–${nums[nums.length - 1]}${gaps ? ` (${gaps} numbers not present)` : ''}${miss.length ? `; missing text: ${miss.join(', ')}` : ''}`);
  for (const [l, c] of Object.entries(missingLang)) if (c / map.size > 0.02) warn(`${b.key}: ${c} of ${map.size} hadith have no ${l} text`);
}

if (subNumbers.length) info(`${subNumbers.length} hadith carry a sub-number (e.g. ${subNumbers.slice(0, 3).join(', ')}), as in the source edition`);

// =========================================================================
// 6. Bundled JSON (src/data)
// =========================================================================
begin('Bundled verses (src/data/quran.json)');
const qj = readJson(join(SRC, 'data', 'quran.json'));
const trLangs = Object.keys(qj.translators);
let qjBad = 0;
for (const [key, v] of Object.entries(qj.verses)) {
  const where = `quran.json ${key}`;
  if (!validKey(key)) { err(`${where}: invalid key`); continue; }
  const [s, a] = parseKey(key);
  if (v.surah !== s || v.ayah !== a) err(`${where}: surah/ayah fields say ${v.surah}:${v.ayah}`);
  if (v.surahName !== index[s - 1]?.name || v.surahMeaning !== index[s - 1]?.meaning) err(`${where}: surah name "${v.surahName}" / "${v.surahMeaning}" differs from the index`);
  const row = surahs[s]?.[a - 1];
  if (!row) continue;
  const diffs = [];
  if (v.ar !== row[0]) diffs.push('ar');
  if (v.translit !== row[1]) diffs.push('translit');
  for (const l of trLangs) if (v.tr?.[l] !== row[FIELDS.indexOf(l)]) diffs.push(l);
  if (Object.keys(v.tr ?? {}).sort().join() !== [...trLangs].sort().join()) diffs.push(`languages ${Object.keys(v.tr ?? {}).join(',')}`);
  if (diffs.length) { qjBad++; err(`${where}: differs from public/data/quran/${s}.json in ${diffs.join(', ')}`); }
}
info(`${Object.keys(qj.verses).length} verses; ${qjBad ? qjBad + ' differ' : 'all identical'} to the full Qur'an files; translators: ${trLangs.join(', ')}`);

begin('Masjid directory (src/data/masjids-gujarat.json)');
const mj = readJson(join(SRC, 'data', 'masjids-gujarat.json'));
for (const f of ['source', 'licence', 'attribution', 'copyright', 'fetched']) checkText(`masjids.${f}`, mj[f]);
if (dupes(mj.masjids.map((m) => m.id)).length) err(`duplicate ids: ${dupes(mj.masjids.map((m) => m.id))}`);
const seenPlace = new Map();
for (const m of mj.masjids) {
  const where = `masjid ${m.id}`;
  checkText(`${where} name`, m.name);
  checkText(`${where} city`, m.city);
  if (!(m.lat >= 20.0 && m.lat <= 24.8 && m.lng >= 68.0 && m.lng <= 74.6)) err(`${where} (${m.name}): ${m.lat},${m.lng} is outside Gujarat`);
  const osm = /^osm-([nwr])(\d+)$/.exec(m.id);
  const type = { n: 'node', w: 'way', r: 'relation' }[osm?.[1]];
  if (!osm) warn(`${where}: id is not osm-<n|w|r><number>`);
  else if (m.osm !== `https://www.openstreetmap.org/${type}/${osm[2]}`) err(`${where}: link ${m.osm} doesn't match the id`);
  const place = `${m.lat.toFixed(4)},${m.lng.toFixed(4)}`;
  if (seenPlace.has(place)) warn(`${where}: same place as ${seenPlace.get(place)}`);
  seenPlace.set(place, m.id);
}
info(`${mj.masjids.length} masjids in ${new Set(mj.masjids.map((m) => m.city)).size} cities: ${[...new Set(mj.masjids.map((m) => m.city))].join(', ')}`);

begin('Demo khutbah (src/data/demo-khutbah.json)');
const demo = readJson(join(SRC, 'data', 'demo-khutbah.json'));
const dLangs = Object.keys(demo.summary);
for (const l of dLangs) {
  checkText(`summary ${l}`, demo.summary[l]);
  checkScript(`summary`, demo.summary[l], l, 0.8);
  if (!Array.isArray(demo.lessons?.[l]) || demo.lessons[l].length !== demo.lessons.en.length) err(`lessons ${l}: ${demo.lessons?.[l]?.length} items, English has ${demo.lessons.en.length}`);
  demo.lessons?.[l]?.forEach((t, i) => { checkText(`lesson ${l} ${i + 1}`, t); checkScript(`lesson ${i + 1}`, t, l, 0.8); });
}
let prevEnd = 0;
demo.segments.forEach((s, i) => {
  const where = `segment ${s.id}`;
  if (s.id !== i + 1) warn(`${where}: id out of sequence at position ${i + 1}`);
  if (!(s.end > s.start)) err(`${where}: end ${s.end} not after start ${s.start}`);
  if (s.start < prevEnd) err(`${where}: starts at ${s.start}, before the previous segment ends (${prevEnd})`);
  prevEnd = s.end;
  checkText(`${where} ar`, s.ar);
  checkScript(where, s.ar, 'ar');
  for (const l of dLangs) { checkText(`${where} ${l}`, s.tr?.[l]); if (s.tr?.[l]) checkScript(where, s.tr[l], l, 0.8); }
});
info(`${demo.segments.length} segments over ${prevEnd} s, languages ${dLangs.join(', ')}`);

begin('Models (public/data/models)');
const onnx = join(PUB, 'models', 'catt_eo.int8.onnx');
if (!existsSync(onnx) || statSync(onnx).size < 1e6) err('catt_eo.int8.onnx missing or too small');
else info(`catt_eo.int8.onnx ${(statSync(onnx).size / 1e6).toFixed(1)} MB`);
if (!existsSync(join(PUB, 'models', 'CATT-LICENSE.txt'))) err('CATT-LICENSE.txt missing');
const lex = readJson(join(PUB, 'models', 'tashkeel-lex.json'));
if (lex.v !== 1) warn(`tashkeel-lex version ${lex.v}`);
let lexBad = 0;
// Keys are foldKey() of what a recogniser writes (src/lib/tashkeel/encode.ts): plain alef, final ة as ه,
// and a final ى may come as ي (موسي → موسى), so both spellings of the key are accepted.
const foldKey = (w) => w.replace(DIAC, '').replace(/[أإآٱ]/g, 'ا').replace(/ة$/, 'ه');
const lexKeys = (w) => [foldKey(w), foldKey(w).replace(/ى$/, 'ي')];
const lexW = [];
for (const [k, v] of Object.entries(lex.w)) if (!lexKeys(v).includes(k)) lexW.push(`${k}→${v}`);
if (lexW.length) warn(`tashkeel-lex: ${lexW.length} words whose spelling doesn't reduce to the key: ${sample(lexW).join(', ')}`);
for (const part of ['b', 'n']) for (const [k, v] of Object.entries(lex[part])) {
  if (!/^[ء-ي]+\|[ء-ي]+$/.test(k) || !Array.isArray(v) || v.length !== 2 || typeof v[0] !== 'string' || typeof v[1] !== 'number') lexBad++;
  else if (!lexKeys(v[0]).some((x) => k.split('|').includes(x))) { lexBad++; if (lexBad < 4) warn(`tashkeel-lex ${part} ${k} → ${v[0]}`); }
}
if (lexBad) err(`tashkeel-lex: ${lexBad} entries whose spelled form doesn't normalise back to the key, or malformed pairs`);
info(`tashkeel-lex: ${Object.keys(lex.w).length} words, ${Object.keys(lex.b).length} + ${Object.keys(lex.n).length} context pairs`);

// =========================================================================
// 7. Hand-written content (src/lib/content, src/lib/library.ts)
// =========================================================================
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@/')) spec = pathToFileURL(join(SRC, spec.slice(2))).href;
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^(\.|file:)/.test(spec) && !/\.\w+$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
  load(url, ctx, next) {
    if (url.endsWith('.json')) return { format: 'module', source: `export default ${readFileSync(fileURLToPath(url), 'utf8')}`, shortCircuit: true };
    return next(url, ctx);
  },
});
const mod = (p) => import(pathToFileURL(join(SRC, 'lib', p)).href);
const [lib, duasM, dhikrM, heartM, calM, knowM, juzM, phraseM, bayanM] = await Promise.all(
  ['library.ts', 'content/duas.ts', 'content/dhikr.ts', 'content/heart.ts', 'content/calendar.ts', 'content/knowledge.ts', 'content/juz.ts', 'content/phrasebook.ts', 'content/bayans.ts'].map(mod),
);

const bukhari = bookText.bukhari, muslim = bookText.muslim;
const bukhariNorm = new Map([...bukhari].map(([n, h]) => [n, new Set(normAr(h.ar ?? '').split(' '))]));
const muslimNorm = [...muslim].map(([n, h]) => [n, normAr(h.ar ?? '')]);
const citeLog = { ok: [], weak: [], gap: [], muslimSeen: [] };
/** Does the cited Bukhari hadith contain this Arabic? Share of the words found. */
function bukhariHas(n, ar) {
  const set = bukhariNorm.get(n);
  if (!set) return null;
  const words = normAr(ar).split(' ').filter((w) => w.length > 1);
  return words.filter((w) => set.has(w) || set.has(w.replace(/^و/, '')) || set.has('و' + w)).length / words.length;
}
function checkCitation(where, src, ar) {
  if (!src) return;
  const bk = [...src.matchAll(/Bukh[aā]r[iī]\s+(\d+)/gi)]
    .filter((m) => !/virtue:[^.;]*$/i.test(src.slice(0, m.index)))
    .map((m) => Number(m[1]));
  const ms = [...src.matchAll(/Muslim\s+(\d+)/gi)].map((m) => Number(m[1]));
  for (const n of bk) {
    if (!bukhari.has(n)) { citeLog.gap.push(`${where}: Bukhari ${n} is not in the local Bukhari text (numbers ${Math.min(...bukhari.keys())}–${Math.max(...bukhari.keys())})`); continue; }
    if (!ar) continue;
    const share = bukhariHas(n, ar);
    if (share >= 0.75) citeLog.ok.push(`${where} → Bukhari ${n}`);
    else {
      // Look for the hadith that does contain it: a number slip is the usual cause.
      let best = [0, 0];
      for (const [m] of bukhariNorm) { const s = bukhariHas(m, ar); if (s > best[1]) best = [m, s]; }
      citeLog.weak.push(`${where}: Bukhari ${n} has ${(share * 100).toFixed(0)}% of the words${best[1] >= 0.75 ? `; Bukhari ${best[0]} has ${(best[1] * 100).toFixed(0)}%` : ''}`);
    }
  }
  if (ms.length && ar) {
    const target = normAr(ar).split(' ').filter((w) => w.length > 1);
    let best = [0, 0];
    for (const [m, t] of muslimNorm) {
      const set = new Set(t.split(' '));
      const s = target.filter((w) => set.has(w)).length / target.length;
      if (s > best[1]) best = [m, s];
    }
    citeLog.muslimSeen.push(`${where}: cites Muslim ${ms.join(', ')}; the wording is ${best[1] >= 0.75 ? `in Sahih Muslim (local no. ${best[0]}, ${(best[1] * 100).toFixed(0)}%)` : `not found in the local Muslim text (best ${(best[1] * 100).toFixed(0)}%)`}`);
  }
}

// --- verse references -------------------------------------------------------
begin('Content: Qur’an references (topics, duas, moods, calendar, knowledge, juz)');
const refs = []; // [where, key]
const passages = []; // [where, keys]
for (const t of lib.TOPICS) {
  t.ayat.forEach((p, i) => passages.push([`topic ${t.slug} ayat ${i + 1}`, p.keys]));
  t.duas.forEach((d, i) => d.quran && passages.push([`topic ${t.slug} dua ${i + 1}`, d.quran.keys]));
}
for (const c of duasM.DUA_CATEGORIES) c.duas.forEach((d, i) => d.quran && passages.push([`duas ${c.slug} ${i + 1}`, d.quran.keys]));
for (const d of calM.SPECIAL_DAYS) d.ayat.forEach((p, i) => passages.push([`calendar ${d.slug} ayat ${i + 1}`, p]));
for (const t of calM.JUMUAH_TOPICS) t.ayat.forEach((p, i) => passages.push([`jumuah ${t.slug} ayat ${i + 1}`, p]));
for (const k of knowM.KNOWLEDGE) (k.ayat ?? []).forEach((p, i) => passages.push([`knowledge ${k.slug} ayat ${i + 1}`, p]));
for (const [where, keys] of passages) {
  keys.forEach((k) => refs.push([where, k]));
  const ps = keys.map(parseKey);
  if (ps.some((p, i) => i && p && ps[i - 1] && (p[0] !== ps[i - 1][0] || p[1] !== ps[i - 1][1] + 1))) err(`${where}: verses ${keys.join(', ')} are not consecutive`);
}
for (const m of heartM.MOODS) if (!validKey(m.verse.key)) err(`mood ${m.slug}: "${m.verse.key}" is not a verse`);
for (const [where, key] of refs) {
  if (!validKey(key)) err(`${where}: "${key}" is not a verse`);
  else if (!qj.verses[key]) err(`${where}: ${key} is not in src/data/quran.json, so it can't be shown (re-run scripts/fetch_quran.py)`);
}
const unused = Object.keys(qj.verses).filter((k) => !refs.some(([, r]) => r === k));
if (unused.length) info(`${unused.length} verses in quran.json aren't referenced by any content (harmless): ${sample(unused, 8).join(', ')}`);
// Knowledge items cite verses in prose ("Qur’an 9:60").
for (const k of knowM.KNOWLEDGE) for (const it of k.items) {
  for (const m of (it.source ?? '').matchAll(/Qur[’']an\s+(\d+)(?::(\d+))?/g)) {
    const s = Number(m[1]), a = m[2] && Number(m[2]);
    if (s < 1 || s > 114 || (a && (a < 1 || a > AYAHS[s - 1]))) err(`knowledge ${k.slug} "${it.title}": "${m[0]}" is not a verse`);
  }
}
// Moods quote the verse: the quote must be part of that verse.
for (const m of heartM.MOODS) {
  const [s, a] = parseKey(m.verse.key) ?? [];
  const full = surahs[s]?.[a - 1]?.[0];
  if (!full) continue;
  const range = /(\d+):(\d+)(?:[–-](\d+))?$/.exec(m.verse.ref);
  const last = range?.[3] ? Number(range[3]) : a;
  const quote = skeleton(m.verse.ar), verse = skeleton(surahs[s].slice(a - 1, last).map((r) => r[0]).join(' '));
  if (!verse.includes(quote)) err(`mood ${m.slug}: quoted Arabic "${m.verse.ar}" is not in ${m.verse.key}`);
  if (!range || `${range[1]}:${range[2]}` !== m.verse.key) err(`mood ${m.slug}: label "${m.verse.ref}" doesn't match key ${m.verse.key}`);
  const name = index[s - 1].name.toLowerCase().replace(/[^a-z]/g, '');
  const label = m.verse.ref.split(' ').slice(0, -1).join(' ').normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
  if (label && bigramDice(label, name) < 0.5) warn(`mood ${m.slug}: label "${m.verse.ref}" vs surah ${s} "${index[s - 1].name}"`);
  checkText(`mood ${m.slug} verse.en`, m.verse.en);
}
// Juz and Sunnah readings.
if (juzM.JUZ.length !== 30) err(`JUZ has ${juzM.JUZ.length} entries`);
juzM.JUZ.forEach((j, i) => {
  if (j.n !== i + 1) err(`juz ${i + 1}: n = ${j.n}`);
  if (`${j.surah}:${j.ayah}` !== JUZ_START[i]) err(`juz ${j.n} starts at ${j.surah}:${j.ayah}, expected ${JUZ_START[i]}`);
  checkText(`juz ${j.n} name`, j.name);
});
for (const r of juzM.SUNNAH_READINGS) {
  if (!(r.surah >= 1 && r.surah <= 114) || (r.ayah && !validKey(`${r.surah}:${r.ayah}`))) err(`reading ${r.id}: ${r.surah}:${r.ayah ?? ''} is not valid`);
}
const kursi = juzM.SUNNAH_READINGS.find((r) => r.id === 'kursi');
if (kursi && `${kursi.surah}:${kursi.ayah}` !== '2:255') err('Ayat al-Kursi is not 2:255');
info(`${refs.length} verse references in ${passages.length} passages (all must be in src/data/quran.json) + ${heartM.MOODS.length} mood verses (opened in the full Qur'an)`);

// --- duas ---------------------------------------------------------------------
begin('Content: hadith duas (library.ts topics + content/duas.ts)');
const hadithDuas = new Map(); // id -> [where, dua]
for (const t of lib.TOPICS) t.duas.forEach((d) => d.hadith && hadithDuas.set(`${d.hadith.id}|topic`, [`topic ${t.slug}`, d.hadith]));
for (const [k, d] of Object.entries(duasM.HD)) hadithDuas.set(`${d.id}|HD.${k}`, [`HD.${k}`, d]);
const byId = new Map();
for (const [, [where, d]] of hadithDuas) {
  checkText(`${where} (${d.id}) ar`, d.ar);
  checkScript(`${where} (${d.id})`, d.ar, 'ar', 0.95);
  checkText(`${where} (${d.id}) translit`, d.translit);
  checkText(`${where} (${d.id}) source`, d.source);
  for (const l of ['en', 'ur', 'hi']) { checkText(`${where} (${d.id}) ${l}`, d.tr?.[l]); if (d.tr?.[l]) checkScript(`${where} (${d.id})`, d.tr[l], l, 0.85); }
  if (d.status !== 'auto-suggested' && d.status !== 'reviewed' && d.status !== 'approved') warn(`${where} (${d.id}): status "${d.status}"`);
  const same = byId.get(d.id);
  if (same && normAr(same.ar) !== normAr(d.ar)) warn(`dua id "${d.id}" is used for two different texts`);
  byId.set(d.id, d);
  checkCitation(`${where} (${d.id})`, d.source, d.ar);
}
const cats = duasM.DUA_CATEGORIES;
if (dupes(cats.map((c) => c.slug)).length) err(`duplicate category slugs: ${dupes(cats.map((c) => c.slug))}`);
cats.forEach((c) => { if (!c.duas.length) err(`category ${c.slug} is empty`); if (c.duas.some((d) => !d)) err(`category ${c.slug} has an undefined dua (a missing HD.* name)`); });
lib.TOPICS.forEach((t) => { if (t.duas.some((d) => !d)) err(`topic ${t.slug} has an undefined dua`); });
const usedHD = new Set(cats.flatMap((c) => c.duas.filter((d) => d?.hadith).map((d) => d.hadith)));
const unusedHD = Object.entries(duasM.HD).filter(([, d]) => !usedHD.has(d)).map(([k]) => k);
if (unusedHD.length) info(`HD duas not placed in any category: ${unusedHD.join(', ')}`);
if (dupes(lib.TOPICS.map((t) => t.slug)).length) err(`duplicate topic slugs: ${dupes(lib.TOPICS.map((t) => t.slug))}`);
for (const t of lib.TOPICS) {
  if (!['feeling', 'moment'].includes(t.kind)) err(`topic ${t.slug}: kind ${t.kind}`);
  if (!/^#[0-9A-Fa-f]{6}$/.test(t.tint)) err(`topic ${t.slug}: tint ${t.tint}`);
  for (const f of ['title', 'emoji', 'intro']) checkText(`topic ${t.slug} ${f}`, t[f]);
}
info(`${byId.size} distinct hadith duas, ${cats.length} categories, ${lib.TOPICS.length} topics`);

// --- dhikr --------------------------------------------------------------------
begin('Content: dhikr library (content/dhikr.ts)');
const OCC = new Set(dhikrM.OCCASIONS.map((o) => o.id));
const D = dhikrM.DHIKR;
if (dupes(D.map((d) => d.id)).length) err(`duplicate ids: ${dupes(D.map((d) => d.id))}`);
for (const d of D) {
  const where = `dhikr ${d.id}`;
  checkText(`${where} name`, d.name);
  checkText(`${where} virtue`, d.virtue);
  checkText(`${where} src`, d.src);
  if (!d.occ.length) err(`${where}: no occasion`);
  for (const o of d.occ) if (!OCC.has(o) || o === 'now') err(`${where}: unknown occasion "${o}"`);
  if (!d.steps.length) err(`${where}: no steps`);
  d.steps.forEach((s, i) => {
    if (!Number.isInteger(s.n) || s.n < 1 || s.n > 1000) err(`${where} step ${i + 1}: count ${s.n}`);
    checkText(`${where} step ${i + 1} ar`, s.ar);
    checkScript(`${where} step ${i + 1}`, s.ar, 'ar', 0.95);
    checkText(`${where} step ${i + 1} tl`, s.tl);
    checkText(`${where} step ${i + 1} en`, s.en);
  });
  checkCitation(where, d.src, d.steps.length === 1 ? d.steps[0].ar : null);
}
const usedOcc = new Set(D.flatMap((d) => d.occ));
for (const o of OCC) if (o !== 'now' && !usedOcc.has(o)) warn(`occasion "${o}" has no dhikr`);
for (const c of dhikrM.COUNTS) if (!(c === Infinity || (Number.isInteger(c) && c > 0))) err(`COUNTS has ${c}`);
const now = dhikrM.forNow(new Date());
for (const o of now) if (!OCC.has(o.occ)) err(`forNow returns unknown occasion ${o.occ}`);
info(`${D.length} dhikr over ${usedOcc.size} occasions; ${D.reduce((a, d) => a + d.steps.length, 0)} lines`);

// --- moods --------------------------------------------------------------------
begin('Content: heart check-in moods (content/heart.ts)');
const M = heartM.MOODS;
if (dupes(M.map((m) => m.slug)).length) err(`duplicate slugs: ${dupes(M.map((m) => m.slug))}`);
for (const m of M) {
  const where = `mood ${m.slug}`;
  if (!heartM.FAMILIES[m.family]) err(`${where}: family ${m.family}`);
  for (const f of ['label', 'title', 'step']) checkText(`${where} ${f}`, m[f]);
  checkText(`${where} dua.ar`, m.dua.ar); checkScript(`${where} dua`, m.dua.ar, 'ar', 0.95);
  for (const f of ['tl', 'en', 'src']) checkText(`${where} dua.${f}`, m.dua[f]);
  checkText(`${where} hadith.en`, m.hadith.en); checkText(`${where} hadith.src`, m.hadith.src);
  if (m.action && !dhikrM.dhikrById(m.action.dhikr)) err(`${where}: action opens dhikr "${m.action.dhikr}", which doesn't exist`);
  checkCitation(`${where} dua`, m.dua.src, m.dua.ar);
  checkCitation(`${where} hadith`, m.hadith.src, null);
}
for (const s of heartM.QUICK_MOODS) if (!heartM.moodBySlug(s)) err(`QUICK_MOODS has "${s}", not a mood`);
for (const f of heartM.FAMILY_ORDER) { if (!heartM.FAMILIES[f]) err(`FAMILY_ORDER has ${f}`); if (!M.some((m) => m.family === f)) warn(`family ${f} has no moods`); }
for (const [f, v] of Object.entries(heartM.FAMILIES)) for (const c of v.sky) if (!/^#[0-9A-Fa-f]{6}$/.test(c)) err(`family ${f}: colour ${c}`);
if (!/^\d{5}$/.test(heartM.HELPLINE.number)) warn(`helpline number "${heartM.HELPLINE.number}"`);
info(`${M.length} moods in ${Object.keys(heartM.FAMILIES).length} families; helpline ${heartM.HELPLINE.name} ${heartM.HELPLINE.number}`);

// --- calendar -----------------------------------------------------------------
begin('Content: Hijri calendar (content/calendar.ts)');
if (calM.HIJRI_MONTHS.length !== 12) err(`${calM.HIJRI_MONTHS.length} months`);
calM.HIJRI_MONTHS.forEach((m, i) => {
  if (m.n !== i + 1) err(`month ${i + 1}: n = ${m.n}`);
  for (const f of ['name', 'ar', 'meaning', 'about']) checkText(`month ${m.n} ${f}`, m[f]);
  checkScript(`month ${m.n}`, m.ar, 'ar', 0.95);
});
const sacred = calM.HIJRI_MONTHS.filter((m) => m.sacred).map((m) => m.n).join();
if (sacred !== '1,7,11,12') err(`sacred months are ${sacred}, expected 1,7,11,12 (Muharram, Rajab, Dhul Qa'dah, Dhul Hijjah)`);
const SD = calM.SPECIAL_DAYS;
if (dupes(SD.map((d) => d.slug)).length) err(`duplicate slugs: ${dupes(SD.map((d) => d.slug))}`);
for (const d of SD) {
  const where = `day ${d.slug}`;
  if (!(d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 30)) err(`${where}: ${d.month}/${d.day}`);
  if (d.days && (!Number.isInteger(d.days) || d.day + d.days - 1 > 30)) err(`${where}: ${d.days} days from day ${d.day} runs past the month`);
  for (const f of ['title', 'why']) checkText(`${where} ${f}`, d[f]);
  if (!d.topics.length) warn(`${where}: no khutbah topics`);
  for (const h of d.hadith) { checkText(`${where} hadith`, h.text); checkText(`${where} hadith source`, h.source); checkCitation(`${where} hadith`, h.source, null); }
}
const fixed = { 'islamic-new-year': [1, 1], ashura: [1, 10], 'eid-al-fitr': [10, 1], 'eid-al-adha': [12, 10], arafah: [12, 9], ramadan: [9, 1] };
for (const [slug, [m, dd]] of Object.entries(fixed)) {
  const d = SD.find((x) => x.slug === slug || x.slug.startsWith(slug));
  if (d && (d.month !== m || d.day !== dd)) err(`${d.slug}: ${d.month}/${d.day}, expected ${m}/${dd}`);
}
// Converter: every special day should come up once within a year, and known dates should land right.
const up = calM.upcomingDays(new Date(2026, 11, 4), 370);
const missingUp = SD.filter((d) => !up.some((u) => u.day.slug === d.slug)).map((d) => d.slug);
if (missingUp.length) err(`upcomingDays (from 4 Dec 2026) never reaches: ${missingUp.join(', ')}`);
const known = [[new Date(2025, 2, 1), 9, 1, 1446], [new Date(2025, 5, 6), 12, 10, 1446], [new Date(2026, 1, 18), 9, 1, 1447]];
for (const [date, m, d, y] of known) {
  const h = calM.toHijri(date);
  if (h.y !== y || h.m !== m || Math.abs(h.d - d) > 1) warn(`toHijri(${date.toDateString()}) = ${h.d}/${h.m}/${h.y}, expected about ${d}/${m}/${y}`);
}
const JT = calM.JUMUAH_TOPICS;
if (dupes(JT.map((t) => t.slug)).length) err(`duplicate Jumu'ah topic slugs: ${dupes(JT.map((t) => t.slug))}`);
for (const t of JT) { checkText(`jumuah ${t.slug} title`, t.title); if (!t.points.length) warn(`jumuah ${t.slug}: no points`); }
for (const s of calM.JUMUAH_SUNNAHS) { checkText(`sunnah "${s.title}" detail`, s.detail); checkText(`sunnah "${s.title}" source`, s.source); checkCitation(`sunnah "${s.title}"`, s.source, null); }
info(`${SD.length} special days, ${JT.length} Jumu'ah topics, ${calM.JUMUAH_SUNNAHS.length} Friday sunnahs; next: ${up.slice(0, 3).map((u) => `${u.day.slug} in ${u.inDays} d`).join(', ')}`);

// --- knowledge ----------------------------------------------------------------
begin('Content: knowledge (content/knowledge.ts)');
const K = knowM.KNOWLEDGE;
if (dupes(K.map((k) => k.slug)).length) err(`duplicate slugs: ${dupes(K.map((k) => k.slug))}`);
for (const k of K) {
  for (const f of ['title', 'icon', 'intro']) checkText(`knowledge ${k.slug} ${f}`, k[f]);
  if (!k.items.length) err(`knowledge ${k.slug}: no items`);
  for (const it of k.items) {
    checkText(`knowledge ${k.slug} "${it.title}" detail`, it.detail);
    if (it.ar) checkScript(`knowledge ${k.slug} "${it.title}"`, it.ar, 'ar', 0.95);
    checkCitation(`knowledge ${k.slug} "${it.title}"`, it.source, it.ar);
  }
}
const names = K.find((k) => /names/i.test(k.slug) || /names/i.test(k.title));
if (names) {
  if (names.items.length !== 99) err(`"${names.title}" lists ${names.items.length} names, expected 99`);
  const ars = names.items.map((x) => normAr(x.ar ?? ''));
  if (dupes(ars).length) err(`names repeated: ${dupes(ars).join(', ')}`);
}
const pillars = K.find((k) => k.slug === 'pillars'), iman = K.find((k) => k.slug === 'iman');
if (pillars && pillars.items.length !== 5) err(`pillars has ${pillars.items.length} items`);
if (iman && iman.items.length !== 6) err(`articles of faith has ${iman.items.length} items`);
info(`${K.length} sections, ${K.reduce((a, k) => a + k.items.length, 0)} items${names ? `; ${names.items.length} names of Allah` : ''}`);

// --- phrasebook + bayans ------------------------------------------------------
begin('Content: khutbah phrasebook + bayans');
const P = phraseM.PHRASES;
if (dupes(P.map((p) => p.ar)).length) err(`duplicate phrases: ${dupes(P.map((p) => p.ar))}`);
for (const p of P) {
  for (const l of ['en', 'ur', 'hi', 'ur-Latn']) { checkText(`phrase "${p.ar.slice(0, 30)}" ${l}`, p.tr[l]); if (p.tr[l]) checkScript(`phrase "${p.ar.slice(0, 30)}"`, p.tr[l], l, 0.85); }
  if (!phraseM.TASHKEEL[p.ar]) warn(`phrase "${p.ar}" has no TASHKEEL entry`);
}
for (const [k, v] of Object.entries(phraseM.TASHKEEL)) {
  const strip = (x) => normAr(x.replace(/[،:]/g, ' '));
  if (strip(v) !== strip(k)) err(`TASHKEEL "${k}": with harakat removed it reads "${strip(v)}"`);
  if (!P.some((p) => p.ar === k)) warn(`TASHKEEL "${k}" has no phrase`);
}
const S = bayanM.SCHOLARS, BT = bayanM.BAYAN_TOPICS;
if (dupes(S.map((s) => s.slug)).length) err(`duplicate scholar slugs`);
if (dupes(BT.map((s) => s.slug)).length) err(`duplicate bayan topic slugs`);
for (const s of S) { for (const f of ['name', 'region', 'known']) checkText(`scholar ${s.slug} ${f}`, s[f]); const u = bayanM.bayanSearchUrl(s, BT[0]); if (!/^https:\/\/(www|m)\.youtube\.com\//.test(u)) err(`scholar ${s.slug}: search link ${u}`); }
for (const t of BT) { for (const f of ['title', 'query', 'why']) checkText(`bayan topic ${t.slug} ${f}`, t[f]); }
for (const t of lib.TOPICS) for (const b of t.bayans) if (b !== demo.id) warn(`topic ${t.slug}: bayan "${b}" is unknown`);
info(`${P.length} phrases, ${Object.keys(phraseM.TASHKEEL).length} with harakat; ${S.length} scholars, ${BT.length} bayan topics`);

// --- citations ----------------------------------------------------------------
begin('Citations checked against the local hadith text');
for (const w of citeLog.weak) warn(w);
for (const g of citeLog.gap) info(`${g} (a gap in the source edition, not a wrong citation)`);
for (const m of citeLog.muslimSeen) (/not found/.test(m) ? warn : info)(m);
info(`${citeLog.ok.length} Arabic texts found in the Bukhari hadith they cite${VERBOSE ? ':\n      ' + citeLog.ok.join('\n      ') : ''}`);
info('Muslim numbers are cited in the Abd al-Baqi scheme; the local Muslim text is numbered differently, so only the wording is checked.');

// =========================================================================
let errors = 0, warns = 0;
for (const [name, r] of report) {
  errors += r.errors.length;
  warns += r.warns.length;
  const mark = r.errors.length ? 'FAIL' : r.warns.length ? 'WARN' : ' OK ';
  console.log(`\n[${mark}] ${name}`);
  for (const m of r.info) console.log(`   · ${m}`);
  for (const m of sample(r.errors, 15)) console.log(`   ✗ ${m}`);
  if (!VERBOSE && r.errors.length > 15) console.log(`   ✗ … ${r.errors.length - 15} more errors (--verbose)`);
  for (const m of sample(r.warns, 12)) console.log(`   ! ${m}`);
  if (!VERBOSE && r.warns.length > 12) console.log(`   ! … ${r.warns.length - 12} more warnings (--verbose)`);
}
console.log(`\n${errors} errors, ${warns} warnings across ${report.size} checks`);
process.exit(errors ? 1 : 0);
