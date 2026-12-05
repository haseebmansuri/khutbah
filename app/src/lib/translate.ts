import { API_URL, HAS_SERVER } from './config';

// Translates one line of khutbah speech that is not a Qur'an verse or a known
// khutbah formula (those have verified translations on the device). In the
// published web app this asks Claude through the page's `sample` capability;
// elsewhere it asks the khutbah server, which answers from its translation
// memory or its model (server/claude.mjs). Returns null when no translator is
// reachable, and the app shows the Arabic only.

type Sample = ((input: string, opts?: { modelTier?: string }) => Promise<{ text: string }>) | null;

/** When the server last said it cannot translate (no model): wait before asking again. */
let serverOffUntil = 0;
let caps: { at: number; value: Promise<{ translate: boolean; notes: boolean; memory?: { n: number } } | null> } | null = null;

/** What the khutbah server can do (asked once a minute), so the app doesn't send work it can't take. */
function capabilities() {
  // No server at all (the published web app): nothing to ask.
  if (!HAS_SERVER) return Promise.resolve(null);
  if (!caps || Date.now() - caps.at > 60_000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    caps = {
      at: Date.now(),
      value: fetch(`${API_URL}/api/capabilities`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null), () => null)
        .finally(() => clearTimeout(timer)),
    };
  }
  return caps.value;
}

async function postJson<T>(path: string, payload: unknown, timeoutMs: number): Promise<T | null> {
  if (Date.now() < serverOffUntil) return null;
  const can = await capabilities();
  // Notes need the model. Translation can still come from the server's translation memory.
  if (!can || (path === '/api/notes' && !can.notes) || (path === '/api/translate' && !can.translate && !can.memory?.n)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal });
    if (r.status === 503) serverOffUntil = Date.now() + 60_000;
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    // Server not running or unreachable: try again in a little while. A reply that was only slow
    // (the model busy while the imam speaks fast) is not a server that is off: the next sentences still go.
    if (!ctrl.signal.aborted) serverOffUntil = Date.now() + 15_000;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The khutbah server's translator (translation memory, then its model). */
export async function serverTranslate(text: string, lang: string, languageName: string, context: string[], from: string, best = false): Promise<string | null> {
  const r = await postJson<{ text: string }>('/api/translate', { text, lang, languageName, from, context: context.slice(-4), ...(best ? { best: true } : {}) }, 45_000);
  return r?.text?.trim() || null;
}

/** The khutbah server's notes (summary, lessons, action, questions) for a whole khutbah. */
export function serverNotes(lines: { ar: string; tr?: string; verses?: string[] }[], lang: string, languageName: string) {
  return postJson<{ title: string; summary: string; lessons: string[]; action: string; questions: string[]; topics: string[] }>('/api/notes', { lines, lang, languageName }, 90_000);
}
type ClaudeGlobal = { use?: (name: string) => Promise<unknown> };

let sampler: Promise<Sample> | null = null;

function getSampler(): Promise<Sample> {
  const claude = (globalThis as { claude?: ClaudeGlobal }).claude;
  if (!claude?.use) return Promise.resolve(null);
  sampler ??= claude.use('sample').then((s) => (s as Sample) ?? null, () => null);
  return sampler;
}

export async function translatorAvailable() {
  return (await getSampler()) !== null;
}

// The free public translator, used when neither Claude nor the khutbah server can translate (the
// published web app on a phone in the masjid). One request gives the Urdu and its Roman spelling.
const FREE_LANGS: Record<string, string> = { Arabic: 'ar', English: 'en', Urdu: 'ur', Hindi: 'hi' };
const freeCache = new Map<string, Promise<{ text: string; roman: string } | null>>();

