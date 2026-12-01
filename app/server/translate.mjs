// One sentence into one language: translation memory first (instant, free), then the model.
// Shared by POST /api/translate (Listen with my phone) and the mosque broadcast (broadcast.mjs).
import { textKey } from './arabic.mjs';
import * as claude from './claude.mjs';
import { recall, remember } from './store.mjs';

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
  if (!claude.available()) return { status: 503, error: 'no translation model: add ANTHROPIC_API_KEY to app/.env' };
  try {
    const out = await claude.translate({ text, languageName, from, context });
    if (!out) return { status: 502, error: 'the model declined this line' };
    if (key) await remember(key, lang, out, claude.MODEL).catch(() => {});
    return { text: out, source: 'model' };
  } catch {
    return { status: 502, error: 'translation failed' };
  }
}
