// One sentence into one language: translation memory first (instant, free), then a model.
// Free first: the local open model (local-llm.mjs, LOCAL_LLM_URL) when it is set up and
// running; the paid Claude API (ANTHROPIC_API_KEY) only when there is no local model.
// Shared by POST /api/translate (Listen with my phone) and the mosque broadcast (broadcast.mjs).
import { textKey } from './arabic.mjs';
import * as claude from './claude.mjs';
import { freeTranslate } from './free-translate.mjs';
import * as local from './local-llm.mjs';
import { recall, remember } from './store.mjs';

/** The translator in use: the free local model first, then Claude; null when neither is available. */
export function translator() {
  if (local.available()) return { name: local.MODEL, run: (a) => local.translate(a) };
  if (claude.available()) return { name: claude.MODEL, run: (a) => claude.translate(a) };
  return null;
}
export const translatorStatus = () => ({ local: local.status(), claude: claude.status(), using: translator()?.name ?? (FREE ? 'free' : null), free: FREE });

// The free public translator stands in when no model runs, when the model fails, and when it has not
// answered within FREE_AFTER_MS (the imam keeps talking; a late translation is no use to the listener).
// FREE_TRANSLATE=0 turns it off (nothing is then sent outside this server).
const FREE = process.env.FREE_TRANSLATE !== '0';
const FREE_AFTER_MS = Number(process.env.FREE_AFTER_MS ?? 8000);
/** Whether anything can translate: a model, or the free translator. */
export const canTranslate = () => !!translator() || FREE;
/** Whether the free translator may be used (FREE_TRANSLATE is not 0). */
export const freeOn = () => FREE;
export { freeTranslate };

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
export async function translateText({ text, lang, languageName, from = 'Arabic', context = [], best = false }) {
  const norm = textKey(text, from);
  // Text with nothing left after normalising (e.g. only punctuation) is never cached.
  const key = norm ? `${from}:${norm}` : '';
  const memo = key ? await recall(key, lang).catch(() => null) : null;
  if (memo) return { text: memo.text, source: 'memory' };
  const model = translator();
  if (!model && !FREE) return { status: 503, error: 'no translation model: set LOCAL_LLM_URL (free) or ANTHROPIC_API_KEY in app/.env' };
  const viaModel = model ? model.run({ text, lang, languageName, from, context }).catch(() => null) : Promise.resolve(null);
  // best: the caller already shows the free translator's line and waits for the model's better one.
  const first = FREE && !best ? await Promise.race([viaModel, new Promise((ok) => setTimeout(() => ok('late'), FREE_AFTER_MS))]) : await viaModel;
  if (first && first !== 'late') {
    if (key) await remember(key, lang, first, model.name).catch(() => {});
    return { text: first, source: 'model' };
  }
  // The free translator's lines are not remembered; the model's, when it comes late, still is.
  if (first === 'late' && key) void viaModel.then((late) => late && remember(key, lang, late, model.name).catch(() => {}));
  const free = FREE ? await freeTranslate(text, lang, from) : null;
  if (free) return { text: free, source: 'free' };
  const late = first === 'late' ? await viaModel : null;
  if (late) {
    if (key) await remember(key, lang, late, model.name).catch(() => {});
    return { text: late, source: 'model' };
  }
  return { status: 502, error: model ? 'the model declined this line' : 'translation failed' };
}
