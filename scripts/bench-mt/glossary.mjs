// Terminology fixes applied after any model: the words Muslim listeners expect.
// Machine translation models trained on general text say "God", "ईश्वर" or "خدا"; a khutbah says Allah.
//   node glossary.mjs <run>   -> out/<run>+glossary.json (scored like any other run)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERE } from './common.mjs';

const RULES = {
  en: [
    [/\bthe Messenger of God\b/g, 'the Messenger of Allah'],
    [/\bGod's Messenger\b/g, "Allah's Messenger"],
    [/\bO God\b/g, 'O Allah'],
    [/\bGod(?!-)\b/g, 'Allah'],
    [/\b(?:peace be upon him|PBUH|SAW|SAWS|s\.a\.w\.s?)\b\.?/gi, 'ﷺ'],
    [/\bProphet Muhammad\b/g, 'Prophet Muhammad'],
    [/\bKoran\b/g, "Qur'an"],
    [/\bMecca\b/g, 'Makkah'],
    [/\bMedina\b/g, 'Madinah'],
  ],
  ur: [
    [/خدا(?=[\s،۔!؟]|$)/g, 'اللہ'],
    [/خداوند/g, 'اللہ'],
  ],
  hi: [
    [/परमेश्वर|ईश्वर|भगवान|परमात्मा/g, 'अल्लाह'],
    [/पैगंबर|पैग़म्बर/g, 'नबी'],
  ],
  'ur-Latn': [
    [/\bKhuda\b/g, 'Allah'],
    [/\bGod\b/g, 'Allah'],
  ],
};

export function fixTerms(text, lang) {
  let out = text;
  for (const [re, to] of RULES[lang] ?? []) out = out.replace(re, to);
  return out.replace(/\s+ﷺ/g, ' ﷺ').replace(/\s{2,}/g, ' ').trim();
}

if (process.argv[1]?.endsWith('glossary.mjs')) {
  const name = process.argv[2];
  const run = JSON.parse(readFileSync(join(HERE, 'out', `${name}.json`), 'utf8'));
  const rows = run.rows.map((r) => ({ ...r, hyp: fixTerms(r.hyp, r.lang) }));
  const changed = rows.filter((r, i) => r.hyp !== run.rows[i].hyp).length;
  writeFileSync(join(HERE, 'out', `${name}+glossary.json`), JSON.stringify({ system: `${run.system} + glossary`, rows }, null, 1));
  console.log(`${name}+glossary: ${changed} of ${rows.length} translations changed`);
}
