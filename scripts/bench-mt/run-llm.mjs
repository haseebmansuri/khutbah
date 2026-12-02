// Translates the test set with a local model served by llama.cpp (llama-server, OpenAI-style API).
// Free: the model runs on this computer. Saves after every sentence and resumes where it stopped.
//   node run-llm.mjs <label> [--port 8088] [--prompt khutbah|plain|gemma] [--shots 0] [--split test|dev|all] [--langs en,ur,hi,ur-Latn]
// -> out/<label>.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { examplesFor, staticExamples } from './examples.mjs';

const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const args = process.argv.slice(2);
const label = args[0];
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? dflt : args[i + 1];
};
const PORT = Number(opt('port', 8088));
// A hosted, OpenAI-compatible API instead of the local server (free tiers: Groq, Gemini, ...).
// The key is read from the environment variable named by --key-env, never from the command line.
const BASE = opt('base', `http://localhost:${PORT}/v1`).replace(/\/$/, '');
const MODEL = opt('model', undefined);
const KEY = process.env[opt('key-env', 'MT_API_KEY')] ?? '';
const PAUSE_MS = Number(opt('pause-ms', 0)); // to stay under a free tier's requests-per-minute limit
const PROMPT = opt('prompt', 'khutbah');
const SHOTS = Number(opt('shots', 0));
const STATIC = Number(opt('static', 0)); // fixed examples per language (cache-friendly)
const SPLIT = opt('split', 'test');
const LANGS = opt('langs', 'en,ur,hi,ur-Latn').split(',');

export const NAMES = {
  en: { name: 'English', code: 'en', note: 'English' },
  ur: { name: 'Urdu', code: 'ur', note: 'Urdu, in Urdu (Nastaliq) script' },
  hi: { name: 'Hindi', code: 'hi', note: 'Hindi in Devanagari, in the everyday Hindustani that Indian Muslims speak (अल्लाह, नबी, ईमान, नमाज़, क़ुरआन)' },
  'ur-Latn': { name: 'Roman Urdu', code: 'ur-Latn', note: 'Roman Urdu: Urdu written in Latin letters, as Muslims in India and Pakistan type it (for example "Beshak tamam tareefein Allah ke liye hain")' },
};

/** The messages for one sentence. */
export function messages(prompt, ar, lang, shots = []) {
  const L = NAMES[lang];
  if (prompt === 'plain') return [{ role: 'user', content: `Translate the following Arabic text into ${L.name}. Output only the translation.\n\n${ar}` }];
  // TranslateGemma: just the text; llama.cpp's template adds its prompt from the language codes
  // passed as chat_template_kwargs (see translate()).
  if (prompt === 'gemma') return [{ role: 'user', content: ar }];
  // 'khutbah': the task as the app has it, with the Islamic terms the listeners expect.
  const system = [
    `You translate a live Friday khutbah (Islamic sermon) for the people listening. Translate the Arabic into ${L.note}.`,
    'The Arabic comes from speech recognition: no harakat, no punctuation, and it may have small recognition mistakes or start or stop mid-sentence. Translate what was said, faithfully, without adding or explaining.',
    'Keep Islamic names and terms as Muslims say them: Allah (never "God"), the Prophet ﷺ after his name or title, Qur\'an, salah, taqwa, Jannah, Jahannam, iman, sunnah, the names of the Companions with "may Allah be pleased with him" when the Arabic says it.',
    'Output only the translation, as one paragraph.',
  ].join('\n');
  const msgs = [{ role: 'system', content: system }];
  for (const s of shots) msgs.push({ role: 'user', content: s.ar }, { role: 'assistant', content: s.tr });
  msgs.push({ role: 'user', content: ar });
  return msgs;
}

async function translate(msgs, words, lang) {
  const local = BASE.includes('localhost');
  // TranslateGemma wants regional codes (plain "ur" came back in Devanagari); it has no Roman Urdu.
  const GEMMA_CODES = { en: 'en', ur: 'ur-PK', hi: 'hi-IN' };
  const kwargs = PROMPT === 'gemma' ? { source_lang_code: 'ar', target_lang_code: GEMMA_CODES[lang] ?? NAMES[lang].code } : { enable_thinking: false };
  const r = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(KEY ? { authorization: `Bearer ${KEY}` } : {}) },
    body: JSON.stringify({
      ...(MODEL ? { model: MODEL } : {}),
      messages: msgs,
      temperature: 0,
      max_tokens: Math.min(1200, 40 + words * 6),
      ...(local ? { chat_template_kwargs: kwargs } : {}),
    }),
  });
  if (r.status === 429) {
    // Free-tier rate limit: wait and try again.
    await new Promise((res) => setTimeout(res, 20_000));
    return translate(msgs, words, lang);
  }
  if (!r.ok) throw new Error(`llama-server ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  return String(j.choices[0].message.content ?? '')
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .trim();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  if (!label || label.startsWith('--')) throw new Error('usage: node run-llm.mjs <label> [options]');
  const items = JSON.parse(readFileSync(join(HERE, 'data', 'testset.json'), 'utf8')).filter((it) => SPLIT === 'all' || (SPLIT === 'real' ? it.domain === 'real' : SPLIT === 'small' ? it.small : it.split === SPLIT));
  // In "small", formulas are only scored for Roman Urdu (the phrasebook covers the others).
  const wanted = (it, l) => SPLIT !== 'small' || it.domain !== 'formula' || l === 'ur-Latn';
  const file = join(HERE, 'out', `${label}.json`);
  const run = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { system: label, rows: [] };
  run.system = label;
  run.config = { prompt: PROMPT, shots: SHOTS, static: STATIC };
  const done = new Set(run.rows.map((r) => `${r.id}|${r.lang}`));
  const todo = items.flatMap((it) => LANGS.filter((l) => it.refs[l] && wanted(it, l) && !done.has(`${it.id}|${l}`)).map((lang) => ({ it, lang })));
  console.log(`${label}: ${todo.length} to translate (${done.size} done)`);
  let n = 0;
  const t0 = Date.now();
  for (const { it, lang } of todo) {
    const shots = [...(STATIC ? staticExamples(lang, STATIC) : []), ...(SHOTS ? examplesFor(it, lang, SHOTS) : [])];
    const t = Date.now();
    let hyp = '';
    try {
      hyp = await translate(messages(PROMPT, it.ar, lang, shots), it.ar.split(' ').length, lang);
    } catch (e) {
      console.error(`  ${it.id} ${lang}: ${e.message}`);
      if (/ECONNREFUSED|fetch failed/.test(e.message)) process.exit(1);
    }
    run.rows.push({ id: it.id, lang, hyp, ms: Date.now() - t });
    if (PAUSE_MS) await new Promise((res) => setTimeout(res, PAUSE_MS));
    writeFileSync(file, JSON.stringify(run, null, 1));
    if (++n % 10 === 0 || n === todo.length) {
      const per = (Date.now() - t0) / n;
      console.log(`  ${n}/${todo.length}  ${(per / 1000).toFixed(1)} s each, ~${Math.round(((todo.length - n) * per) / 60000)} min left   [${lang}] ${hyp.slice(0, 90)}`);
    }
  }
}
