import * as Speech from 'expo-speech';

// Reads translated lines aloud in the listener's language, one after another.
// Uses the phone's own voices (and the browser's on the web), so it works
// offline once the voice is installed. We pick the most natural voice for each
// language, and the listener can choose another in Settings.

type Voice = Speech.Voice;

/** Locales to look for, best first. English prefers British and American voices. */
const LOCALES: Record<string, string[]> = {
  en: ['en-GB', 'en-US', 'en-AU', 'en-IN', 'en'],
  hi: ['hi-IN', 'hi'],
  ur: ['ur-PK', 'ur-IN', 'ur'],
  bn: ['bn-IN', 'bn-BD', 'bn'],
  ml: ['ml-IN', 'ml'],
  ta: ['ta-IN', 'ta-LK', 'ta'],
  ar: ['ar-SA', 'ar'],
};

// Roman Urdu is Urdu written in Latin letters. A voice reading those letters
// sounds foreign, so we read the same line from the Urdu translation with an
// Urdu voice, or from the Hindi one with a Hindi voice (spoken they are nearly the same).
const ROMAN_URDU_ORDER = ['ur', 'hi', 'en'];

let defaultRate = 0.95;
let chosen: Record<string, string> = {};
let cache: Voice[] | null = null;
let loading: Promise<Voice[]> | null = null;

/** Set from Settings, so every screen reads at the listener's chosen speed. */
export function setSpeechRate(rate: number) {
  defaultRate = rate;
}

/** Voices picked in Settings, by language code. */
export function setChosenVoices(v: Record<string, string>) {
  chosen = v;
}

export function loadVoices(): Promise<Voice[]> {
  if (cache) return Promise.resolve(cache);
  // A browser with no voices installed never fires the "voices changed" event expo-speech
  // waits for, so read-aloud would wait forever. After 3 s, go on with the default voice.
  // Voices that arrive later still replace the empty list.
  if (!loading) {
    const real = Speech.getAvailableVoicesAsync().then(
      (v) => (cache = v),
      () => [] as Voice[],
    );
    const giveUp = new Promise<Voice[]>((resolve) => setTimeout(() => resolve([]), 3000));
    loading = Promise.race([real, giveUp]).then((v) => (cache ??= v));
  }
  return loading;
}

const normal = (l: string) => l.replace('_', '-').toLowerCase();

/** Higher is better: neural and online voices sound far more natural than the old built-in ones. */
function score(v: Voice, locales: string[]) {
  const lang = normal(v.language);
  const idx = locales.findIndex((l) => lang === l.toLowerCase() || lang.startsWith(l.toLowerCase() + '-') || l.toLowerCase().startsWith(lang));
  if (idx < 0) return -1;
  let s = 100 - idx * 10;
  if (/natural|neural|online|enhanced|premium|wavenet/i.test(v.name)) s += 40;
  if (/google/i.test(v.name)) s += 25;
  if (v.quality === Speech.VoiceQuality.Enhanced) s += 30;
  if (/compact|espeak/i.test(v.name + v.identifier)) s -= 30;
  return s;
}

/** Installed voices for a language, best first. */
export function voicesFor(lang: string, all: Voice[] = cache ?? []) {
  const locales = LOCALES[lang] ?? [lang];
  return all
    .map((v) => ({ v, s: score(v, locales) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.v);
}

function pick(lang: string) {
  const list = voicesFor(lang);
  return list.find((v) => v.identifier === chosen[lang]) ?? list[0];
}

type EndEvents = Pick<Speech.SpeechOptions, 'onDone' | 'onStopped' | 'onError'>;

function say(text: string, lang: string, rate: number, events?: EndEvents) {
  const voice = pick(lang);
  Speech.speak(text, { language: voice?.language ?? LOCALES[lang]?.[0] ?? lang, voice: voice?.identifier, rate, ...events });
}

/** Which language's text and voice will be used to read a translation aloud. */
export function readingLanguage(lang: string, available: (code: string) => boolean = () => true) {
  if (lang !== 'ur-Latn') return lang;
  return ROMAN_URDU_ORDER.find((l) => available(l) && (l === 'en' || voicesFor(l).length > 0)) ?? 'en';
}

/**
 * Reads one translated line aloud. Pass all its translations: for Roman Urdu
 * we read the Urdu or Hindi version, which a native voice can pronounce.
 */
/** Counts stopSpeaking() calls, so reading queued while the voices were still loading is dropped after a Stop. */
let generation = 0;

export async function speakTranslation(tr: Record<string, string> | undefined, lang: string, rate = defaultRate) {
  if (!tr) return;
  const asked = generation;
  await loadVoices();
  if (asked !== generation) return;
  const part = textToRead(tr, lang);
  if (part) say(part.text, part.voice, rate);
}

/** The text of a translated line to read, and the language of the voice to read it with. */
function textToRead(tr: Record<string, string>, lang: string) {
  const use = readingLanguage(lang, (code) => !!tr[code]);
  const text = tr[use] || tr[lang] || tr.en;
  return text ? { text, voice: tr[use] ? use : 'en' } : null;
}

/**
 * Reads several translated lines one after another, then calls `onEnd` once:
 * when the last line has been read, or reading was stopped. Screens use it to
 * turn their "Stop reading" button back.
 */
export async function speakTranslations(lines: (Record<string, string> | undefined)[], lang: string, onEnd?: () => void, rate = defaultRate) {
  const asked = generation;
  await loadVoices();
  // Stopped (or the screen closed) while the voices loaded: read nothing.
  if (asked !== generation) return onEnd?.();
  const parts = lines.flatMap((tr) => {
    const p = tr && textToRead(tr, lang);
    return p ? [p] : [];
  });
  let ended = false;
  let quiet = 0;
  // Some browsers drop the end event of a long queue, so also check every 2 s
  // whether anything is still being read (twice, to ride over the gap between lines).
  const check = setInterval(() => {
    Speech.isSpeakingAsync().then((on) => {
      quiet = on ? 0 : quiet + 1;
      if (quiet >= 2) end();
    }, end);
  }, 2000);
  function end() {
    if (ended) return;
    ended = true;
    clearInterval(check);
    onEnd?.();
  }
  if (!parts.length) return end();
  parts.forEach((p, i) => say(p.text, p.voice, rate, i === parts.length - 1 ? { onDone: end, onStopped: end, onError: end } : undefined));
}

/** Reads text that only exists in one language. */
export async function speakLine(text: string, lang: string, rate = defaultRate) {
  if (!text) return;
  const asked = generation;
  await loadVoices();
  if (asked !== generation) return;
  say(text, lang === 'ur-Latn' ? 'en' : lang, rate);
}

export function stopSpeaking() {
  generation += 1;
  Speech.stop().catch(() => {});
}

export function pauseSpeaking() {
  Speech.pause().catch(() => {});
}

export function resumeSpeaking() {
  Speech.resume().catch(() => {});
}
