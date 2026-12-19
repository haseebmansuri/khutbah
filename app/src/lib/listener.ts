import { Platform } from 'react-native';

import { ServerRecognition } from '@/lib/server-recognition';

// Speech sources for "Listen with my phone". The microphone source hears the
// imam through the browser's speech recognition (or the phone's own recogniser
// in the app) in ONE continuous session, and marks a sentence at each of the
// imam's pauses without stopping recognition. The sample source plays a short
// recorded-style khutbah so the flow can be tried anywhere.

export type ListenHandlers = {
  partial: (text: string) => void;
  final: (text: string, known?: Record<string, string>) => void;
  error: (message: string) => void;
  ended: () => void;
  /** Microphone loudness from 0 to 1, about ten times a second, where the platform allows it. */
  level?: (v: number) => void;
  /** "reconnecting" while the recogniser is being restarted after a drop; listening carries on. */
  status?: (s: 'listening' | 'reconnecting') => void;
  /** Every recogniser error code (also the harmless ones), for diagnostics. */
  issue?: (code: string) => void;
};
export type Stop = () => void;

/** Languages the imam may speak. Many khutbahs in India are in Arabic with an Urdu or Hindi bayan. */
export const SPEAKER_LANGUAGES = [
  { code: 'ar', label: 'Arabic', locale: 'ar-SA' },
  { code: 'ur', label: 'Urdu', locale: 'ur-IN' },
  { code: 'hi', label: 'Hindi', locale: 'hi-IN' },
  { code: 'en', label: 'English', locale: 'en-IN' },
] as const;
export type SpeakerLanguage = (typeof SPEAKER_LANGUAGES)[number]['code'];

/** A sentence ends when the words stop changing for this long (the imam paused). */
const SENTENCE_PAUSE_MS = 1000;
/** A pause after only a few words is usually a breath inside the sentence: wait longer before ending it. */
const SHORT_SENTENCE_WORDS = 4;
const SHORT_SENTENCE_PAUSE_MS = 2500;
/** No results for this long while the microphone still hears speech: the recogniser has stalled. Restart it. */
const STALL_MS = 6000;
/** Phones have no loudness meter (see phoneBrowser): restart a session that heard words, then nothing for this long. */
const PHONE_STALL_MS = 20000;
/** A repeated final only counts as a duplicate when it is this long (short formulas like "الله اكبر" are really repeated). */
const DUPLICATE_MIN_WORDS = 4;
/** Very long unbroken speech is still cut so translation keeps up; recognition is not stopped. */
const MAX_SENTENCE_WORDS = 45;
/** A recogniser session shorter than this that heard nothing counts as a failed start (for back-off). */
const QUICK_FAIL_MS = 2000;
/** Starts that throw this many times in a row (about a minute of retries) end listening with a message. */
const MAX_START_FAILS = 25;
/** After the server's recogniser failed, the device's own writes the words; the server is tried again after this long, at a pause. */
const SERVER_RETRY_MS = 60_000;
/** The server's stream sent words, then nothing for this long: it hung, so a new one is opened (a quiet sitting between the khutbahs costs one reconnect). */
const SERVER_STALL_MS = 45_000;

type Alt = { transcript: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: Alt }> }) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

/** Set while a console streams to the khutbah server's recogniser (lib/server-recognition) instead of the browser's. */
let serverCtor: RecognitionCtor | null = null;

/** Recognition on the khutbah server for this broadcast (code and console key), or null for the device's own. */
export function useServerRecognition(session: { code: string; key: string } | null) {
  serverCtor = session
    ? (class extends ServerRecognition {
        constructor() {
          super(session!.code, session!.key);
        }
      } as unknown as RecognitionCtor)
    : null;
}

function recognitionCtor(): RecognitionCtor | null {
  return serverCtor ?? deviceRecognitionCtor();
}

/** The device's own recogniser (the browser's, or the phone app's), or null when it has none. */
function deviceRecognitionCtor(): RecognitionCtor | null {
  if (Platform.OS !== 'web') {
    try {
      // The phone's own speech recogniser, with the same shape as the browser's.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('expo-speech-recognition').ExpoWebSpeechRecognition as RecognitionCtor;
    } catch {
      return null;
    }
  }
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null;
}

