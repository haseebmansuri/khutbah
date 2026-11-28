import { Platform } from 'react-native';

// Speech sources for "Listen with my phone". The microphone source hears the
// imam through the browser's speech recognition (or the phone's own recogniser
// in the app), and splits what it hears into lines at the imam's pauses. The
// sample source plays a short recorded-style khutbah so the flow can be tried anywhere.

export type ListenHandlers = {
  partial: (text: string) => void;
  final: (text: string, known?: Record<string, string>) => void;
  error: (message: string) => void;
  ended: () => void;
  /** Microphone loudness from 0 to 1, about ten times a second, where the platform allows it. */
  level?: (v: number) => void;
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

/** A line ends when the words stop changing for this long. */
const LINE_PAUSE_MS = 1300;
/** A very long sentence is split so translation keeps up. */
const MAX_LINE_WORDS = 32;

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

function recognitionCtor(): RecognitionCtor | null {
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
  'audio-capture': 'No microphone was found, or another app is using it.',
  network: 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser can’t recognise the language you picked. Try Chrome, or another language for the imam.',
};

type Meter = { stop: () => void };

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

/**
 * Listens through the microphone until stopped. Words appear as they are
 * heard; a line is closed when the imam pauses, and listening carries on
 * through long silences.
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
  let pending = '';
  let lastFinal = '';
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;
  let restarts: number[] = [];

  const emitFinal = (text: string) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean || clean === lastFinal) return;
    lastFinal = clean;
    h.final(clean);
  };

  // Ending the current recognition makes the browser hand over the words it
  // holds as a finished line; onend then starts a fresh one.
  const closeLine = () => {
    pauseTimer = null;
    if (!pending || !rec) return;
    try {
      rec.stop();
    } catch {
      /* already stopping */
    }
  };

  const finish = (message?: string) => {
    if (!wanted) return;
    wanted = false;
    if (pauseTimer) clearTimeout(pauseTimer);
    meter?.stop();
    if (pending) emitFinal(pending);
    pending = '';
    h.partial('');
    if (message) h.error(message);
    h.ended();
  };

  const begin = () => {
    if (!wanted) return;
    const r = new Ctor();
    rec = r;
    r.lang = locale;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          emitFinal(res[0].transcript);
          pending = '';
        } else interim += res[0].transcript;
      }
      interim = interim.trim();
      if (interim !== pending) {
        pending = interim;
        if (pauseTimer) clearTimeout(pauseTimer);
        pauseTimer = interim ? setTimeout(closeLine, LINE_PAUSE_MS) : null;
        if (interim.split(/\s+/).length >= MAX_LINE_WORDS) closeLine();
      }
      h.partial(pending);
    };
    r.onerror = (e) => {
      // Silence and our own restarts are normal during a khutbah.
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' && inFrame()) return finish(FRAME_BLOCKED);
      finish(MIC_ERRORS[e.error] ?? `Speech recognition stopped (${e.error}).`);
    };
    r.onend = () => {
      if (rec !== r) return;
      // Words the browser was still holding when it stopped belong to the line that just ended.
      if (pending) emitFinal(pending);
      pending = '';
      h.partial('');
      if (!wanted) return h.ended();
      const now = Date.now();
      restarts = restarts.filter((x) => now - x < 10000).concat(now);
      if (restarts.length > 8) return finish('Speech recognition keeps stopping. Check your internet connection and start again.');
      try {
        begin();
      } catch {
        finish('Speech recognition stopped.');
      }
    };
    r.start();
  };

  openMicrophone(h.level, h.level ? audioContext() : null).then((m) => {
    if ('error' in m) return finish(m.error);
    meter = m.meter;
    if (!wanted) return meter?.stop();
    try {
      begin();
    } catch (e) {
      finish((e as Error).message);
    }
  });

  return () => {
    if (!wanted) return;
    wanted = false;
    if (pauseTimer) clearTimeout(pauseTimer);
    meter?.stop();
    meter = null;
    if (pending) emitFinal(pending);
    pending = '';
    h.partial('');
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
