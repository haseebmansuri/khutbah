// Shared by the translation bench scripts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const DATA = join(HERE, '..', '..', 'app', 'public', 'data');
export const read = (p) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// Harakat, superscript alef, Qur'anic annotation marks, tatweel.
const MARKS = new RegExp(`[${[...range(0x064b, 0x065f), 0x0670, ...range(0x06d6, 0x06ed), 0x0640].map((c) => String.fromCharCode(c)).join('')}]`, 'g');

/** What a speech recogniser hands the translator: no harakat, no Qur'anic marks, no punctuation. */
export const asHeard = (ar) =>
  String(ar)
    .replace(MARKS, '')
    .replace(/[«»"“”'‘’()[\]{}.,،؛;:!?؟\-–—…*ﷺ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Letters only, for matching: alef, ya and ta marbuta variants folded. */
export const matchKey = (ar) =>
  asHeard(ar)
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');

export const words = (s) => s.split(/\s+/).filter(Boolean).length;
export const clean = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