export const micSupported = () => recognitionCtor() !== null;

/**
 * A phone or tablet browser. There the recogniser must have the microphone to itself: on Android
 * it runs in another process and is silenced while a second stream records (Chromium change
 * 8760252), so no loudness meter is kept open there.
 */
export function phoneBrowser() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

const pageHidden = () => Platform.OS === 'web' && typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** True when the app runs inside another page's frame, such as a preview window. */
export function inFrame() {
  if (Platform.OS !== 'web') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const FRAME_BLOCKED =
  'The microphone can’t be used inside this preview window: the page that shows the app does not let it reach your microphone. Open the app from its own link in Chrome, or use the phone app, and listening works there.';

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access was blocked. Tap the lock or settings icon next to the address, allow the microphone, and start again.',
  'service-not-allowed': 'This browser can’t run speech recognition here. Open the app in Chrome or Edge.',
  'server-ended': 'The khutbah server stopped listening: this broadcast has ended, or it ran for three hours. Start again to carry on.',
  'audio-capture': 'No microphone was found, or another app is using it.',
  network: 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser can’t recognise the language you picked. Try Chrome, or another language for the imam.',
};

/** `measuring`: the loudness meter runs (the desktop stall rule needs it); false when only the microphone is held. */
type Meter = { stop: () => void; measuring?: boolean };

/** Asks for the microphone and, on the web, measures how loud it is so the listener can see it hears sound. */
async function openMicrophone(level?: (v: number) => void, ctx: AudioContext | null = null): Promise<{ meter: Meter | null } | { error: string }> {
  if (Platform.OS !== 'web') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ExpoSpeechRecognitionModule } = require('expo-speech-recognition');
      const r = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      return r.granted ? { meter: null } : { error: 'Allow the microphone and speech recognition for this app in your phone’s settings, then start again.' };
    } catch {
      return { error: 'Speech recognition isn’t available in this build of the app.' };
    }
  }
  const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!media?.getUserMedia) return { error: inFrame() ? FRAME_BLOCKED : 'This browser can’t use the microphone. Open the app in Chrome over a secure (https) link.' };
  let stream: MediaStream;
  try {
    stream = await media.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return { error: MIC_ERRORS['audio-capture'] };
    if (name === 'NotReadableError') return { error: 'The microphone is busy in another app or tab. Close it there and start again.' };
    return { error: inFrame() ? FRAME_BLOCKED : MIC_ERRORS['not-allowed'] };
  }
  const release = () => {
    stream.getTracks().forEach((tr) => tr.stop());
    ctx?.close().catch(() => {});
  };
  // Phones: the stream was only to ask for permission. Holding it open would mute the recogniser.
  if (phoneBrowser()) {
    release();
    return { meter: null };
  }
  if (!level || !ctx) return { meter: { stop: release } };
  try {
    await ctx.resume().catch(() => {});
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      // Speech sits around 0.02 to 0.2 RMS; scale so normal speech fills most of the bar.
      level(Math.min(1, Math.sqrt(sum / buf.length) * 6));
    }, 100);
    return {
      meter: {
        measuring: true,
        stop: () => {
          clearInterval(timer);
          release();
          level(0);
        },
      },
    };
  } catch {
    return { meter: { stop: release } };
  }
}

/** Made while handling the tap, so the browser lets it run. */
function audioContext(): AudioContext | null {
  if (Platform.OS !== 'web') return null;
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const AC = g.AudioContext ?? g.webkitAudioContext;
  try {
    return AC ? new AC() : null;
  } catch {
    return null;
  }
}

/** Errors that no retry can fix: the listener has to act (permission, no microphone, unsupported language). */
const FATAL_ERRORS = new Set(['not-allowed', 'service-not-allowed', 'server-ended', 'audio-capture', 'language-not-supported', 'bad-grammar']);