function freeFetch(text: string, sl: string, tl: string) {
  const key = `${sl}|${tl}|${text}`;
  let hit = freeCache.get(key);
  if (!hit) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&dt=rm&q=${encodeURIComponent(text)}`;
    const once = () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10_000);
      return fetch(url, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: unknown) => {
          const rows = Array.isArray(j) && Array.isArray(j[0]) ? (j[0] as unknown[][]) : [];
          const out = rows.filter((r) => typeof r?.[0] === 'string').map((r) => r[0] as string).join('').trim();
          const roman = rows.filter((r) => r?.[0] == null && typeof r?.[2] === 'string').map((r) => r[2] as string).join(' ').trim();
          return out ? { text: out, roman } : null;
        })
        .catch(() => null)
        .finally(() => clearTimeout(timer));
    };
    // A refused or dropped request (a weak signal in the masjid) is tried twice more.
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    hit = once()
      .then((v) => v ?? wait(700).then(once))
      .then((v) => v ?? wait(2000).then(once));
    freeCache.set(key, hit);
    if (freeCache.size > 400) freeCache.delete(freeCache.keys().next().value!);
    hit.then((v) => v ?? freeCache.delete(key));
  }
  return hit;
}

const OTHER_PROPHETS = /\b(Moses|Musa|Jesus|Isa|Abraham|Ibrahim|Noah|Nuh|Joseph|Yusuf|David|Dawud|Solomon|Sulaiman|Sulayman|Jonah|Yunus|Adam|Mary|Maryam|Jacob|Yaqub|Isaac|Ishaq|Ishmael|Ismail|Lot|Lut|Aaron|Harun|Zechariah|Zakariya|Yahya|Elijah|Ilyas|Job|Ayyub|Hud|Salih|Shuaib|Idris|Gabriel|Jibril)\b/g;
/** Whether the nearest name before `at` is a prophet other than Muhammad ﷺ (whose salutation is not ﷺ). Same as server/terms.mjs. */
function otherProphetBefore(all: string, at: number) {
  const before = all.slice(Math.max(0, at - 80), at);
  const other = [...before.matchAll(OTHER_PROPHETS)].pop();
  if (!other || other.index === undefined) return false;
  return !/\b(Prophet|Messenger|Muhammad|Mohammed)\b/i.test(before.slice(other.index + other[0].length));
}

// "विश्वास करते" (believe) is "ईमान लाते" in a khutbah.
const HI_BELIEVE: Record<string, string> = { करते: 'लाते', करता: 'लाता', करती: 'लाती', करो: 'लाओ', करें: 'लाएँ', किया: 'लाए' };
/** Keeps the names a Muslim listener expects (Allah, not God / Khuda / Parmeshwar). */
function islamicTerms(text: string, lang: string) {
  // A salutation said on its own keeps its words; inside a sentence it becomes ﷺ.
  if (lang === 'en' && /^(and )?(may )?(the )?(peace|blessings|God|Allah)[^.]*upon him\.?$/i.test(text.trim())) return text.replace(/\bGod\b/g, 'Allah');
  if (lang === 'en')
    return text
      .replace(/,? may (God|Allah) bless him and grant him peace,?/gi, ' ﷺ')
      .replace(/,? (may )?(God|Allah)[’']s (prayers|blessings) and peace be upon him,?/gi, ' ﷺ')
      .replace(/,? (may )?(the )?(peace and blessings|blessings and peace)( of (God|Allah))? be upon him,?/gi, ' ﷺ')
      .replace(/,? peace be upon him,?/gi, (m: string, at: number, all: string) => (otherProphetBefore(all, at) ? m : ' ﷺ'))
      .replace(/\bGod\b/g, 'Allah');
  if (lang === 'ur') return text.replace(/(^|[^؀-ۿ])خدا(?=[^؀-ۿ]|$)/g, '$1اللہ');
  if (lang === 'hi')
    return text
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
      .replace(/विश्वास (नहीं )?(करते|करता|करती|करो|करें|किया)(?![\u0900-\u097F])/g, (_m: string, neg: string | undefined, v: string) => 'ईमान ' + (neg ?? '') + (HI_BELIEVE[v] ?? v))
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
  if (lang === 'ur-Latn') {
    // The free translator spells Urdu letter by letter; these are the everyday spellings.
    const words: Record<string, string> = {
      ad: 'Allah', khuda: 'Allah', allah: 'Allah', min: 'mein', hay: 'hai', hayn: 'hain', hen: 'hain', kah: 'ke', or: 'aur',
      wah: 'woh', yah: 'yeh', jant: 'jannat', jahnam: 'jahannam', rasol: 'Rasool', nabi: 'Nabi', apane: 'apne', apani: 'apni',
      cunkah: 'kyunke', kion: 'kyun', ejjat: 'izzat', waldin: 'walidain', koshash: 'koshish', shaqs: 'shakhs', ston: 'sutoon',
      tamahin: 'tumhein', jisa: 'jaisa', chahe: 'chahiye', ap: 'aap', hamin: 'hamein',
      jas: 'jis', baniyad: 'buniyad', dalon: 'dilon', dal: 'dil', zandgi: 'zindagi', waqat: 'waqt', zikar: 'zikr', fazal: 'fazl', dita: 'deta', diti: 'deti', ditay: 'dete',
    };
    return text
      .replace(/\bsal[iy]? (ad|allah) al[iy]+a? w[ae]? ?s[ae]?l+[ae]?m\b/gi, 'ﷺ')
      .replace(/[A-Za-z']+/g, (w) => words[w.toLowerCase()] ?? w)
      .replace(/^./, (c) => c.toUpperCase());
  }
  return text;
}

export async function freeTranslate(text: string, lang: string, from = 'Arabic'): Promise<string | null> {
  const sl = FREE_LANGS[from] ?? 'auto';
  const tl = lang === 'ur-Latn' ? 'ur' : lang;
  if (!/^[a-z]{2,3}$/.test(tl)) return null;
  const r = await freeFetch(text, sl, tl);
  if (!r) return null;
  if (lang === 'ur-Latn') return r.roman ? islamicTerms(r.roman, lang) : null;
  return islamicTerms(r.text, lang);
}

/**
 * Fast, then best: with the khutbah server's model, the free translator's line (under a second) is
 * handed to onQuick at once and the model's better one (measured: chrF++ +5 English, +6 Urdu,
 * +13 Hindi, +11 Roman Urdu on real khutbah sentences; scripts/bench-mt) is returned when it comes.
 * Anywhere else this is translateLine.
 */
export async function translateBest(
  text: string,
  languageName: string,
  context: string[],
  from: string,
  lang: string,
  onQuick: (quick: string) => void,
): Promise<string | null> {
  const can = (await getSampler()) ? null : await capabilities();
  if (!can?.translate) return translateLine(text, languageName, context, from, lang);
  let settled = false;
  void freeTranslate(text, lang, from).then((quick) => {
    if (quick && !settled) onQuick(quick);
  });
  const best = await serverTranslate(text, lang, languageName, context, from, true);
  settled = true;
  return best ?? freeTranslate(text, lang, from);
}

export async function translateLine(text: string, languageName: string, context: string[] = [], from = 'Arabic', lang = languageName): Promise<string | null> {
  const sample = await getSampler();
  if (!sample) {
    if (!HAS_SERVER) return freeTranslate(text, lang, from);
    // The laptop's model translates best, but while the imam speaks fast it can fall behind: after
    // 8 s without its answer the free translator's is used, so no sentence waits.
    const server = serverTranslate(text, lang, languageName, context, from);
    const late = new Promise<'late'>((r) => setTimeout(() => r('late'), 8000));
    const first = await Promise.race([server, late]);
    if (first && first !== 'late') return first;
    return (await freeTranslate(text, lang, from)) ?? (first === 'late' ? server : null);
  }
  const prompt = [
    `You translate a Friday khutbah (Islamic sermon) live for a listener in India, like an interpreter.`,
    `Translate the ${from} line below into ${languageName}. It comes from speech recognition, so it may lack punctuation and have slips: use the previous lines to understand it and fix obvious slips silently. A line can be cut mid-sentence; translate what is there naturally.`,
    `Keep Islamic terms the listener knows (Allah, Jannah, taqwa, salah, ﷺ). Do not add commentary, notes or quotes. Reply with the translation only.`,
    context.length ? `Previous lines, for context only:\n${context.slice(-4).join('\n')}` : '',
    `Line:\n${text}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  try {
    const r = await sample(prompt, { modelTier: 'quick' });
    return r.text.trim() || freeTranslate(text, lang, from);
  } catch {
    return freeTranslate(text, lang, from);
  }
}

/**
 * A short tafseer-style explanation of one khutbah line: what it means, the
 * Qur'an or hadith it draws on, and what it asks of the listener.
 */
export async function explainLine(text: string, languageName: string, context: string[] = [], from = 'Arabic'): Promise<string | null> {
  const sample = await getSampler();
  if (!sample) return null;
  const prompt = [
    `A listener in India is following a Friday khutbah and asked what this line means. Explain it in ${languageName}, in plain everyday words, in at most 120 words.`,
    `Cover: what the line means; if it quotes or draws on a Qur'an verse or a well-known hadith, name it (surah and ayah number, or the hadith collection) only when you are sure; and the lesson for the listener.`,
    `Follow mainstream Sunni scholarship (Ibn Kathir, al-Mukhtasar). If you are unsure of a reference, leave it out rather than guess. No headings or markdown.`,
    context.length ? `Earlier lines of the khutbah:\n${context.slice(-4).join('\n')}` : '',
    `Line (${from}, from speech recognition):\n${text}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  try {
    const r = await sample(prompt, { modelTier: 'default' });
    return r.text.trim() || null;
  } catch {
    return null;
  }
}
