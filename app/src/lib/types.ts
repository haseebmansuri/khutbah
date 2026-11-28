export type ReviewStatus = 'auto-suggested' | 'scholar-reviewed' | 'verified';

export type Reference = {
  type: 'quran' | 'hadith';
  label: string;
  status: ReviewStatus;
  /** Qur'an verse key such as "3:102", used to open the full verse. */
  key?: string;
};

export type Segment = {
  id: number;
  start: number; // seconds
  end: number;
  ar: string;
  tr: Record<string, string>;
  refs?: Reference[];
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
};

export type LiveMessage =
  | { type: 'hello'; session: LiveSession; finals: Segment[]; ended: boolean }
  | { type: 'partial'; id: number; ar: string }
  | { type: 'final'; segment: Segment }
  | { type: 'ended' }
  | { type: 'reset' };
