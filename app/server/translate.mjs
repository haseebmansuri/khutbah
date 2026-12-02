// One sentence into one language: translation memory first (instant, free), then a model.
// Free first: the local open model (local-llm.mjs, LOCAL_LLM_URL) when it is set up and
// running; the paid Claude API (ANTHROPIC_API_KEY) only when there is no local model.
// Shared by POST /api/translate (Listen with my phone) and the mosque broadcast (broadcast.mjs).
import { textKey } from './arabic.mjs';
import * as claude from './claude.mjs';
import * as local from './local-llm.mjs';
import { recall, remember } from './store.mjs';

/** The translator in use: the free local model first, then Claude; null when neither is available. */
export function translator() {
  if (local.available()) return { name: local.MODEL, run: (a) => local.translate(a) };
  if (claude.available()) return { name: claude.MODEL, run: (a) => claude.translate(a) };
  return null;
}
export const translatorStatus = () => ({ local: local.status(), claude: claude.status(), using: translator()?.name ?? null });

/** The languages a mosque can offer, with the names the model is given. */
export const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi',
  ur: 'Urdu',
  'ur-Latn': 'Roman Urdu (Urdu in Latin letters)',
  bn: 'Bengali',
  ml: 'Malayalam',
  ta: 'Tamil',
};

/**
 * Returns { text, source } or { error, status } (503: no memory and no model; 502: the model failed or declined).
 */
export async function translateText({ text, lang, languageName, from = 'Arabic', context = [] }) {
  const norm = textKey(text, from);
  // Text with nothing left after normalising (e.g. only punctuation) is never cached.
  const key = norm ? `${from}:${norm}` : '';
  const memo = key ? await recall(key, lang).catch(() => null) : null;
  if (memo) return { text: memo.text, source: 'memory' };
  const model = translator();
  if (!model) return { status: 503, error: 'no translation model: set LOCAL_LLM_URL (free) or ANTHROPIC_API_KEY in app/.env' };
  try {
    const out = await model.run({ text, lang, languageName, from, context });
    if (!out) return { status: 502, error: 'the model declined this line' };
    if (key) await remember(key, lang, out, model.name).catch(() => {});
    return { text: out, source: 'model' };
  } catch {
    return { status: 502, error: 'translation failed' };
  }
}
