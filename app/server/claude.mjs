// The model, used where it helps: translating the imam's own sentences (Qur'an
// verses and known khutbah formulas never reach it: the app shows verified
// translations for those), and writing the notes after the khutbah.
// Needs ANTHROPIC_API_KEY in app/.env; without it these features report
// themselves unavailable and the app falls back.
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
let client = null;
let offUntil = 0;
let lastError = null;

export const configured = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
export const available = () => configured() && Date.now() >= offUntil;
export const status = () => ({ configured: configured(), available: available(), model: MODEL, lastError });

function api() {
  client ??= new Anthropic();
  return client;
}

/** One request. Returns the text, or null when the model declined. */
async function ask({ system, user, effort, maxTokens, schema }) {
  try {
    const res = await api().beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      // A false-positive safety decline is retried on Anthropic's recommended fallback model, server-side.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // The fixed instructions come first and are cached.
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
      messages: [{ role: 'user', content: user }],
    });
    lastError = null;
    if (res.stop_reason === 'refusal') return null;
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim() || null;
  } catch (e) {
    lastError = e instanceof Anthropic.APIError ? `${e.status ?? ''} ${e.name}`.trim() : e.name;
    // A bad key or missing credentials will not fix itself: stop trying for a while.
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || !(e instanceof Anthropic.APIError)) offUntil = Date.now() + 5 * 60e3;
    throw e;
  }
}

const TRANSLATE_SYSTEM = [
  'You translate a Friday khutbah (Islamic sermon) live for a listener in India, like a mosque interpreter.',
  'Each request gives one line from speech recognition, which may lack punctuation and contain slips: use the previous lines to understand it and fix obvious slips silently. A line can be cut mid-sentence; translate what is there naturally.',
  'Keep Islamic terms the listener knows (Allah, Jannah, taqwa, salah, ﷺ). Where the imam quotes the Qur’an, translate faithfully and do not add verse numbers.',
  'Do not add commentary, notes or quotation marks. Reply with the translation only.',
].join('\n');

/** Translates one line of the khutbah into `languageName`. */
export async function translate({ text, languageName, from = 'Arabic', context = [] }) {
  const user = [
    context.length ? `Previous lines, for context only:\n${context.slice(-4).join('\n')}` : '',
    `Translate this ${from} line into ${languageName}:\n${text}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  // Low effort: this runs while the imam speaks, so speed matters more than depth.
  return ask({ system: TRANSLATE_SYSTEM, user, effort: 'low', maxTokens: 2000 });
}

const NOTES_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    lessons: { type: 'array', items: { type: 'string' } },
    action: { type: 'string' },
    questions: { type: 'array', items: { type: 'string' } },
    topics: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'summary', 'lessons', 'action', 'questions', 'topics'],
  additionalProperties: false,
};

const NOTES_SYSTEM = [
  'You help a Muslim listener in India remember and act on a Friday khutbah they just heard.',
  'Stay faithful to what the imam said: do not add rulings, hadith or verses that are not in the transcript. Qur’an verses in the transcript are marked with their references.',
  'Fields: title (short), summary (3-4 sentences), lessons (3-5 short key lessons), action (one small practical thing to do this week), questions (2-3 reflection questions), topics (1-3 one-word topics in English).',
].join('\n');

/** Notes for a whole khutbah, in `languageName`. */
export async function notes({ transcript, languageName }) {
  const text = await ask({
    system: NOTES_SYSTEM,
    user: `Write the notes in ${languageName}.\n\nTranscript:\n${transcript}`,
    effort: 'medium',
    maxTokens: 16000,
    schema: NOTES_SCHEMA,
  });
  return text ? JSON.parse(text) : null;
}
