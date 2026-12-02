// Builds the translation test set from verified texts already in the app (no paid data):
//   hadith  : Arabic hadith with their English (Nawawi, Qudsi, Dehlawi: complete translations)
//             and Urdu (Bukhari, Muslim: the Urdu translates the whole text, chain included).
//   quran   : verses with their English, Urdu and Hindi translations.
//   formula : the app's phrasebook (khutbah formulas) in en, ur, hi and Roman Urdu (ur-Latn).
// The Arabic is turned into what the speech recogniser gives the translator: no harakat,
// no Qur'anic marks, no punctuation. Sampling is seeded, so the set is the same on every run.
// Split: "dev" (for tuning prompts and glossaries) and "test" (only for the final numbers).
//   node build-testset.mjs        -> data/testset.json
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { asHeard, clean, DATA, HERE, read, words } from './common.mjs';

// The phrasebook, transpiled from the app's own TypeScript by the speech bench's loader.
await import(pathToFileURL(join(HERE, '..', 'bench-asr', 'appmatch.mjs')).href);
const { PHRASES } = await import(pathToFileURL(join(HERE, '..', 'bench-asr', '.cache', 'content', 'phrasebook.mjs')).href);

// mulberry32: a small seeded random generator.
let seed = 20261202;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};


const items = [];
const add = (domain, id, ar, refs) => items.push({ id, domain, ar: asHeard(ar), arFull: ar, refs });

// --- Hadith, English: complete translations; up to 80 Arabic words; lengths must agree.
const enHadith = [];
for (const book of ['nawawi', 'qudsi', 'dehlawi']) {
  for (const f of readdirSync(join(DATA, 'hadith', book))) {
    for (const h of read(`hadith/${book}/${f}`)) {
      const ar = clean(h.ar);
      const en = clean(h.en);
      const n = words(asHeard(ar));
      if (!ar || !en || n < 6 || n > 80) continue;
      const ratio = words(en) / n;
      if (ratio < 0.9 || ratio > 2.4) continue;
      enHadith.push({ id: `${book}-${h.n}`, ar, en });
    }
  }
}
for (const h of shuffle(enHadith).slice(0, 75)) add('hadith', h.id, h.ar, { en: h.en });

// --- Hadith, Urdu: Bukhari and Muslim, 8–60 Arabic words, Urdu length must agree.
const urHadith = [];
for (const book of ['bukhari', 'muslim']) {
  for (const f of readdirSync(join(DATA, 'hadith', book))) {
    for (const h of read(`hadith/${book}/${f}`)) {
      const ar = clean(h.ar);
      const ur = clean(h.ur);
      const n = words(asHeard(ar));
      if (!ar || !ur || n < 8 || n > 60) continue;
      const ratio = words(ur) / n;
      if (ratio < 1.0 || ratio > 2.6) continue;
      urHadith.push({ id: `${book}-${h.n}`, ar, ur });
    }
  }
}
for (const h of shuffle(urHadith).slice(0, 65)) add('hadith', h.id, h.ar, { ur: h.ur });

// --- Qur'an: 6–40 words, all three references present.
const verses = [];
for (let s = 1; s <= 114; s++) {
  const q = read(`quran/${s}.json`);
  const at = Object.fromEntries(q.fields.map((k, i) => [k, i]));
  q.verses.forEach((v, i) => {
    const ar = v[at.ar];
    const n = words(asHeard(ar));
    if (n < 6 || n > 40 || !v[at.en] || !v[at.ur] || !v[at.hi]) return;
    verses.push({ id: `q${s}:${i + 1}`, ar, en: v[at.en], ur: v[at.ur], hi: v[at.hi] });
  });
}
for (const v of shuffle(verses).slice(0, 55)) add('quran', v.id, v.ar, { en: v.en, ur: v.ur, hi: v.hi });

// --- Formulas: every phrasebook entry (the app already translates these on the device).
PHRASES.forEach((p, i) => add('formula', `f${i + 1}`, p.ar, { ...p.tr }));

// Split: about a quarter of each domain goes to dev, the rest to test.
const byDomain = {};
for (const it of items) (byDomain[it.domain + Object.keys(it.refs).join()] ??= []).push(it);
for (const group of Object.values(byDomain)) group.forEach((it, i) => (it.split = i % 4 === 0 ? 'dev' : 'test'));
// "small": a fixed part of the test split for the slow models (a 3-4B model takes 15-45 s a
// sentence on this laptop's CPU). Every third hadith, every second verse, and the formulas
// only for Roman Urdu (the phrasebook already covers them in the other languages).
for (const group of Object.values(byDomain)) {
  group.filter((it) => it.split === 'test').forEach((it, i) => (it.small = it.domain === 'formula' || i % (it.domain === 'hadith' ? 3 : 2) === 0));
}

// --- Real khutbah: the imam's own sentences from the three recordings (silver references,
// see data/khutbah-real.json). The closest thing to what the app translates; always tested.
const real = JSON.parse(readFileSync(join(HERE, 'data', 'khutbah-real.json'), 'utf8'));
for (const r of real.items) {
  const { id, ar, ...refs } = r;
  items.push({ id: `real-${id}`, domain: 'real', ar: asHeard(ar), arFull: ar, refs, split: 'test', small: true });
}

writeFileSync(join(HERE, 'data', 'testset.json'), JSON.stringify(items, null, 1));
const count = (split, lang) => items.filter((it) => it.split === split && it.refs[lang]).length;
console.log(`${items.length} items`);
for (const lang of ['en', 'ur', 'hi', 'ur-Latn']) console.log(`  ${lang.padEnd(8)} dev ${String(count('dev', lang)).padStart(3)}  test ${String(count('test', lang)).padStart(3)}`);
for (const d of ['hadith', 'quran', 'formula', 'real']) console.log(`  ${d.padEnd(8)} ${items.filter((it) => it.domain === d).length}`);
