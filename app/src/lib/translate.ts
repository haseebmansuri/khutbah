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
export async function serverTranslate(text: string, lang: string, languageName: string, context: string[], from: string): Promise<string | null> {
  const r = await postJson<{ text: string }>('/api/translate', { text, lang, languageName, from, context: context.slice(-4) }, 45_000);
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

export async function translateLine(text: string, languageName: string, context: string[] = [], from = 'Arabic', lang = languageName): Promise<string | null> {
  const sample = await getSampler();
  if (!sample) return serverTranslate(text, lang, languageName, context, from);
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
    return r.text.trim() || null;
  } catch {
    return null;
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
