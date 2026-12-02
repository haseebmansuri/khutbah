// Terminology fixes after a machine translation: the words Muslim listeners expect.
// General-purpose models say "God", "ईश्वर" or "خدا"; a khutbah says Allah.
// Same rules as scripts/bench-mt/glossary.mjs (measured there: +2 chrF++ English on opus-mt).
const RULES = {
  en: [
    [/\bthe Messenger of God\b/g, 'the Messenger of Allah'],
    [/\bGod's Messenger\b/g, "Allah's Messenger"],
    [/\bO God\b/g, 'O Allah'],
    [/\bGod(?!-)\b/g, 'Allah'],
    [/\b(?:peace be upon him|PBUH|SAWS?|s\.a\.w\.s?)\b\.?/gi, 'ﷺ'],
    [/\bKoran\b/g, "Qur'an"],
    [/\bMecca\b/g, 'Makkah'],
    [/\bMedina\b/g, 'Madinah'],
  ],
  ur: [
    [/خداوند/g, 'اللہ'],
    [/خدا(?=[\s،۔!؟]|$)/g, 'اللہ'],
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
