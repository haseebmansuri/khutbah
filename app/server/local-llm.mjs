// The free translator: an open model on our own machine, behind any OpenAI-style chat API
// (llama.cpp's llama-server, Ollama, LM Studio, vLLM...). No per-use cost.
// Measured in scripts/bench-mt (2 Dec 2026): Gemma-4-E4B (Apache-2.0) on a laptop CPU is the best
// free option. With the fixed examples below: chrF++ 56 English, 48 Urdu, 41 Hindi, 44 Roman Urdu
// on real khutbah sentences (see scripts/bench-mt/RESULTS.md).
// Run llama-server with one slot per language (-np 4) so each keeps its cached prompt start.
//   LOCAL_LLM_URL=http://localhost:8088/v1      (required to turn it on)
//   LOCAL_LLM_MODEL=gemma-4-e4b                 (optional: the model name the server expects)
//   LOCAL_LLM_TIMEOUT_MS=60000                  (optional)
import { fixTerms } from './terms.mjs';

const URL_ = (process.env.LOCAL_LLM_URL ?? '').replace(/\/$/, '');
export const MODEL = process.env.LOCAL_LLM_MODEL || 'local';
const TIMEOUT = Number(process.env.LOCAL_LLM_TIMEOUT_MS ?? 60_000);
let offUntil = 0;
let lastError = null;

export const configured = () => !!URL_;
export const available = () => configured() && Date.now() >= offUntil;
export const status = () => ({ configured: configured(), available: available(), model: MODEL, lastError });

// How each language is described to the model (the wording that scored best in the benchmark).
const LANGUAGE_NOTES = {
  en: 'English',
  ur: 'Urdu, in Urdu (Nastaliq) script',
  hi: 'Hindi in Devanagari, in the everyday Hindustani that Indian Muslims speak (अल्लाह, नबी, ईमान, नमाज़, क़ुरआन)',
  'ur-Latn': 'Roman Urdu: Urdu written in Latin letters, as Muslims in India and Pakistan type it (for example "Beshak tamam tareefein Allah ke liye hain")',
};

// Four fixed examples per language from the app's phrasebook. They show the model the register
// listeners expect (Roman Urdu went from 29 to 44 chrF++ with them). Because they never change,
// llama-server reuses its cached work for this prompt start, so they add little time.
const EXAMPLE_AR = ['ان الحمد لله نحمده ونستعينه ونستغفره', 'من يهده الله فلا مضل له', 'واشهد ان سيدنا ونبينا ومولانا محمدا عبده ورسوله', 'بسم الله الرحمن الرحيم'];
const EXAMPLES = {
  en: [
    'Indeed, all praise is for Allah. We praise Him, seek His help and ask His forgiveness.',
    'Whomever Allah guides, none can lead astray,',
    'And I bear witness that our master, our Prophet and our guardian Muhammad is His servant and His Messenger.',
    'In the name of Allah, the Most Gracious, the Most Merciful.',
  ],
  ur: [
    'بے شک تمام تعریفیں اللہ کے لیے ہیں، ہم اسی کی حمد کرتے ہیں، اسی سے مدد اور مغفرت مانگتے ہیں۔',
    'جسے اللہ ہدایت دے اسے کوئی گمراہ نہیں کر سکتا،',
    'اور میں گواہی دیتا ہوں کہ ہمارے سردار، ہمارے نبی اور ہمارے آقا محمد ﷺ اس کے بندے اور رسول ہیں۔',
    'اللہ کے نام سے جو بڑا مہربان، نہایت رحم والا ہے۔',
  ],
  hi: [
    'बेशक सारी तारीफ़ अल्लाह के लिए है। हम उसी की तारीफ़ करते हैं, उसी से मदद और माफ़ी माँगते हैं।',
    'जिसे अल्लाह हिदायत दे उसे कोई गुमराह नहीं कर सकता,',
    'और मैं गवाही देता हूँ कि हमारे सरदार, हमारे नबी और हमारे आक़ा मुहम्मद ﷺ उसके बंदे और रसूल हैं।',
    'अल्लाह के नाम से जो बड़ा मेहरबान, निहायत रहम वाला है।',
  ],
  'ur-Latn': [
    'Beshak tamam tareefein Allah ke liye hain. Hum usi ki hamd karte hain, usi se madad aur maghfirat maangte hain.',
    'Jise Allah hidayat de use koi gumraah nahin kar sakta,',
    'Aur main gawahi deta hoon ke hamare sardar, hamare Nabi aur hamare aaqa Muhammad ﷺ uske bande aur Rasool hain.',
    'Allah ke naam se jo bada meherbaan, nihayat reham wala hai.',
  ],
};
const examples = (lang) => (EXAMPLES[lang] ?? []).flatMap((tr, i) => [{ role: 'user', content: EXAMPLE_AR[i] }, { role: 'assistant', content: tr }]);

function system(lang, languageName) {
  return [
    `You translate a live Friday khutbah (Islamic sermon) for the people listening. Translate the Arabic into ${LANGUAGE_NOTES[lang] ?? languageName}.`,
    'The Arabic comes from speech recognition: no harakat, no punctuation, and it may have small recognition mistakes or start or stop mid-sentence. Translate what was said, faithfully, without adding or explaining.',
    'Keep Islamic names and terms as Muslims say them: Allah (never "God"), the Prophet ﷺ after his name or title, Qur\'an, salah, taqwa, Jannah, Jahannam, iman, sunnah, the names of the Companions with "may Allah be pleased with him" when the Arabic says it.',
    'Output only the translation, as one paragraph.',
  ].join('\n');
}

/** Translates one line; returns the text, or null when the model gave nothing. Throws when the server fails. */
export async function translate({ text, lang, languageName }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const r = await fetch(`${URL_}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...(process.env.LOCAL_LLM_MODEL ? { model: MODEL } : {}),
        messages: [
          { role: 'system', content: system(lang, languageName) },
          ...examples(lang),
          { role: 'user', content: text },
        ],
        temperature: 0,
        max_tokens: Math.min(1200, 40 + text.split(/\s+/).length * 6),
        // Thinking models: answer at once (llama.cpp passes this to the chat template).
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
    if (!r.ok) throw new Error(`local model ${r.status}`);
    const j = await r.json();
    lastError = null;
    const out = String(j.choices?.[0]?.message?.content ?? '')
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .trim();
    // A remark about the input instead of a translation ("(No discernible speech detected)"),
    // which small models give for noise or garbled recognition: never show it as a caption.
    if (!out || /^[([][^)\]]*[)\]]\.?$/s.test(out)) return null;
    return fixTerms(out, lang);
  } catch (e) {
    lastError = e.name === 'AbortError' ? 'timeout' : e.message;
    // Not running (connection refused): stop asking for a minute instead of waiting on every line.
    if (e.name !== 'AbortError') offUntil = Date.now() + 60_000;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
