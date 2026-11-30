import type { Analysis, SavedKhutbah, SavedVerse } from './sessions';
import { JUMUAH_TOPICS, type KhutbahTopic } from './content/calendar';
import { PHRASES } from './content/phrasebook';
import { isolate } from './i18n';
import { phrasebookTranslate } from './phrasebook';
import { serverNotes } from './translate';

// Turns a followed khutbah into notes: a summary, key lessons, one action for
// the week and reflection questions. Uses Claude when the app can reach it
// (the published web app's `sample` capability, or the khutbah server's model),
// otherwise builds simpler notes on the device from the translation and the
// verses quoted.

type SampleFn = { json?: (input: string, opts?: { modelTier?: string }) => Promise<unknown> } & ((input: string, opts?: { modelTier?: string }) => Promise<{ text: string }>);
type ClaudeGlobal = { use?: (name: string) => Promise<unknown> };

async function sampler(): Promise<SampleFn | null> {
  const claude = (globalThis as { claude?: ClaudeGlobal }).claude;
  if (!claude?.use) return null;
  try {
    return ((await claude.use('sample')) as SampleFn) ?? null;
  } catch {
    return null;
  }
}

export async function analyseKhutbah(k: SavedKhutbah, lang: string, languageName: string): Promise<Analysis> {
  const sample = await sampler();
  if (sample) {
    const transcript = k.lines
      .map((l, i) => `${i + 1}. ${l.ar}${l.verses?.length ? ` [Qur'an ${l.verses.map((v) => v.key).join(', ')}]` : ''}\n   ${l.tr.en ?? Object.values(l.tr)[0] ?? ''}`)
      .join('\n');
    const prompt = [
      'You help a Muslim listener in India remember and act on a Friday khutbah they just heard.',
      `Write in ${languageName}. Stay faithful to what the imam said; do not add rulings, hadith or verses that are not in the transcript.`,
      'Reply with JSON only, no code fence: {"title": short title, "summary": 3-4 sentences, "lessons": 3-5 short key lessons, "action": one small practical thing to do this week, "questions": 2-3 reflection questions, "topics": 1-3 one-word topics in English}.',
      `Transcript (Arabic, then English):\n${transcript}`,
    ].join('\n\n');
    try {
      const r = await sample(prompt, { modelTier: 'default' });
      const json = JSON.parse(r.text.replace(/^```(json)?|```$/g, '').trim()) as Omit<Analysis, 'lang' | 'source'>;
      if (json.summary && Array.isArray(json.lessons)) return { ...json, lang, source: 'claude', questions: json.questions ?? [], topics: json.topics ?? [] };
    } catch {
      /* fall through to the server, then the on-device notes */
    }
  }
  const lines = k.lines.map((l) => ({ ar: l.ar, tr: l.tr.en ?? Object.values(l.tr)[0], verses: l.verses?.map((v) => v.key) }));
  const fromServer = await serverNotes(lines, lang, languageName);
  if (fromServer?.summary && Array.isArray(fromServer.lessons)) {
    return { title: fromServer.title, summary: fromServer.summary, lessons: fromServer.lessons, action: fromServer.action, questions: fromServer.questions ?? [], topics: fromServer.topics ?? [], lang, source: 'claude' };
  }
  return deviceNotes(k, lang);
}

// ---- notes made on the device ------------------------------------------------

// The few words the device adds itself, in the listener's language. Written for
// the app, not yet reviewed. bn, ml and ta use English here; the imam's words and
// the verses still come in their own language.
type NoteWords = { quran: string; reread: string; act: string; questions: string[] };
const WORDS: Record<string, NoteWords> = {
  en: {
    quran: 'Qur’an',
    reread: 'Read Qur’an {ref} again each day this week, with its meaning.',
    act: 'Choose one lesson from this khutbah and act on it before next Friday.',
    questions: ['Which line from this khutbah stayed with you, and why?', 'What will you do differently before next Friday?'],
  },
  hi: {
    quran: 'क़ुरआन',
    reread: 'इस हफ़्ते रोज़ क़ुरआन {ref} को उसके मतलब के साथ फिर से पढ़ें।',
    act: 'इस ख़ुत्बे का एक सबक़ चुनें और अगले जुमे से पहले उस पर अमल करें।',
    questions: ['इस ख़ुत्बे की कौन सी बात आपके दिल में रह गई, और क्यों?', 'अगले जुमे से पहले आप क्या अलग करेंगे?'],
  },
  ur: {
    quran: 'قرآن',
    reread: 'اس ہفتے روز قرآن {ref} کو اس کے معنی کے ساتھ دوبارہ پڑھیں۔',
    act: 'اس خطبے کا ایک سبق چنیں اور اگلے جمعہ سے پہلے اس پر عمل کریں۔',
    questions: ['اس خطبے کی کون سی بات آپ کے دل میں رہ گئی، اور کیوں؟', 'اگلے جمعہ سے پہلے آپ کیا مختلف کریں گے؟'],
  },
  'ur-Latn': {
    quran: 'Quran',
    reread: 'Is hafte roz Quran {ref} ko uske maani ke saath dobara padhein.',
    act: 'Is khutbe ka ek sabaq chunein aur agle Jumma se pehle us par amal karein.',
    questions: ['Is khutbe ki kaunsi baat aapke dil mein reh gayi, aur kyun?', 'Agle Jumma se pehle aap kya alag karenge?'],
  },
};
const STOP: Record<string, string> = { ur: '۔', hi: '।' };
const COMMA: Record<string, string> = { ur: '،' };
/** A lesson is a whole sentence with something in it, not "Servants of Allah!". */
const MIN_WORDS = 6;
const MAX_LESSONS = 5;

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
const plain = (s: string) => s.toLowerCase().replace(/[.,;:!?'"“”‘’()[\]«»…\-–—۔،؟।]/g, ' ').replace(/\s+/g, ' ').trim();
const sentencesOf = (s: string) => (s.match(/[^.!?۔।؟]+[.!?۔।؟]*/g) ?? []).map((x) => x.trim()).filter(Boolean);
// Formulas in English that the phrasebook may not have caught (a misheard opening, for example).
const FORMULA = /praise|seek refuge|astray|ask allah|forgiveness for me and for you|i say (these|this)|bear witness/i;

/** The imam's own sentences in the listener's language, in order: whole sentences, without the fixed formulas. */
function ownSentences(k: SavedKhutbah, lang: string) {
  const own = k.lines.map((l, line) => ({ l, line })).filter(({ l }) => Object.keys(l.tr).length && !phrasebookTranslate(l.ar));
  // Lines translated before the listener chose this language: English rather than nothing.
  const use = own.some(({ l }) => l.tr[lang]) ? lang : 'en';
  const formulas = PHRASES.map((p) => plain(p.tr[use] ?? '')).filter(Boolean);
  const seen = new Set<string>();
  return own.flatMap(({ l, line }) =>
    sentencesOf(l.tr[use] ?? '')
      .filter((s) => {
        const p = plain(s);
        if (wordCount(s) < MIN_WORDS || FORMULA.test(s) || formulas.some((f) => f.includes(p)) || seen.has(p)) return false;
        seen.add(p);
        return true;
      })
      .map((text) => ({ text, line })),
  );
}

/** Ayahs quoted together (103:1, 103:2, 103:3) as one passage. */
function groupAyahs(verses: SavedVerse[]) {
  const groups: SavedVerse[][] = [];
  for (const v of verses) {
    const group = groups[groups.length - 1];
    const prev = group?.[group.length - 1];
    const [s, a] = v.key.split(':').map(Number);
    const [ps, pa] = prev ? prev.key.split(':').map(Number) : [0, 0];
    if (prev && s === ps && a === pa + 1) group.push(v);
    else groups.push([v]);
  }
  return groups;
}

/** The ayahs' translations as one sentence: a comma between ayahs, a full stop at the end. */
function joinAyahs(texts: string[], lang: string) {
  return texts
    .map((t, i) => {
      const s = t.trim();
      if (/[.!?۔।؟,،;:]$/.test(s)) return s;
      return s + (i === texts.length - 1 ? (STOP[lang] ?? '.') : (COMMA[lang] ?? ','));
    })
    .join(' ');
}

/**
 * The Qur'an passages quoted, in order. `recited`: the imam recited it as a line
 * of its own (not a few words of a verse inside his own sentence) and it reads as
 * a whole sentence, so "(I swear) by the Time" alone is not. Such a passage is a
 * lesson when it has a translation in the listener's language.
 */
function passagesOf(k: SavedKhutbah, lang: string) {
  const seen = new Set<string>();
  return k.lines.flatMap((l, line) =>
    groupAyahs(l.verses ?? []).flatMap((g) => {
      const last = g[g.length - 1].key.split(':')[1];
      const ref = g.length > 1 ? `${g[0].key}-${last}` : g[0].key;
      if (seen.has(ref)) return [];
      seen.add(ref);
      const text = g.every((v) => v.tr[lang]) ? joinAyahs(g.map((v) => v.tr[lang]), lang) : '';
      const en = g.map((v) => v.tr.en ?? '').join(' ').trim();
      const whole = en ? wordCount(en) >= 10 && /^[("“‘]?[A-Z]/.test(en) : wordCount(text) >= 10;
      const recited = !Object.keys(l.tr).length && whole;
      return [{ ref, key: g[0].key, text, line, recited, lesson: recited && !!text }];
    }),
  );
}

/** Up to `n` items spread over the whole list, so lessons come from the whole khutbah, not only its start. */
function spread<T>(items: T[], n: number) {
  if (items.length <= n) return items;
  return Array.from({ length: n }, (_, i) => items[Math.round((i * (items.length - 1)) / (n - 1))]);
}

// The verses of the opening (khutbat al-hajah) are recited in almost every khutbah, so they
// say nothing about its topic and make a weak "read it again this week".
const OPENING = new Set(['3:102', '4:1', '33:70', '33:71']);
const COMMON = new Set(['allah', 'being', 'their', 'about', 'every', 'world']);

/** The Jumu'ah topic the khutbah is most about: its words (in English) and the verses quoted. */
function topicOf(k: SavedKhutbah) {
  const text = k.lines
    .filter((l) => !phrasebookTranslate(l.ar))
    .map((l) => l.tr.en ?? '')
    .join(' ')
    .toLowerCase();
  const keys = new Set(k.lines.flatMap((l) => l.verses ?? []).map((v) => v.key).filter((key) => !OPENING.has(key)));
  const score = (t: KhutbahTopic) =>
    t.ayat.filter((g) => g.some((key) => keys.has(key))).length +
    (text.includes(t.slug) ? 1 : 0) +
    (t.title.toLowerCase().split(/[:\s,]+/).some((w) => w.length > 4 && !COMMON.has(w) && text.includes(w)) ? 1 : 0);
  let best: { t?: KhutbahTopic; s: number } = { s: 0 };
  for (const t of JUMUAH_TOPICS) if (score(t) > best.s) best = { t, s: score(t) };
  return best.t;
}

/**
 * Notes built without a network, in the listener's language: the imam's own
 * sentences, the passages he recited, one thing to do this week and a matching
 * Jumu'ah topic. When too little was heard the summary and lessons are empty,
 * and the notes screen says so.
 */
export function deviceNotes(k: SavedKhutbah, lang: string): Analysis {
  const w = WORDS[lang] ?? WORDS.en;
  const cite = (ref: string) => (lang === 'ur' ? isolate(ref) : ref);
  const sentences = ownSentences(k, lang);
  const passages = passagesOf(k, lang);
  const lessons = spread(
    [...passages.filter((p) => p.lesson).map((p) => ({ line: p.line, text: `${p.text} (${w.quran} ${cite(p.ref)})` })), ...sentences].sort((a, b) => a.line - b.line),
    MAX_LESSONS,
  ).map((x) => x.text);
  const heard = sentences.length > 0 || lessons.length > 0;
  // Re-reading a verse is only suggested when one was quoted: a recited passage first, then one not from the opening.
  const rank = (p: (typeof passages)[number]) => (p.recited ? 0 : 2) + (OPENING.has(p.key) ? 1 : 0);
  const verse = [...passages].sort((a, b) => rank(a) - rank(b))[0];
  const topic = topicOf(k);
  return {
    lang,
    // Topic titles are in English only.
    title: lang === 'en' && topic ? topic.title : k.title,
    summary: sentences
      .slice(0, 3)
      .map((s) => s.text)
      .join(' '),
    lessons,
    action: verse ? w.reread.replace('{ref}', cite(verse.ref)) : heard ? w.act : '',
    questions: heard ? w.questions : [],
    topics: topic ? [topic.slug] : [],
    source: 'device',
  };
}
