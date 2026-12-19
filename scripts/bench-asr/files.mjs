// The recordings under test. Audio stays outside git (see .gitignore).
import { homedir } from 'node:os';
import { join } from 'node:path';

const DL = process.env.BENCH_AUDIO_DIR ?? join(homedir(), 'Downloads');
const MASJID = process.env.MASJID_AUDIO_DIR ?? join(homedir(), 'OneDrive - Exillar', 'Documents', 'Khutbah app');

export const FILES = [
  { id: 'juma', src: join(DL, 'Khutba e Juma.mp3'), note: 'Friday khutbah; used for end-of-khutbah tests' },
  { id: 'eid', src: join(DL, 'Eid ul Fitr Namaz Khutba - 2026.mp3'), note: 'Eid khutbah (different structure)' },
  { id: 'emotional', src: join(DL, 'EMOTIONAL-1st-July-SnapYT.App.mp3'), note: '26 min, possibly a bayan' },
];

// Real Jumu'ah recordings from the prayer hall (phone, imam through the loudspeakers), 5 Dec 2026.
// Named on the command line only; the default runs keep the three files above.
export const MASJID_FILES = [
  { id: 'masjid1', src: join(MASJID, 'WhatsApp Audio 2026-12-05 at 8.21.21 PM.mp4'), note: '1:38, loudspeaker, phone in the hall' },
  { id: 'masjid2', src: join(MASJID, 'WhatsApp Audio 2026-12-05 at 8.21.31 PM.mp4'), note: '4:12, loudspeaker, phone in the hall' },
];

export const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const AUDIO = join(HERE, 'audio');
export const OUT = join(HERE, 'out');

// Known ids, plus any made recording (noise-bench's n-* files) named on the command line.
export const pick = (args) => (args.length ? args.map((id) => [...FILES, ...MASJID_FILES].find((f) => f.id === id) ?? { id, note: 'made recording' }) : FILES);
