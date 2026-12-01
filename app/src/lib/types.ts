export type ReviewStatus = 'auto-suggested' | 'scholar-reviewed' | 'verified';

export type Reference = {
  type: 'quran' | 'hadith';
  label: string;
  status: ReviewStatus;
  /** Qur'an verse key such as "3:102", used to open the full verse. */
  key?: string;
};

/** A Qur'an verse heard in a live sentence, with its verified translations (never machine translated). */
export type LiveVerse = { key: string; surahName?: string; tr: Record<string, string> };

export type Segment = {
  id: number;
  start: number; // seconds
  end: number;
  ar: string;
  tr: Record<string, string>;
  refs?: Reference[];
  /** Mosque broadcast: the Arabic as shown, with Qur'an pieces in the verified text. */
  pieces?: { text: string; quran?: true }[];
  /** Mosque broadcast: verses heard in this sentence. */
  verses?: LiveVerse[];
  /** The sentence is (mostly) a recited verse: its verified translation is shown instead of a machine translation. */
  recited?: boolean;
  /** Translation finished (languages missing from `tr` then have no translation). */
  done?: boolean;
};

export type KhutbahSummary = {
  id: string;
  title: string;
  speaker: string;
  mosque: string;
  date: string;
  duration: number;
  languages: string[];
};

export type Khutbah = KhutbahSummary & {
  /** Missing when the app runs without a server (web preview); playback then follows a clock. */
  audioUrl?: string;
  note?: string;
  summary?: Record<string, string>;
  lessons?: Record<string, string[]>;
  segments: Segment[];
};

export type LiveSession = {
  code: string;
  mosque: string;
  title: string;
  languages: string[];
  imam?: string;
  /** Directory entry of the masjid (masjids/[id]). */
  masjidId?: string;
  /** The mosque paused its broadcast. */
  onHold?: boolean;
};

export type LiveMessage =
  | { type: 'hello'; session: LiveSession; finals: Segment[]; ended: boolean }
  | { type: 'partial'; id: number; ar: string }
  | { type: 'final'; segment: Segment }
  | { type: 'ended' }
  | { type: 'reset' }
  | { type: 'tr'; id: number; tr: Record<string, string>; done?: boolean }
  | { type: 'hold'; on: boolean };
