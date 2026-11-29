// The recordings under test. Audio stays outside git (see .gitignore).
import { homedir } from 'node:os';
import { join } from 'node:path';

const DL = process.env.BENCH_AUDIO_DIR ?? join(homedir(), 'Downloads');

export const FILES = [
  { id: 'juma', src: join(DL, 'Khutba e Juma.mp3'), note: 'Friday khutbah; used for end-of-khutbah tests' },
  { id: 'eid', src: join(DL, 'Eid ul Fitr Namaz Khutba - 2026.mp3'), note: 'Eid khutbah (different structure)' },
  { id: 'emotional', src: join(DL, 'EMOTIONAL-1st-July-SnapYT.App.mp3'), note: '26 min, possibly a bayan' },
];

export const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const AUDIO = join(HERE, 'audio');
export const OUT = join(HERE, 'out');

export const pick = (args) => (args.length ? FILES.filter((f) => args.includes(f.id)) : FILES);