/**
 * Listens through the microphone until stopped, in one continuous recogniser
 * session. Words appear as they are heard. When the imam pauses, the words
 * since the last pause are handed over as a sentence, but recognition is NOT
 * stopped, so no words are lost or repeated at sentence edges. If the
 * recogniser ends on its own (a network drop, the browser's session limit) it
 * is restarted with a short back-off; only errors the listener must fix
 * (permission, no microphone) end listening.
 */
export function listenWithMic(h: ListenHandlers, speaker: SpeakerLanguage = 'ar'): Stop {
  const Ctor = recognitionCtor();
  if (!Ctor) {
    h.error(inFrame() ? FRAME_BLOCKED : 'Listening through the microphone works in Chrome or Edge, and in the phone app. This browser doesn’t offer speech recognition.');
    h.ended();
    return () => {};
  }
  const locale = SPEAKER_LANGUAGES.find((l) => l.code === speaker)?.locale ?? 'ar-SA';
  let wanted = true;
  let meter: Meter | null = null;
  let rec: Recognition | null = null;
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let watchdog: ReturnType<typeof setInterval> | null = null;
  // This recogniser session: final text per result index (and as received, to spot repeats),
  // the words heard so far, and how many of them were already handed over as sentences.
  let finals: string[] = [];
  let raw: string[] = [];
  let heard: string[] = [];
  let handed = 0;
  let startedAt = 0;
  let lastResultAt = 0;
  let gotWords = false;
  let quickFails = 0;
  // The server's recogniser failed: until this time the device's own is used (see SERVER_RETRY_MS).
  let deviceUntil = 0;
  let onServer = false;
  // Loudness over the last 6 seconds (desktop only), to tell a stalled recogniser from a quiet hall.
  const loud: boolean[] = [];
  const level = h.level
    ? (v: number) => {
        loud.push(v > 0.08);
        if (loud.length > 60) loud.shift();
        h.level?.(v);
      }
    : undefined;
  // The page went to the background and the browser stopped the recogniser: start again on return.
  let hiddenStop = false;
  let offVisible: (() => void) | null = null;

  const clearPause = () => {
    if (pauseTimer) clearTimeout(pauseTimer);
    pauseTimer = null;
  };

  /** Hands over the words since the last sentence, without touching the recogniser. */
  const endSentence = () => {
    clearPause();
    const words = heard.slice(handed);
    handed = Math.max(handed, heard.length);
    h.partial('');
    if (words.length) h.final(words.join(' '));
  };

  const cleanup = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (watchdog) clearInterval(watchdog);
    watchdog = null;
    offVisible?.();
    offVisible = null;
  };

  const finish = (message?: string) => {
    if (!wanted) return;
    wanted = false;
    cleanup();
    endSentence();
    meter?.stop();
    if (message) h.error(message);
    h.ended();
  };

  /** Ends a stuck recogniser and starts a fresh one (onend restarts it; if even onend never comes, start anyway). */
  const restart = (r: Recognition, why: string) => {
    h.issue?.(why);
    endSentence();
    try {
      (r.abort ?? r.stop).call(r);
    } catch {
      /* already ended */
    }
    setTimeout(() => {
      // Not while waiting for the page to come back: that start is already arranged.
      if (wanted && rec === r && !retryTimer && !offVisible) schedule(0);
    }, 1500);
  };

  /**
   * Starts a fresh recogniser after `wait` ms. A start that throws (e.g. on the
   * way back from the background) is retried with back-off, so listening never
   * stops silently; only many failures in a row end it, with a message.
   */
  let startFails = 0;
  const schedule = (wait: number) => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!wanted) return;
      try {
        begin();
      } catch (e) {
        rec = null;
        startFails += 1;
        h.issue?.('start-failed');
        if (startFails >= MAX_START_FAILS) return finish(`Speech recognition couldn’t start again (${(e as Error)?.message ?? e}). Tap Start to try again.`);
        h.status?.('reconnecting');
        schedule(Math.min(3000, 250 * 2 ** startFails));
      }
    }, wait);
  };

  /** In the background the browser stopped listening: start again when the page is back. */
  const whenVisible = () => {
    if (offVisible || typeof document === 'undefined') return;
    h.status?.('reconnecting');
    const on = () => {
      if (pageHidden()) return;
      offVisible?.();
      offVisible = null;
      hiddenStop = false;
      if (wanted && !retryTimer) schedule(0);
    };
    // The end can arrive after the listener is already back: start again at once.
    if (!pageHidden()) {
      hiddenStop = false;
      schedule(0);
      return;
    }
    document.addEventListener('visibilitychange', on);
    offVisible = () => document.removeEventListener('visibilitychange', on);
  };

  const begin = () => {
    retryTimer = null;
    if (!wanted) return;
    // Never two recognisers at once: one left running would hold the phone's microphone.
    const old = rec;
    rec = null;
    if (old) {
      try {
        (old.abort ?? old.stop).call(old);
      } catch {
        /* already ended */
      }
    }
    // The server's recogniser when there is one and it hasn't just failed; otherwise the device's own.
    const device = deviceRecognitionCtor();
    const useServer = !!serverCtor && (Date.now() >= deviceUntil || !device);
    if (serverCtor && useServer !== onServer) h.issue?.(useServer ? 'using-server' : 'using-device');
    onServer = useServer;
    const r = new (useServer ? serverCtor! : (device ?? Ctor))();
    rec = r;
    finals = [];
    raw = [];
    heard = [];
    handed = 0;
    startedAt = Date.now();
    lastResultAt = startedAt;
    gotWords = false;
    r.lang = locale;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      if (rec !== r) return;
      lastResultAt = Date.now();
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res.isFinal) {
          interim += ' ' + res[0].transcript;
          continue;
        }
        // Some recognisers repeat the previous final, or send it again with new words on the end.
        const text = res[0].transcript.trim();
        raw[i] = text;
        let prev = '';
        for (let j = i - 1; j >= 0 && !prev; j--) prev = raw[j] ?? '';
        const long = prev.split(/\s+/).length >= DUPLICATE_MIN_WORDS;
        finals[i] = long && text === prev ? '' : long && text.startsWith(prev + ' ') ? text.slice(prev.length).trim() : text;
      }
      // An interim can also start with the last final again: keep only its new words.
      interim = interim.trim();
      const lastRaw = raw.filter(Boolean).at(-1) ?? '';
      if (lastRaw.split(/\s+/).length >= DUPLICATE_MIN_WORDS && interim.startsWith(lastRaw + ' ')) interim = interim.slice(lastRaw.length);
      else if (lastRaw.split(/\s+/).length >= DUPLICATE_MIN_WORDS && interim === lastRaw) interim = '';
      const words = `${finals.filter(Boolean).join(' ')} ${interim}`.split(/\s+/).filter(Boolean);
      if (words.join(' ') === heard.join(' ')) return;
      heard = words;
      const fresh = heard.slice(handed);
      if (!fresh.length) return;
      if (!gotWords) {
        gotWords = true;
        quickFails = 0;
        h.status?.('listening');
      }
      h.partial(fresh.join(' '));
      clearPause();
      if (fresh.length >= MAX_SENTENCE_WORDS) endSentence();
      else pauseTimer = setTimeout(endSentence, fresh.length >= SHORT_SENTENCE_WORDS ? SENTENCE_PAUSE_MS : SHORT_SENTENCE_PAUSE_MS);
    };
    r.onerror = (e) => {
      if (rec !== r) return;
      h.issue?.(e.error);
      // Silence is normal during a khutbah; a dropped connection is retried in onend.
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      // The server's recogniser is unavailable: the device's own takes over when this one ends (onend).
      if (e.error === 'server-unavailable') {
        if (deviceRecognitionCtor()) deviceUntil = Date.now() + SERVER_RETRY_MS;
        return h.status?.('reconnecting');
      }
      // In the background the browser may refuse the microphone: that is not the listener's doing.
      if (pageHidden()) {
        hiddenStop = true;
        return;
      }
      if (e.error === 'not-allowed' && inFrame()) return finish(FRAME_BLOCKED);
      if (FATAL_ERRORS.has(e.error)) return finish(MIC_ERRORS[e.error] ?? `Speech recognition stopped (${e.error}).`);
      h.status?.('reconnecting');
    };
    r.onend = () => {
      if (rec !== r) return;
      // Words still waiting for a pause belong to the sentence being spoken.
      endSentence();
      if (!wanted) return;
      if (hiddenStop) return whenVisible();
      // Restart at once after a normal session; back off only when starts keep failing.
      const quick = !gotWords && Date.now() - startedAt < QUICK_FAIL_MS;
      quickFails = quick ? quickFails + 1 : 0;
      // Short and capped: every second of waiting is a second of the khutbah not heard.
      const wait = quickFails ? Math.min(3000, 250 * 2 ** quickFails) : 0;
      if (wait) h.status?.('reconnecting');
      schedule(wait);
    };
    r.start();
    startFails = 0;
  };

  // Watchdog: a recogniser that silently stops sending results while the imam is still speaking.
  let stalled: Recognition | null = null;
  const check = () => {
    const r = rec;
    // A recogniser already being restarted is left to end (abort can take a moment).
    if (!wanted || !r || r === stalled || retryTimer || offVisible || pageHidden()) return;
    const quiet = Date.now() - lastResultAt;
    if (serverCtor && !onServer && deviceUntil && Date.now() >= deviceUntil && quiet > 1500) {
      // On the device's recogniser after a server failure: try the server again, at a pause.
      deviceUntil = 0;
      stalled = r;
      restart(r, 'server-retry');
    } else if (onServer) {
      // The server's stream doesn't stop at pauses; only a long silence after words means it hung.
      if (gotWords && quiet > SERVER_STALL_MS) {
        stalled = r;
        restart(r, 'stall');
      }
    } else if (meter?.measuring && level) {
      // Desktop: the meter hears speech (at least 2.5 s of the last 6 s), yet no words for STALL_MS.
      // Without a working meter (it failed to start), the phone rule below applies.
      if (quiet > STALL_MS && loud.filter(Boolean).length >= 25) {
        stalled = r;
        restart(r, 'stall');
      }
    } else if (gotWords && quiet > PHONE_STALL_MS) {
      stalled = r;
      restart(r, 'stall');
    }
  };

  openMicrophone(level, level ? audioContext() : null).then((m) => {
    if ('error' in m) return finish(m.error);
    meter = m.meter;
    if (!wanted) return meter?.stop();
    try {
      begin();
      watchdog = setInterval(check, 1000);
    } catch (e) {
      finish((e as Error).message);
    }
  });

  return () => {
    if (!wanted) return;
    wanted = false;
    cleanup();
    meter?.stop();
    meter = null;
    // The words heard so far end the last sentence; the recogniser's late results are ignored.
    endSentence();
    const r = rec;
    rec = null;
    try {
      r?.stop();
    } catch {
      /* not started */
    }
    h.ended();
  };
}

