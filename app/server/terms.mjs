// Terminology fixes after a machine translation: the words Muslim listeners expect.
// General-purpose models say "God", "ईश्वर" or "خدا"; a khutbah says Allah.
// Same rules as scripts/bench-mt/glossary.mjs (measured there: +2 chrF++ English on opus-mt).
const OTHER_PROPHETS = /\b(Moses|Musa|Jesus|Isa|Abraham|Ibrahim|Noah|Nuh|Joseph|Yusuf|David|Dawud|Solomon|Sulaiman|Sulayman|Jonah|Yunus|Adam|Mary|Maryam|Jacob|Yaqub|Isaac|Ishaq|Ishmael|Ismail|Lot|Lut|Aaron|Harun|Zechariah|Zakariya|Yahya|Elijah|Ilyas|Job|Ayyub|Hud|Salih|Shuaib|Idris|Gabriel|Jibril)\b/g;
/** Whether the nearest name before `at` (within 80 characters) is a prophet other than Muhammad ﷺ. */
export function otherProphetBefore(all, at) {
  const before = all.slice(Math.max(0, at - 80), at);
  const other = [...before.matchAll(OTHER_PROPHETS)].pop();
  if (!other) return false;
  const tail = before.slice(other.index + other[0].length);
  return !/\b(Prophet|Messenger|Muhammad|Mohammed)\b/i.test(tail);
}

const RULES = {
  en: [
    [/\bthe Messenger of God\b/g, 'the Messenger of Allah'],
    [/\bGod's Messenger\b/g, "Allah's Messenger"],
    [/\bO God\b/g, 'O Allah'],
    [/\bGod(?!-)\b/g, 'Allah'],
    // The salutation after the Prophet's name (salla Allahu alayhi wa sallam), however the model words it.
    [/,? (may )?Allah bless him and grant him peace,?/gi, ' ﷺ'],
    [/,? (may )?Allah[’']s (prayers|blessings) and peace be upon him,?/gi, ' ﷺ'],
    [/,? (may )?(the )?(peace and blessings|blessings and peace|prayers and peace)( of Allah)? be upon him,?/gi, ' ﷺ'],
    [/\b(?:PBUH|SAWS?|s\.a\.w\.s?)\b\.?/gi, 'ﷺ'],
    // ﷺ is for the Prophet Muhammad only: "peace be upon him" after another prophet's name stays as it is.
    [/\bpeace be upon him\b\.?/gi, (m, at, all) => (otherProphetBefore(all, at) ? m : 'ﷺ')],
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
  // A salutation said on its own (the imam's own sentence) keeps its words.
  if (lang === 'en' && /^(and )?(may )?(the )?(peace|blessings|prayers|God|Allah)[^.]*upon him\.?$/i.test(out.trim())) return out.replace(/\bGod\b/g, 'Allah').trim();
  for (const [re, to] of RULES[lang] ?? []) out = out.replace(re, to);
  // "The Prophet, ﷺ, said" reads "The Prophet ﷺ said".
  return out.replace(/,\s*ﷺ\s*,/g, ' ﷺ').replace(/\s+ﷺ/g, ' ﷺ').replace(/\s{2,}/g, ' ').trim();
}
