// The free public translator (Google's translate endpoint used by its own web widget: no key, no
// cost), used when the local model is not running or falls behind the imam. Same rules as the
// app's own fallback (app/src/lib/translate.ts freeTranslate): one request gives the Urdu and its
// Roman spelling, and the wording is fixed for a Muslim listener (terms.mjs + the rules below).
import { fixTerms } from './terms.mjs';

const SOURCE = { Arabic: 'ar', English: 'en', Urdu: 'ur', Hindi: 'hi' };

async function fetchOnce(text, sl, tl) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&dt=rm&q=${encodeURIComponent(text)}`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const j = await r.json();
    const rows = Array.isArray(j?.[0]) ? j[0] : [];
    const out = rows.filter((x) => typeof x?.[0] === 'string').map((x) => x[0]).join('').trim();
    const roman = rows.filter((x) => x?.[0] == null && typeof x?.[2] === 'string').map((x) => x[2]).join(' ').trim();
    return out ? { text: out, roman } : null;
  } catch {
    return null;
  }
}

const ROMAN = {
  ad: 'Allah', khuda: 'Allah', allah: 'Allah', min: 'mein', hay: 'hai', hayn: 'hain', hen: 'hain', kah: 'ke', or: 'aur',
  wah: 'woh', yah: 'yeh', jant: 'jannat', jahnam: 'jahannam', rasol: 'Rasool', nabi: 'Nabi', apane: 'apne', apani: 'apni',
  cunkah: 'kyunke', kion: 'kyun', ejjat: 'izzat', waldin: 'walidain', koshash: 'koshish', shaqs: 'shakhs', ston: 'sutoon',
  tamahin: 'tumhein', jisa: 'jaisa', chahe: 'chahiye', ap: 'aap', hamin: 'hamein',
  jas: 'jis', baniyad: 'buniyad', dalon: 'dilon', dal: 'dil', zandgi: 'zindagi', waqat: 'waqt', zikar: 'zikr', fazal: 'fazl', dita: 'deta', diti: 'deti', ditay: 'dete',
};

// "विश्वास करते" (believe) is "ईमान लाते" in a khutbah.
const HI_BELIEVE = { करते: 'लाते', करता: 'लाता', करती: 'लाती', करो: 'लाओ', करें: 'लाएँ', किया: 'लाए' };
export function freeFixes(text, lang) {
  let out = text;
  if (lang === 'en' && !/^(and )?(may )?(the )?(peace|blessings|God|Allah)[^.]*upon him\.?$/i.test(out.trim())) {
    out = out
      .replace(/,? may (God|Allah) bless him and grant him peace,?/gi, ' ﷺ')
      .replace(/,? (may )?(God|Allah)[’']s (prayers|blessings) and peace be upon him,?/gi, ' ﷺ')
      .replace(/,? (may )?(the )?(peace and blessings|blessings and peace)( of (God|Allah))? be upon him,?/gi, ' ﷺ');
  }
  if (lang === 'hi') {
    out = out
      .replace(/,? ?(अल्लाह|भगवान) (उन्हें|उसे) आशीर्वाद (दें|दे)( और (उन्हें|उसे) शांति प्रदान (करें|करे))?,?/g, ' ﷺ')
      .replace(/,? ?(उन पर|उस पर) (शांति|सलाम) और आशीर्वाद (हो|हों),?/g, ' ﷺ')
      .replace(/,? ?शांति और आशीर्वाद (उन पर|उस पर) (हो|हों),?/g, ' ﷺ')
      .replace(/,? ?(उन पर|उस पर) (शांति|सलाम) (हो|हों),?/g, ' अलैहिस्सलाम')
      .replace(/परमेश्वर|ईश्वर|भगवान/g, 'अल्लाह')
      .replace(/(?<![ऀ-ॿ])हे अल्लाह/g, 'ऐ अल्लाह')
      .replace(/हे (तुम|लोगों),? जो विश्वास (करते हो|लाए हो|करते हैं|लाये हो)/g, 'ऐ ईमान वालो')
      .replace(/अविश्वासियों/g, 'काफ़िरों')
      .replace(/अविश्वासी/g, 'काफ़िर')
      .replace(/अविश्वास/g, 'कुफ़्र')
      .replace(/विश्वासघात/g, 'ख़यानत')
      .replace(/विश्वास को धोखा/g, 'भरोसे को धोखा')
      .replace(/विश्वासियों/g, 'ईमान वालों')
      .replace(/विश्वास (नहीं )?(करते|करता|करती|करो|करें|किया)(?![\u0900-\u097F])/g, (_m, neg, v) => 'ईमान ' + (neg ?? '') + (HI_BELIEVE[v] ?? v))
      .replace(/विश्वास/g, 'ईमान')
      .replace(/से प्रार्थना/g, 'से दुआ')
      .replace(/प्रार्थना ही पूजा/g, 'दुआ ही इबादत')
      .replace(/प्रार्थना (स्थापित|कायम|क़ायम)/g, 'नमाज़ क़ायम')
      .replace(/प्रार्थना/g, 'नमाज़')
      .replace(/मूर्ति ?पूजा/g, 'बुत परस्ती')
      .replace(/पूजा/g, 'इबादत')
      .replace(/स्वर्ग(?!ीय)/g, 'जन्नत')
      .replace(/(?<![ऀ-ॿ])नरक/g, 'जहन्नम')
      .replace(/अधर्मी/g, 'गुनहगार')
      .replace(/अधर्म/g, 'गुनाह')
      .replace(/धर्मी/g, 'परहेज़गार')
      .replace(/धर्मात्मा/g, 'नेक')
      .replace(/धर्म/g, 'दीन')
      .replace(/उपवास/g, 'रोज़ा')
      .replace(/क़ुरान|कुरान/g, 'क़ुरआन')
      .replace(/सेवकों/g, 'बंदों');
  }
  if (lang === 'ur-Latn') {
    out = out
      .replace(/\bsal[iy]? (ad|allah) al[iy]+a? w[ae]? ?s[ae]?l+[ae]?m\b/gi, 'ﷺ')
      .replace(/[A-Za-z']+/g, (w) => ROMAN[w.toLowerCase()] ?? w)
      .replace(/^./, (c) => c.toUpperCase());
  }
  return fixTerms(out, lang);
}

/** One line into one language, or null. Tried three times (a dropped request on a weak connection). */
export async function freeTranslate(text, lang, from = 'Arabic') {
  const sl = SOURCE[from] ?? 'auto';
  const tl = lang === 'ur-Latn' ? 'ur' : lang;
  if (!/^[a-z]{2,3}$/.test(tl)) return null;
  let r = await fetchOnce(text, sl, tl);
  for (const wait of [700, 2000]) {
    if (r) break;
    await new Promise((ok) => setTimeout(ok, wait));
    r = await fetchOnce(text, sl, tl);
  }
  if (!r) return null;
  const out = lang === 'ur-Latn' ? r.roman : r.text;
  return out ? freeFixes(out, lang) : null;
}