/** A short khutbah as speech recognition would hear it: plain Arabic, no diacritics. */
export const SAMPLE_KHUTBAH: { ar: string; tr?: Record<string, string> }[] = [
  { ar: 'ان الحمد لله نحمده ونستعينه ونستغفره ونعوذ بالله من شرور انفسنا ومن سيئات اعمالنا',
    tr: { en: 'All praise is for Allah. We praise Him, seek His help and His forgiveness, and we seek refuge in Allah from the evil of ourselves and from our bad deeds.',
      hi: 'सारी तारीफ़ अल्लाह के लिए है। हम उसकी तारीफ़ करते हैं, उसी से मदद और माफ़ी माँगते हैं, और अपने नफ़्स की बुराई और अपने बुरे कामों से अल्लाह की पनाह माँगते हैं।',
      ur: 'تمام تعریفیں اللہ کے لیے ہیں۔ ہم اسی کی حمد کرتے ہیں، اسی سے مدد اور مغفرت مانگتے ہیں، اور اپنے نفس کی برائی اور اپنے برے اعمال سے اللہ کی پناہ مانگتے ہیں۔',
      'ur-Latn': 'Tamam tareefein Allah ke liye hain. Hum usi ki hamd karte hain, usi se madad aur maghfirat maangte hain, aur apne nafs ki burai aur apne bure aamaal se Allah ki panah maangte hain.' } },
  { ar: 'يا ايها الذين امنوا اتقوا الله حق تقاته ولا تموتن الا وانتم مسلمون' },
  { ar: 'عباد الله اوصيكم ونفسي بتقوى الله في السر والعلن',
    tr: { en: 'Servants of Allah, I advise you and myself to have taqwa of Allah, in private and in public.',
      hi: 'अल्लाह के बंदो! मैं तुम्हें और ख़ुद को अल्लाह के तक़वे की नसीहत करता हूँ, छुपकर भी और खुलकर भी।',
      ur: 'اللہ کے بندو! میں تمہیں اور اپنے آپ کو اللہ کے تقویٰ کی نصیحت کرتا ہوں، تنہائی میں بھی اور سب کے سامنے بھی۔',
      'ur-Latn': 'Allah ke bando! Main tumhein aur apne aap ko Allah ke taqwa ki naseehat karta hoon, tanhai mein bhi aur sab ke saamne bhi.' } },
  { ar: 'والعصر ان الانسان لفي خسر الا الذين امنوا وعملوا الصالحات وتواصوا بالحق وتواصوا بالصبر' },
  { ar: 'فاغتنموا اوقاتكم قبل ان يأتي يوم لا ينفع فيه مال ولا بنون',
    tr: { en: 'So make the most of your time before a Day comes when neither wealth nor children will be of any use.',
      hi: 'तो अपने वक़्त की क़द्र करो, इससे पहले कि वह दिन आए जब न माल काम आएगा न औलाद।',
      ur: 'پس اپنے وقت کو غنیمت جانو، اس سے پہلے کہ وہ دن آئے جب نہ مال کام آئے گا نہ اولاد۔',
      'ur-Latn': 'Pas apne waqt ko ghanimat jaano, is se pehle ke woh din aaye jab na maal kaam aayega na aulaad.' } },
  { ar: 'اقول قولي هذا واستغفر الله لي ولكم فاستغفروه انه هو الغفور الرحيم',
    tr: { en: 'I say these words of mine and ask Allah’s forgiveness for me and for you, so ask Him for forgiveness. He is the Forgiving, the Merciful.',
      hi: 'मैं अपनी यह बात कहता हूँ और अपने और तुम्हारे लिए अल्लाह से माफ़ी माँगता हूँ, तो उसी से माफ़ी माँगो। बेशक वही बख़्शने वाला, रहम करने वाला है।',
      ur: 'میں اپنی یہ بات کہتا ہوں اور اپنے اور تمہارے لیے اللہ سے مغفرت مانگتا ہوں، پس اسی سے مغفرت مانگو۔ بے شک وہی بخشنے والا، رحم کرنے والا ہے۔',
      'ur-Latn': 'Main apni yeh baat kehta hoon aur apne aur tumhare liye Allah se maghfirat maangta hoon, pas usi se maghfirat maango. Beshak wohi bakhshne wala, reham karne wala hai.' } },
];

/** Plays the sample from `fromLine`, so a paused sample picks up where it stopped. */
export function listenToSample(h: ListenHandlers, fromLine = 0): Stop {
  let line = fromLine;
  let word = 0;
  const timer = setInterval(() => {
    const cur = SAMPLE_KHUTBAH[line];
    if (!cur) {
      clearInterval(timer);
      h.partial('');
      h.ended();
      return;
    }
    const words = cur.ar.split(' ');
    word++;
    if (word <= words.length) {
      h.partial(words.slice(0, word).join(' '));
    } else {
      h.partial('');
      h.final(cur.ar, cur.tr);
      line++;
      word = 0;
    }
  }, 260);
  return () => clearInterval(timer);
}
