import type { Analysis, SavedKhutbah } from './sessions';
import { JUMUAH_TOPICS } from './content/calendar';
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

const textOf = (k: SavedKhutbah, lang: string) =>
  k.lines.map((l) => l.tr[lang] ?? l.tr.en ?? Object.values(l.tr)[0] ?? '').filter(Boolean);

const versesOf = (k: SavedKhutbah) => k.lines.flatMap((l) => l.verses ?? []);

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

/** Notes built without a network: the imam's own lines (not the fixed formulas), the verses quoted, and a matching Jumu'ah topic. */
export function deviceNotes(k: SavedKhutbah, lang: string): Analysis {
  const own = { ...k, lines: k.lines.filter((l) => !phrasebookTranslate(l.ar)) };
  const lines = textOf(own, lang);
  const verses = versesOf(k);
  const all = lines.join(' ').toLowerCase();
  const COMMON = new Set(['allah', 'being', 'their', 'about', 'every', 'world']);
  const topic = JUMUAH_TOPICS.find((t) => all.includes(t.slug) || t.title.toLowerCase().split(/[:\s,]+/).some((w) => w.length > 4 && !COMMON.has(w) && all.includes(w)));
  let lessons = [
    ...verses.slice(0, 3).map((v) => `${v.tr[lang] ?? v.tr.en} (Qur'an ${v.key})`),
    ...lines.filter((l) => l.length > 40 && !/praise|seek refuge|astray|ask allah/i.test(l)).slice(0, 3),
  ].slice(0, 5);
  // A short or mostly formulaic khutbah: fall back to its lines, then to the matching topic's points.
  if (lessons.length < 2) lessons = [...lessons, ...lines.filter((l) => l.length > 25).slice(0, 3)].slice(0, 3);
  if (lessons.length < 2 && topic) lessons = [...lessons, ...topic.points].slice(0, 3);
  return {
    lang,
    title: topic?.title ?? k.title,
    summary: lines.slice(0, 3).join(' '),
    lessons,
    action: topic ? topic.points[0] : 'Read one of the verses from this khutbah again each day this week, with its meaning.',
    questions: ['Which line from this khutbah stayed with you, and why?', 'What will you do differently before next Friday?'],
    topics: topic ? [topic.slug] : [],
    source: 'device',
  };
}
